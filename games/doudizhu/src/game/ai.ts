/**
 * 斗地主 AI：
 * - 叫分：基于手牌强度（王、2、A、炸弹与拆解组数）加难度噪声；
 * - 领出：把手牌拆成组数最少的牌型组合，挑最划算（点数低、组合长、不送下家）的一组；
 * - 跟牌：枚举所有能压过的方案，结合剩余手牌组数、拆牌代价、对手威胁与队友关系决定出或过；
 * - 难度：新手更随性、偶尔不压队友；大师会记牌判断「压死」并积极抢地主。
 */
import { countByRank, fullDeckCounts, rankIndex, type Card, type Rng } from "./cards.ts";
import {
  generateBeatingMoves,
  isBombLike,
  type Combo,
  type ComboType,
} from "./combos.ts";
import { decomposeHand, groupCountAfter, groupCountOf } from "./decompose.ts";
import { nextSeat, prevSeat, type Seat } from "./engine.ts";
import type { Difficulty } from "./labels.ts";

export interface AiMoveContext {
  seat: Seat;
  landlord: Seat;
  hand: readonly Card[];
  target: Combo | null;
  lastPlayer: Seat | null;
  /** 三家剩余手牌数（含自己当前手牌） */
  counts: readonly number[];
  /** 已经打出的所有牌（含当前墩面） */
  played: readonly Card[];
  difficulty: Difficulty;
  rng: Rng;
}

export type AiDecision =
  | { pass: true }
  | { pass: false; cards: Card[]; combo: Combo };

/* ------------------------------------------------------------------ */
/* 叫分                                                                 */
/* ------------------------------------------------------------------ */

/** 手牌强度评估：王、2、A、K、炸弹、三张与拆解组数 */
export function handStrength(hand: readonly Card[]): number {
  const counts = new Array<number>(15).fill(0);
  for (const card of hand) counts[rankIndex(card.rank)]++;
  let score = 0;
  const small = counts[13];
  const big = counts[14];
  if (small > 0 && big > 0) score += 5.0;
  else if (big > 0) score += 3.2;
  else if (small > 0) score += 2.3;

  score += counts[12] * 1.7; // 2
  score += counts[11] * 0.95; // A
  score += counts[10] * 0.35; // K

  for (let i = 0; i < 13; i++) {
    if (counts[i] === 4) score += 4.6;
    else if (counts[i] === 3) score += 0.55;
  }

  const groups = groupCountOf(hand);
  // 17 张牌通常拆成 6~8 组，组数越少越强
  score += Math.max(0, 8.5 - groups) * 0.75;
  return score;
}

const BID_THRESHOLDS: Record<Difficulty, [number, number, number]> = {
  easy: [8.2, 9.8, 11.4],
  normal: [6.3, 7.9, 9.8],
  hard: [5.9, 7.5, 9.3],
};

const BID_NOISE: Record<Difficulty, number> = {
  easy: 1.3,
  normal: 0.7,
  hard: 0.35,
};

/** 返回 0（不叫）或高于 currentBid 的叫分（1~3） */
export function aiBid(
  hand: readonly Card[],
  currentBid: number,
  difficulty: Difficulty,
  rng: Rng,
): number {
  if (currentBid >= 3) return 0;
  const strength = handStrength(hand) + (rng() - 0.5) * 2 * BID_NOISE[difficulty];
  const [t1, t2, t3] = BID_THRESHOLDS[difficulty];
  let desired = 0;
  if (strength >= t3) desired = 3;
  else if (strength >= t2) desired = 2;
  else if (strength >= t1) desired = 1;
  return desired > currentBid ? desired : 0;
}

/* ------------------------------------------------------------------ */
/* 领出                                                                 */
/* ------------------------------------------------------------------ */

const SEQUENCE_TYPES: ReadonlySet<ComboType> = new Set<ComboType>([
  "straight",
  "pair_straight",
  "airplane",
  "airplane_single",
  "airplane_pair",
]);

function leadScore(
  combo: Combo,
  seat: Seat,
  counts: readonly number[],
  poolSize: number,
): number {
  const nextCount = counts[nextSeat(seat)] ?? 17;
  let s = combo.mainRank * 0.55 - (combo.size - 1) * 0.28;
  if (SEQUENCE_TYPES.has(combo.type)) s -= 1.3;
  if (combo.type === "single" && combo.mainRank >= 15 && poolSize > 1) s += 5.0;
  if (combo.type === "pair" && combo.mainRank >= 15 && poolSize > 1) s += 2.0;
  if (nextCount === 1) {
    if (combo.type === "single") s += 3.6;
    else if (combo.type === "pair") s += 2.0;
    else s -= 0.6;
  }
  if (nextCount === 2 && (combo.type === "pair" || combo.type === "pair_straight")) s += 1.2;
  if (combo.type === "triple_single" || combo.type === "triple_pair" || combo.type === "airplane_single" || combo.type === "airplane_pair") {
    s -= 0.4; // 带牌尽早出手，减少手数
  }
  return s;
}

