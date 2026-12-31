/** 斗地主牌型识别、比较与候选出牌生成。纯函数，不依赖任何渲染或状态。 */
import {
  compareCardsDesc,
  countByRank,
  removeCards,
  sortDesc,
  type Card,
  type Rank,
} from "./cards.ts";
import { i18n } from "./i18n.ts";

export type ComboType =
  | "single"
  | "pair"
  | "triple"
  | "triple_single"
  | "triple_pair"
  | "straight"
  | "pair_straight"
  | "airplane"
  | "airplane_single"
  | "airplane_pair"
  | "four_two_single"
  | "four_two_pair"
  | "bomb"
  | "rocket";

export interface Combo {
  type: ComboType;
  /** 组成该牌型的实际牌（降序） */
  cards: Card[];
  /** 比较大小用的主点数：单张/对子/三张为自身点数；顺子/连对/飞机为最大点数；四带二为四张点数 */
  mainRank: Rank;
  /** 连牌长度：顺子为张数，连对为对子数，飞机为三张组数；非连牌为 0 */
  length: number;
  /** 牌张数 */
  size: number;
}

export const COMBO_NAME_KEYS: Record<ComboType, string> = {
  single: "combo.single",
  pair: "combo.pair",
  triple: "combo.triple",
  triple_single: "combo.triple_single",
  triple_pair: "combo.triple_pair",
  straight: "combo.straight",
  pair_straight: "combo.pair_straight",
  airplane: "combo.airplane",
  airplane_single: "combo.airplane_single",
  airplane_pair: "combo.airplane_pair",
  four_two_single: "combo.four_two_single",
  four_two_pair: "combo.four_two_pair",
  bomb: "combo.bomb",
  rocket: "combo.rocket",
};

/** 同一组牌有多种解释时的优先级（越靠前越优先） */
const TYPE_PRIORITY: ComboType[] = [
  "rocket",
  "bomb",
  "airplane",
  "pair_straight",
  "straight",
  "triple_pair",
  "triple_single",
  "airplane_pair",
  "airplane_single",
  "four_two_pair",
  "four_two_single",
];

const PRIORITY_INDEX: Record<ComboType, number> = Object.fromEntries(
  TYPE_PRIORITY.map((t, i) => [t, i]),
) as Record<ComboType, number>;

export function comboName(combo: Pick<Combo, "type">): string {
  return i18n.t(COMBO_NAME_KEYS[combo.type]);
}

export function isBombLike(combo: Pick<Combo, "type">): boolean {
  return combo.type === "bomb" || combo.type === "rocket";
}

function makeCombo(
  type: ComboType,
  cards: readonly Card[],
  mainRank: Rank,
  length = 0,
): Combo {
  const sorted = sortDesc(cards);
  return { type, cards: sorted, mainRank, length, size: sorted.length };
}

function consecutive(ranks: readonly Rank[], maxRank: Rank = 14): boolean {
  if (ranks.length === 0) return false;
  if (ranks[0] < 3 || ranks[ranks.length - 1] > maxRank) return false;
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] !== ranks[i - 1] + 1) return false;
  }
  return true;
}

