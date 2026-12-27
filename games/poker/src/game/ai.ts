/** 机器人：按手牌结构评估出牌，尽量不拆对子/三张/炸弹；能跟则跟，关键时刻才炸。 */
import type { Card } from "./cards";
import type { Combo, ComboType } from "./combos";
import { beats, enumerateCombos, rankCounts, splitPenalty } from "./combos";

export interface AiContext {
  seat: number;
  hand: Card[];
  landlordSeat: number;
  /** 其他两家的手牌张数，按座位号升序排列（不含自己） */
  opponentSizes: number[];
  lastPlayer: number | null;
  lastCombo: Combo | null;
  random?: () => number;
}

/** 先手权重：越小越先出。长牌型优先倒牌，炸弹出最后。 */
const LEAD_PRIORITY: Record<ComboType, number> = {
  straight: 0,
  pairStraight: 0,
  plane: 0,
  plane1: 0,
  plane2: 0,
  triple2: 1,
  triple1: 1.2,
  triple: 2,
  pair: 3,
  four2: 3.5,
  four2pair: 3.5,
  single: 4,
  bomb: 9,
  rocket: 10,
};

function isBomb(combo: Combo): boolean {
  return combo.type === "bomb" || combo.type === "rocket";
}

/** 按座位号取某家的手牌张数（opponentSizes 不含自己）。 */
function sizeOf(ctx: AiContext, seat: number): number {
  if (seat === ctx.seat) return ctx.hand.length;
  return ctx.opponentSizes[seat < ctx.seat ? seat : seat - 1] ?? Infinity;
}

function leadScore(combo: Combo, counts: Map<number, number>, dangerousMin: number): number {
  const priority = LEAD_PRIORITY[combo.type] ?? 5;
  let score = priority * 1000 + combo.rank * 2 - combo.length * 2 + splitPenalty(combo, counts);
  // 对手快走完时，尽量别出他能顺势接上的牌型
  if (dangerousMin === 1) {
    if (combo.type === "single") score += 600;
    else if (combo.type === "pair") score += 40;
  } else if (dangerousMin === 2 && combo.type === "pair") {
    score += 120;
  }
  return score;
}

function followScore(combo: Combo, counts: Map<number, number>): number {
  const bombTier = combo.type === "bomb" ? 1 : combo.type === "rocket" ? 2 : 0;
  return bombTier * 50000 + splitPenalty(combo, counts) + combo.rank * 4 + combo.length;
}

function chooseLead(ctx: AiContext, candidates: Combo[], counts: Map<number, number>): Combo {
  const isLandlord = ctx.seat === ctx.landlordSeat;
  // 农民只需要防地主；地主两个农民都要防
  const dangerous = isLandlord ? ctx.opponentSizes : [sizeOf(ctx, ctx.landlordSeat)];
  const dangerousMin = Math.min(...dangerous);

  const nonBomb = candidates.filter((c) => !isBomb(c));
  const pool = nonBomb.length > 0 ? nonBomb : candidates;

  // 对手只剩一张又只能出单张时，出大牌顶住
  if (dangerousMin === 1 && pool.every((c) => c.type === "single")) {
    return pool.slice().sort((a, b) => b.rank - a.rank || splitPenalty(a, counts) - splitPenalty(b, counts))[0];
  }

  const scored = pool.map((combo) => ({ combo, score: leadScore(combo, counts, dangerousMin) }));
  scored.sort((a, b) => a.score - b.score);
  return scored[0].combo;
}