/** 把拆解出的牌型按领出优先级排序（非炸弹在前；只剩炸弹时按点数升序） */
export function rankLeadCombos(
  hand: readonly Card[],
  seat: Seat,
  counts: readonly number[],
): Combo[] {
  const plan = decomposeHand(hand);
  if (plan.length === 0) return [];
  const nonBomb = plan.filter((c) => !isBombLike(c));
  const pool = nonBomb.length ? nonBomb : plan;
  return [...pool].sort((a, b) => {
    const d = leadScore(a, seat, counts, pool.length) - leadScore(b, seat, counts, pool.length);
    if (Math.abs(d) > 1e-6) return d;
    return b.size - a.size;
  });
}

function chooseLead(ctx: AiMoveContext): Combo {
  const ranked = rankLeadCombos(ctx.hand, ctx.seat, ctx.counts);
  if (!ranked.length) {
    // 理论上不会发生；兜底出一张最小的牌
    const lowest = [...ctx.hand].sort((a, b) => a.rank - b.rank)[0];
    return {
      type: "single",
      cards: [lowest],
      mainRank: lowest.rank,
      length: 0,
      size: 1,
    };
  }
  if (ctx.difficulty === "easy" && ranked.length > 1 && ctx.rng() < 0.3) {
    return ranked[1 + Math.floor(ctx.rng() * Math.min(2, ranked.length - 1))];
  }
  return ranked[0];
}

/* ------------------------------------------------------------------ */
/* 跟牌                                                                 */
/* ------------------------------------------------------------------ */

function breakCost(hand: readonly Card[], cards: readonly Card[]): number {
  const before = countByRank(hand);
  const used = countByRank(cards);
  let penalty = 0;
  for (const [rank, u] of used) {
    const c = before.get(rank) ?? 0;
    if (c === 4 && u < 4) penalty += 9;
    else if (c === 3 && u < 3) penalty += u * 1.5;
    else if (c === 2 && u === 1) penalty += 1.1;
    if (rank >= 16 && u < c) penalty += 1.4;
  }
  return penalty;
}

/** 未见过的牌（对手与队友手中）按点数计数，用于记牌判断 */
export function unseenCounts(hand: readonly Card[], played: readonly Card[]): number[] {
  const unseen = fullDeckCounts();
  for (const card of hand) unseen[rankIndex(card.rank)]--;
  for (const card of played) unseen[rankIndex(card.rank)]--;
  return unseen;
}

/** 估算这手牌是否已经「压死」（没有更大的同型牌或炸弹能管上） */
export function isUnbeatable(combo: Combo, unseen: readonly number[]): boolean {
  if (combo.type === "rocket") return true;
  // 任何隐藏的炸弹或王炸都能压
  for (let i = 0; i < 13; i++) {
    if (unseen[i] >= 4) return false;
  }
  if (unseen[13] > 0 && unseen[14] > 0) return false;
  const base = rankIndex(combo.mainRank);
  switch (combo.type) {
    case "single": {
      for (let i = base + 1; i < 15; i++) if (unseen[i] >= 1) return false;
      return true;
    }
    case "pair": {
      for (let i = base + 1; i < 15; i++) if (unseen[i] >= 2) return false;
      return true;
    }
    case "triple":
    case "triple_single":
    case "triple_pair": {
      for (let i = base + 1; i < 15; i++) if (unseen[i] >= 3) return false;
      return true;
    }
    case "bomb": {
      for (let i = base + 1; i < 13; i++) if (unseen[i] >= 4) return false;
      return true;
    }
    default:
      return false;
  }
}

function play(combo: Combo): AiDecision {
  return { pass: false, cards: combo.cards, combo };
}

function bombWeight(combo: Combo): number {
  if (combo.type === "rocket") return 2;
  if (combo.type === "bomb") return 1;
  return 0;
}

/** 跟牌时的候选排序（供 AI 与「提示」共用）：不炸优先、点数低优先、拆牌少优先 */
export function rankFollowMoves(hand: readonly Card[], target: Combo): Combo[] {
  return generateBeatingMoves(hand, target).sort((a, b) => {
    const bw = bombWeight(a) - bombWeight(b);
    if (bw !== 0) return bw;
    const br = breakCost(hand, a.cards) - breakCost(hand, b.cards);
    if (Math.abs(br) > 0.4) return br;
    if (a.mainRank !== b.mainRank) return a.mainRank - b.mainRank;
    return a.size - b.size;
  });
}