/** 一副牌（或任意牌集合）所有合法的牌型解释；多于一种时按优先级排列 */
export function getComboCandidates(cards: readonly Card[]): Combo[] {
  const n = cards.length;
  if (n === 0) return [];
  const counts = countByRank(cards);
  const ranks = [...counts.keys()].sort((a, b) => a - b);
  const c = (r: number) => counts.get(r as Rank) ?? 0;
  const out: Combo[] = [];
  const add = (type: ComboType, mainRank: Rank, length = 0) => {
    out.push(makeCombo(type, cards, mainRank, length));
  };

  // 单张 / 对子 / 王炸
  if (n === 1) add("single", ranks[0]);
  if (n === 2) {
    if (ranks.length === 1) add("pair", ranks[0]);
    else if (ranks.length === 2 && ranks[0] === 16 && ranks[1] === 17) add("rocket", 17);
  }
  if (n === 3 && ranks.length === 1 && c(ranks[0]) === 3) add("triple", ranks[0]);

  // 炸弹 / 三带一
  if (n === 4) {
    if (ranks.length === 1 && c(ranks[0]) === 4) add("bomb", ranks[0]);
    if (ranks.length === 2) {
      const triple = ranks.find((r) => c(r) === 3);
      const single = ranks.find((r) => c(r) === 1);
      if (triple !== undefined && single !== undefined) add("triple_single", triple);
    }
  }

  // 三带二
  if (n === 5 && ranks.length === 2) {
    const triple = ranks.find((r) => c(r) === 3);
    const pair = ranks.find((r) => c(r) === 2);
    if (triple !== undefined && pair !== undefined) add("triple_pair", triple);
  }

  // 顺子（≥5 张，不含 2 与王）
  if (
    n >= 5 &&
    ranks.length === n &&
    ranks.every((r) => r <= 14 && c(r) === 1) &&
    consecutive(ranks)
  ) {
    add("straight", ranks[ranks.length - 1] as Rank, n);
  }

  // 连对（≥3 对连续对子，不含 2 与王）
  if (
    n >= 6 &&
    n % 2 === 0 &&
    ranks.length === n / 2 &&
    ranks.length >= 3 &&
    ranks.every((r) => r <= 14 && c(r) === 2) &&
    consecutive(ranks)
  ) {
    add("pair_straight", ranks[ranks.length - 1] as Rank, ranks.length);
  }

  // 纯飞机（≥2 组连续三张，不含 2 与王）
  if (
    n >= 6 &&
    n % 3 === 0 &&
    ranks.length === n / 3 &&
    ranks.length >= 2 &&
    ranks.every((r) => r <= 14 && c(r) === 3) &&
    consecutive(ranks)
  ) {
    add("airplane", ranks[ranks.length - 1] as Rank, ranks.length);
  }

  // 飞机带单：k 组连续三张（k≥2）+ k 张单牌
  if (n >= 8 && n % 4 === 0) {
    const k = n / 4;
    if (k >= 2) {
      for (let start = 3; start + k - 1 <= 14; start++) {
        let ok = true;
        for (let i = 0; i < k; i++) {
          if (c(start + i) !== 3) {
            ok = false;
            break;
          }
        }
        if (ok) add("airplane_single", (start + k - 1) as Rank, k);
      }
    }
  }

  // 飞机带对：k 组连续三张（k≥2）+ k 对牌（对子点数互不相同，不拆炸弹）
  if (n >= 10 && n % 5 === 0) {
    const k = n / 5;
    if (k >= 2) {
      for (let start = 3; start + k - 1 <= 14; start++) {
        let ok = true;
        for (let i = 0; i < k; i++) {
          if (c(start + i) !== 3) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        const wings = ranks.filter((r) => r < start || r > start + k - 1);
        if (wings.length === k && wings.every((r) => c(r) === 2)) {
          add("airplane_pair", (start + k - 1) as Rank, k);
        }
      }
    }
  }

  // 四带二（单）：四张 + 任意两张单牌（可为一对）
  if (n === 6) {
    for (const r of ranks) {
      if (c(r) === 4) add("four_two_single", r);
    }
  }

  // 四带两对：四张 + 两个不同点数的对子（不拆炸弹）
  if (n === 8) {
    for (const r of ranks) {
      if (c(r) !== 4) continue;
      const wings = ranks.filter((x) => x !== r);
      if (wings.length === 2 && wings.every((x) => c(x) === 2)) {
        add("four_two_pair", r);
      }
    }
  }

  if (out.length <= 1) return out;
  return out.sort((a, b) => {
    const p = PRIORITY_INDEX[a.type] - PRIORITY_INDEX[b.type];
    if (p !== 0) return p;
    return b.mainRank - a.mainRank;
  });
}

/** 规范解释：一组牌的主牌型；非法牌型返回 null */
export function parseCombo(cards: readonly Card[]): Combo | null {
  return getComboCandidates(cards)[0] ?? null;
}

/** play 能否压过 target；target 为 null 表示自由出牌 */
export function canBeat(play: Combo, target: Combo | null): boolean {
  if (!target) return true;
  if (play.type === "rocket") return true;
  if (target.type === "rocket") return false;
  if (play.type === "bomb") {
    return target.type !== "bomb" || play.mainRank > target.mainRank;
  }
  if (target.type === "bomb") return false;
  return play.type === target.type && play.size === target.size && play.mainRank > target.mainRank;
}

export type ComboError = "empty" | "invalid" | "too-small";

export interface ResolveResult {
  combo: Combo | null;
  error: ComboError | null;
}

/** 校验玩家选择：自由出牌时取规范牌型；跟牌时取能压过 target 的最优解释 */
export function resolvePlay(cards: readonly Card[], target: Combo | null): ResolveResult {
  if (cards.length === 0) return { combo: null, error: "empty" };
  const candidates = getComboCandidates(cards);
  if (candidates.length === 0) return { combo: null, error: "invalid" };
  if (!target) return { combo: candidates[0], error: null };
  const beating = candidates
    .filter((c) => canBeat(c, target))
    .sort((a, b) => {
      const bombA = isBombLike(a) ? 1 : 0;
      const bombB = isBombLike(b) ? 1 : 0;
      if (bombA !== bombB) return bombA - bombB;
      if (a.mainRank !== b.mainRank) return a.mainRank - b.mainRank;
      return PRIORITY_INDEX[a.type] - PRIORITY_INDEX[b.type];
    });
  if (!beating.length) return { combo: null, error: "too-small" };
  return { combo: beating[0], error: null };
}

/* ------------------------------------------------------------------ */
/* 候选出牌生成（供 AI 与「提示」使用）                                   */
/* ------------------------------------------------------------------ */

function groupByRank(hand: readonly Card[]): Map<number, Card[]> {
  const map = new Map<number, Card[]>();
  for (const card of sortDesc(hand)) {
    const list = map.get(card.rank);
    if (list) list.push(card);
    else map.set(card.rank, [card]);
  }
  // 每组内保持降序，便于取牌
  for (const list of map.values()) list.sort(compareCardsDesc);
  return map;
}

/**
 * 选翅膀/带牌的优先顺序：先拆散张（低点优先），再拆对子、三张、炸弹；王放在最后。
 * 返回按「先取」顺序排列的点数表。
 */
function wingRankOrder(pool: Map<number, Card[]>, exclude: Set<number>, need: number): number[] {
  const ranks = [...pool.keys()].filter((r) => !exclude.has(r) && (pool.get(r)?.length ?? 0) >= need);
  const weight = (r: number) => {
    const c = pool.get(r)?.length ?? 0;
    if (r >= 16) return 50 + r;
    if (c === 4) return 30 + r;
    if (c === need) return r; // 恰好够用：单张/对子
    if (c === 3) return 20 + r;
    if (need === 1 && c === 2) return 10 + r;
    return 15 + r;
  };
  return ranks.sort((a, b) => weight(a) - weight(b));
}

function pickWingCards(pool: Map<number, Card[]>, exclude: Set<number>, count: number): Card[] | null {
  const order = wingRankOrder(pool, exclude, 1);
  const picked: Card[] = [];
  for (const r of order) {
    const list = pool.get(r)!;
    for (const card of list) {
      picked.push(card);
      if (picked.length === count) return picked;
    }
  }
  return null;
}

function pickWingPairs(pool: Map<number, Card[]>, exclude: Set<number>, pairs: number): Card[] | null {
  const order = wingRankOrder(pool, exclude, 2);
  if (order.length < pairs) return null;
  const picked: Card[] = [];
  for (let i = 0; i < pairs; i++) picked.push(...pool.get(order[i])!.slice(0, 2));
  return picked;
}

/**
 * 生成手中所有能压过 target 的出牌方案（含炸弹与王炸）。
 * 对带牌牌型（三带、飞机、四带二）只生成最省牌的带牌方案，足够 AI 与提示使用。
 * 返回顺序：普通牌型按主点数升序，炸弹按点数升序，王炸在最后。
 */
export function generateBeatingMoves(hand: readonly Card[], target: Combo): Combo[] {
  const moves: Combo[] = [];
  const counts = countByRank(hand);
  const ranksAsc = [...counts.keys()].sort((a, b) => a - b);
  const c = (r: number) => counts.get(r as Rank) ?? 0;
  const push = (type: ComboType, cards: Card[], mainRank: Rank, length = 0) => {
    moves.push(makeCombo(type, cards, mainRank, length));
  };

  const isBombTarget = target.type === "bomb";
  const isRocketTarget = target.type === "rocket";

  // 同型压制
  if (!isBombTarget && !isRocketTarget) {
    switch (target.type) {
      case "single": {
        for (const r of ranksAsc) {
          if (r > target.mainRank) push("single", [hand.find((x) => x.rank === r)!], r as Rank);
        }
        break;
      }
      case "pair": {
        for (const r of ranksAsc) {
          if (r > target.mainRank && c(r) >= 2) {
            push("pair", hand.filter((x) => x.rank === r).slice(0, 2), r as Rank);
          }
        }
        break;
      }
      case "triple": {
        for (const r of ranksAsc) {
          if (r > target.mainRank && c(r) >= 3) {
            push("triple", hand.filter((x) => x.rank === r).slice(0, 3), r as Rank);
          }
        }
        break;
      }
      case "triple_single": {
        for (const r of ranksAsc) {
          if (r <= target.mainRank || c(r) < 3) continue;
          const body = hand.filter((x) => x.rank === r).slice(0, 3);
          for (const k of ranksAsc) {
            if (k === r || c(k) < 1) continue;
            const kicker = hand.find((x) => x.rank === k)!;
            push("triple_single", [...body, kicker], r as Rank);
          }
        }
        break;
      }
      case "triple_pair": {
        for (const r of ranksAsc) {
          if (r <= target.mainRank || c(r) < 3) continue;
          const body = hand.filter((x) => x.rank === r).slice(0, 3);
          for (const k of ranksAsc) {
            if (k === r || c(k) < 2) continue;
            const kicker = hand.filter((x) => x.rank === k).slice(0, 2);
            push("triple_pair", [...body, ...kicker], r as Rank);
          }
        }
        break;
      }
      case "straight": {
        const len = target.size;
        for (let s = 3; s + len - 1 <= 14; s++) {
          const top = s + len - 1;
          if (top <= target.mainRank) continue;
          const picked: Card[] = [];
          let ok = true;
          for (let r = s; r <= top; r++) {
            if (c(r) < 1) {
              ok = false;
              break;
            }
            picked.push(hand.find((x) => x.rank === r)!);
          }
          if (ok) push("straight", picked, top as Rank, len);
        }
        break;
      }
      case "pair_straight": {
        const len = target.length;
        for (let s = 3; s + len - 1 <= 14; s++) {
          const top = s + len - 1;
          if (top <= target.mainRank) continue;
          const picked: Card[] = [];
          let ok = true;
          for (let r = s; r <= top; r++) {
            if (c(r) < 2) {
              ok = false;
              break;
            }
            picked.push(...hand.filter((x) => x.rank === r).slice(0, 2));
          }
          if (ok) push("pair_straight", picked, top as Rank, len);
        }
        break;
      }
      case "airplane": {
        const len = target.length;
        for (let s = 3; s + len - 1 <= 14; s++) {
          const top = s + len - 1;
          if (top <= target.mainRank) continue;
          const picked: Card[] = [];
          let ok = true;
          for (let r = s; r <= top; r++) {
            if (c(r) < 3) {
              ok = false;
              break;
            }
            picked.push(...hand.filter((x) => x.rank === r).slice(0, 3));
          }
          if (ok) push("airplane", picked, top as Rank, len);
        }
        break;
      }
      case "airplane_single":
      case "airplane_pair": {
        const len = target.length;
        const wingMode = target.type === "airplane_single" ? 1 : 2;
        for (let s = 3; s + len - 1 <= 14; s++) {
          const top = s + len - 1;
          if (top <= target.mainRank) continue;
          const body: Card[] = [];
          const bodyRanks = new Set<number>();
          let ok = true;
          for (let r = s; r <= top; r++) {
            if (c(r) < 3) {
              ok = false;
              break;
            }
            body.push(...hand.filter((x) => x.rank === r).slice(0, 3));
            bodyRanks.add(r);
          }
          if (!ok) continue;
          const pool = groupByRank(hand);
          // 机身用掉 3 张后，剩余牌作为带牌池
          for (const r of bodyRanks) {
            const list = pool.get(r);
            if (list) pool.set(r, list.slice(3));
          }
          const wings =
            wingMode === 1
              ? pickWingCards(pool, bodyRanks, len)
              : pickWingPairs(pool, bodyRanks, len);
          if (wings) push(target.type, [...body, ...wings], top as Rank, len);
        }
        break;
      }
      case "four_two_single": {
        for (const r of ranksAsc) {
          if (r <= target.mainRank || c(r) < 4) continue;
          const body = hand.filter((x) => x.rank === r).slice(0, 4);
          const pool = groupByRank(hand);
          pool.set(r, []);
          const wings = pickWingCards(pool, new Set([r]), 2);
          if (wings) push("four_two_single", [...body, ...wings], r as Rank);
        }
        break;
      }
      case "four_two_pair": {
        for (const r of ranksAsc) {
          if (r <= target.mainRank || c(r) < 4) continue;
          const body = hand.filter((x) => x.rank === r).slice(0, 4);
          const pool = groupByRank(hand);
          pool.set(r, []);
          const wings = pickWingPairs(pool, new Set([r]), 2);
          if (wings) push("four_two_pair", [...body, ...wings], r as Rank);
        }
        break;
      }
      default:
        break;
    }
  }

  // 炸弹与王炸
  if (!isRocketTarget) {
    for (const r of ranksAsc) {
      if (r >= 16 || c(r) < 4) continue;
      if (isBombTarget && r <= target.mainRank) continue;
      push("bomb", hand.filter((x) => x.rank === r).slice(0, 4), r as Rank);
    }
    if (c(16) >= 1 && c(17) >= 1) {
      push("rocket", [hand.find((x) => x.rank === 16)!, hand.find((x) => x.rank === 17)!], 17);
    }
  }

  return moves.sort((a, b) => {
    const ba = a.type === "bomb" ? 1 : a.type === "rocket" ? 2 : 0;
    const bb = b.type === "bomb" ? 1 : b.type === "rocket" ? 2 : 0;
    if (ba !== bb) return ba - bb;
    if (a.mainRank !== b.mainRank) return a.mainRank - b.mainRank;
    return a.size - b.size;
  });
}

/** 从手牌中移除一组牌，返回新的降序手牌（不修改入参） */
export function handAfter(hand: readonly Card[], cards: readonly Card[]): Card[] {
  return sortDesc(removeCards(hand, cards));
}