function chooseFollow(ctx: AiContext, candidates: Combo[], counts: Map<number, number>, random: () => number): Combo | null {
  const isLandlord = ctx.seat === ctx.landlordSeat;
  const lastCombo = ctx.lastCombo!;
  const lastPlayer = ctx.lastPlayer;
  const lastSize = lastPlayer === null ? Infinity : sizeOf(ctx, lastPlayer);

  // 队友（另一个农民）刚出的牌：一般不压
  if (!isLandlord && lastPlayer !== null && lastPlayer !== ctx.landlordSeat) {
    const landlordSize = sizeOf(ctx, ctx.landlordSeat);
    // 地主只剩一两张牌时，用 2/王 顶住队友的单张，不给地主顺牌
    if (landlordSize <= 2 && lastCombo.type === "single" && lastCombo.rank <= 12) {
      const block = candidates
        .filter((c) => c.type === "single" && c.rank >= 15)
        .sort((a, b) => a.rank - b.rank || splitPenalty(a, counts) - splitPenalty(b, counts));
      if (block.length > 0) return block[0];
    }
    return null;
  }

  const nonBomb = candidates.filter((c) => !isBomb(c));
  if (nonBomb.length > 0) {
    // 对手只剩最后一张且出的是单张：用最大的单张压住，别给他接回去的机会
    if (lastSize <= 1 && lastCombo.type === "single") {
      const safe = nonBomb.filter((c) => splitPenalty(c, counts) < 260);
      const pool = safe.length > 0 ? safe : nonBomb;
      pool.sort((a, b) => b.rank - a.rank || splitPenalty(a, counts) - splitPenalty(b, counts));
      return pool[0];
    }
    nonBomb.sort((a, b) => followScore(a, counts) - followScore(b, counts));
    const pick = nonBomb[0];
    // 对方牌还多、出的又是小牌时，别急着拿 2/王 去压
    const lowValue = lastCombo.type === "single" || lastCombo.type === "pair";
    if (pick.rank >= 15 && lowValue && lastCombo.rank <= 10 && lastSize > 4 && ctx.hand.length > 6) {
      if (random() < (pick.rank >= 16 ? 0.65 : 0.4)) return null;
    }
    return pick;
  }

  // 手里只有炸弹/王炸能压
  const smallest = candidates.slice().sort((a, b) => followScore(a, counts) - followScore(b, counts))[0];
  if (lastCombo.type === "bomb" || lastCombo.type === "rocket") {
    // 对方已经炸了：只有对方快走完或自己手牌很少时才反炸
    return (lastSize <= 1 || ctx.hand.length <= 5) && random() < 0.85 ? smallest : null;
  }
  if (lastSize <= 2) return smallest;
  if (ctx.hand.length <= 6 && lastSize <= 5) return random() < 0.8 ? smallest : null;
  return random() < (isLandlord ? 0.25 : 0.3) ? smallest : null;
}

export function chooseMove(ctx: AiContext): Combo | null {
  const random = ctx.random ?? Math.random;
  const candidates = enumerateCombos(ctx.hand).filter((c) => beats(c, ctx.lastCombo));
  if (candidates.length === 0) return null;
  const counts = rankCounts(ctx.hand);

  // 能一把走完就直接走
  const finishing = candidates.filter((c) => c.cards.length === ctx.hand.length);
  if (finishing.length > 0) {
    finishing.sort((a, b) => followScore(a, counts) - followScore(b, counts));
    return finishing[0];
  }

  if (!ctx.lastCombo) return chooseLead(ctx, candidates, counts);
  return chooseFollow(ctx, candidates, counts, random);
}

/** 手牌强度评估：王、2、A、炸弹、三张和连牌潜力。 */
export function handStrength(hand: Card[]): number {
  const counts = rankCounts(hand);
  let score = 0;
  const bigJoker = counts.get(17) ?? 0;
  const smallJoker = counts.get(16) ?? 0;
  if (bigJoker) score += 1.7;
  if (smallJoker) score += 1.3;
  if (bigJoker && smallJoker) score += 1.0;
  score += (counts.get(15) ?? 0) * 0.85; // 2
  score += (counts.get(14) ?? 0) * 0.45; // A
  score += (counts.get(13) ?? 0) * 0.12; // K
  for (const [rank, n] of counts) {
    if (n === 4) score += 2.0 + rank * 0.04;
    else if (n === 3) score += 0.25;
  }
  // 顺子 / 连对潜力
  let singleRun = 0;
  let pairRun = 0;
  let bestSingle = 0;
  let bestPair = 0;
  for (let rank = 3; rank <= 14; rank += 1) {
    const c = counts.get(rank) ?? 0;
    singleRun = c >= 1 ? singleRun + 1 : 0;
    pairRun = c >= 2 ? pairRun + 1 : 0;
    bestSingle = Math.max(bestSingle, singleRun);
    bestPair = Math.max(bestPair, pairRun);
  }
  if (bestSingle >= 5) score += (bestSingle - 4) * 0.22;
  if (bestPair >= 3) score += (bestPair - 2) * 0.2;
  return score;
}

/** 叫分阈值（由 handStrength 的分值决定想叫几分）。 */
export const BID_THRESHOLDS = { one: 2.55, two: 4.0, three: 5.4 };

/** 叫分：按手牌强度决定 0..3；压不过当前最高分时只能不叫。 */
export function chooseBid(hand: Card[], random: () => number = Math.random, minBid = 0): number {
  const score = handStrength(hand) + (random() - 0.5) * 0.8;
  let wanted = 0;
  if (score >= BID_THRESHOLDS.three) wanted = 3;
  else if (score >= BID_THRESHOLDS.two) wanted = 2;
  else if (score >= BID_THRESHOLDS.one) wanted = 1;
  return wanted > minBid ? wanted : 0;
}