function chooseFollow(ctx: AiMoveContext): AiDecision {
  const target = ctx.target!;
  const { hand, seat, landlord, counts, difficulty, rng } = ctx;
  const moves = generateBeatingMoves(hand, target);
  if (moves.length === 0) return { pass: true };

  // 能一次出完直接走
  const winning = moves.filter((m) => m.size === hand.length);
  if (winning.length) {
    const best = [...winning].sort(
      (a, b) => bombWeight(a) - bombWeight(b) || a.mainRank - b.mainRank,
    )[0];
    return play(best);
  }

  const isPeasant = seat !== landlord;
  const teammatePlayed =
    isPeasant && ctx.lastPlayer !== null && ctx.lastPlayer !== landlord && ctx.lastPlayer !== seat;

  if (teammatePlayed) {
    // 队友的牌一般不压；新手偶尔会抢队友的牌
    if (difficulty === "easy" && rng() < 0.22) {
      const nonBomb = moves.filter((m) => !isBombLike(m));
      if (nonBomb.length) return play(nonBomb[0]);
    }
    return { pass: true };
  }

  const danger =
    seat === landlord
      ? Math.min(counts[nextSeat(seat)] ?? 17, counts[prevSeat(seat)] ?? 17)
      : (counts[landlord] ?? 17);
  const urgent = danger <= 2;
  const baseGroups = groupCountOf(hand);
  const unseen = difficulty === "hard" ? unseenCounts(hand, ctx.played) : null;

  interface Cand {
    combo: Combo;
    score: number;
    groupsAfter: number;
    bombLike: boolean;
  }
  const cands: Cand[] = [];

  for (const combo of moves) {
    const bombLike = isBombLike(combo);
    const after = hand.length - combo.size;
    if (bombLike) {
      if (!urgent) {
        const allow =
          danger <= 3 || after <= 4 || (difficulty === "easy" && rng() < 0.08);
        if (!allow) continue;
      }
    }
    const groupsAfter = groupCountAfter(hand, combo.cards);
    const brk = breakCost(hand, combo.cards);
    let score = groupsAfter * 10 + brk * 2.4 + combo.mainRank * 0.14;
    if (combo.type === "bomb") score += 22;
    if (combo.type === "rocket") score += 34;
    if (unseen && !bombLike && isUnbeatable(combo, unseen)) score -= 3.2;
    // 对手只剩 1 张时，单张/对子尽量用大牌压，别让它顺手跑掉
    if (danger === 1 && !bombLike && (target.type === "single" || target.type === "pair") && difficulty !== "easy") {
      score -= combo.mainRank * 0.3;
    }
    cands.push({ combo, score, groupsAfter, bombLike });
  }

  if (cands.length === 0) return { pass: true };
  cands.sort((a, b) => a.score - b.score);
  const best = cands[0];

  if (!urgent && !best.bombLike) {
    const breaksPlan = best.groupsAfter > baseGroups;
    // 对方出的是大牌时，不为了压一手而拆散自己的牌型
    if (breaksPlan && target.mainRank >= 10) return { pass: true };
    // 对方出 2：手里牌还多、对手也没到赛点时，不急着用王压
    if (target.type === "single" && target.mainRank >= 15 && hand.length > 5 && danger > 4) {
      return { pass: true };
    }
    if (target.type === "pair" && target.mainRank >= 15) return { pass: true };
  }

  if (difficulty === "easy" && !urgent && rng() < 0.18) return { pass: true };
  if (difficulty === "easy" && cands.length > 1 && rng() < 0.3) {
    const alt = cands[1 + Math.floor(rng() * Math.min(2, cands.length - 1))];
    return play(alt.combo);
  }
  return play(best.combo);
}

/** AI 决策入口：target 为 null 时领出，否则跟牌/过牌 */
export function aiChooseMove(ctx: AiMoveContext): AiDecision {
  if (!ctx.target) return play(chooseLead(ctx));
  return chooseFollow(ctx);
}

/** 「提示」候选：领出时给出拆解优先级列表；跟牌时给出所有能压过的方案排序 */
export function hintCombos(
  hand: readonly Card[],
  target: Combo | null,
  seat: Seat,
  counts: readonly number[],
): Combo[] {
  if (target) return rankFollowMoves(hand, target);
  return rankLeadCombos(hand, seat, counts);
}

/** 供测试/调试：按给定难度让 AI 决定叫分（无随机噪声时用） */
export function bidThresholds(difficulty: Difficulty): [number, number, number] {
  return BID_THRESHOLDS[difficulty];
}

/** 供测试：统计一手牌的强度与组数 */
export function inspectHand(hand: readonly Card[]): { strength: number; groups: number } {
  return { strength: handStrength(hand), groups: groupCountOf(hand) };
}
