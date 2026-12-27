/** 牌型识别、比较、候选牌型枚举（AI 用）。 */
import type { Card } from "./cards";
import { MAX_CHAIN_RANK } from "./cards";

export type ComboType =
  | "single"
  | "pair"
  | "triple"
  | "triple1"
  | "triple2"
  | "straight"
  | "pairStraight"
  | "plane"
  | "plane1"
  | "plane2"
  | "four2"
  | "four2pair"
  | "bomb"
  | "rocket";

export interface Combo {
  type: ComboType;
  /** 比较用的主点数：顺子类取链尾最大点数，带牌取三张/四张的点数 */
  rank: number;
  /** 张数，比较时必须一致 */
  length: number;
  cards: Card[];
}

export const COMBO_NAMES: Record<ComboType, string> = {
  single: "单张",
  pair: "对子",
  triple: "三张",
  triple1: "三带一",
  triple2: "三带二",
  straight: "顺子",
  pairStraight: "连对",
  plane: "飞机",
  plane1: "飞机带单",
  plane2: "飞机带对",
  four2: "四带二",
  four2pair: "四带两对",
  bomb: "炸弹",
  rocket: "王炸",
};

function countRanks(cards: Card[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  return counts;
}

function isConsecutive(ranks: number[]): boolean {
  for (let i = 1; i < ranks.length; i += 1) {
    if (ranks[i] !== ranks[i - 1] + 1) return false;
  }
  return true;
}

/** 找出长度为 k、每个点数至少 minCount 张的所有连续链，返回每条链的链尾点数。 */
function findChains(counts: Map<number, number>, k: number, minCount: number): number[] {
  const ends: number[] = [];
  for (let start = 3; start + k - 1 <= MAX_CHAIN_RANK; start += 1) {
    let ok = true;
    for (let r = start; r < start + k; r += 1) {
      if ((counts.get(r) ?? 0) < minCount) {
        ok = false;
        break;
      }
    }
    if (ok) ends.push(start + k - 1);
  }
  return ends;
}

/** 从手牌计数里扣掉一条三张链后剩下的牌。 */
function remainderAfterChain(counts: Map<number, number>, end: number, k: number): Map<number, number> {
  const rest = new Map(counts);
  for (let r = end - k + 1; r <= end; r += 1) rest.set(r, rest.get(r)! - 3);
  return rest;
}

/** 识别一手牌；不是合法牌型返回 null。 */
export function parseCombo(cards: Card[]): Combo | null {
  const n = cards.length;
  if (n === 0) return null;

  const counts = countRanks(cards);
  const entries = [...counts.entries()].sort((a, b) => a[0] - b[0]);
  const ranks = entries.map((e) => e[0]);
  const sizes = entries.map((e) => e[1]);
  const distinct = entries.length;

  if (n === 2 && counts.get(16) === 1 && counts.get(17) === 1) {
    return { type: "rocket", rank: 17, length: 2, cards };
  }

  if (distinct === 1) {
    if (n === 1) return { type: "single", rank: ranks[0], length: 1, cards };
    if (n === 2) return { type: "pair", rank: ranks[0], length: 2, cards };
    if (n === 3) return { type: "triple", rank: ranks[0], length: 3, cards };
    if (n === 4) return { type: "bomb", rank: ranks[0], length: 4, cards };
    return null;
  }

  // 三带一 / 三带二
  const tripleRank = entries.find((e) => e[1] >= 3)?.[0];
  if (n === 4 && tripleRank !== undefined && sizes.includes(3)) {
    return { type: "triple1", rank: tripleRank, length: 4, cards };
  }
  if (n === 5 && tripleRank !== undefined) {
    const rest = entries.filter((e) => e[0] !== tripleRank);
    if (rest.length === 1 && rest[0][1] === 2) {
      return { type: "triple2", rank: tripleRank, length: 5, cards };
    }
  }

  // 顺子：>=5 张，全部单张且连续，最大不超过 A
  if (n >= 5 && distinct === n && ranks[ranks.length - 1] <= MAX_CHAIN_RANK && isConsecutive(ranks)) {
    return { type: "straight", rank: ranks[ranks.length - 1], length: n, cards };
  }

  // 连对：>=3 对，全部成对且连续
  if (n >= 6 && n % 2 === 0 && sizes.every((s) => s === 2) && ranks[ranks.length - 1] <= MAX_CHAIN_RANK && isConsecutive(ranks)) {
    return { type: "pairStraight", rank: ranks[ranks.length - 1], length: n, cards };
  }

  // 纯飞机：>=2 组连续三张
  if (n >= 6 && n % 3 === 0 && sizes.every((s) => s === 3) && ranks[ranks.length - 1] <= MAX_CHAIN_RANK && isConsecutive(ranks)) {
    return { type: "plane", rank: ranks[ranks.length - 1], length: n, cards };
  }

  // 炸弹
  const bombRank = entries.find((e) => e[1] === 4)?.[0];
  if (bombRank !== undefined) {
    if (n === 6) return { type: "four2", rank: bombRank, length: 6, cards };
    if (n === 8) {
      const rest = entries.filter((e) => e[0] !== bombRank);
      if (rest.length === 2 && rest.every((e) => e[1] === 2)) {
        return { type: "four2pair", rank: bombRank, length: 8, cards };
      }
    }
  }

  // 飞机带翅膀：逐个尝试可能的连续三张链，不只看最低的那条
  if (n % 4 === 0 && n >= 8) {
    const k = n / 4;
    for (const end of findChains(counts, k, 3)) {
      const rest = remainderAfterChain(counts, end, k);
      let total = 0;
      let ok = true;
      for (const [, c] of rest) {
        if (c < 0 || c > 2) {
          ok = false; // 翅膀不能是三张或炸弹
          break;
        }
        total += c;
      }
      if (ok && total === k) return { type: "plane1", rank: end, length: n, cards };
    }
  }
  if (n % 5 === 0 && n >= 10) {
    const k = n / 5;
    for (const end of findChains(counts, k, 3)) {
      const rest = remainderAfterChain(counts, end, k);
      let ok = true;
      for (const [, c] of rest) {
        if (c !== 0 && c !== 2) {
          ok = false;
          break;
        }
      }
      if (ok) return { type: "plane2", rank: end, length: n, cards };
    }
  }

  return null;
}

/** a 能否压过 b（b 为 null 表示自己先手，任意合法牌型都可以）。 */
export function beats(a: Combo, b: Combo | null): boolean {
  if (!b) return true;
  if (a.type === "rocket") return b.type !== "rocket";
  if (b.type === "rocket") return false;
  if (a.type === "bomb" && b.type === "bomb") return a.rank > b.rank;
  if (a.type === "bomb") return true;
  if (b.type === "bomb") return false;
  return a.type === b.type && a.length === b.length && a.rank > b.rank;
}

export interface PlayCheck {
  combo: Combo | null;
  error: string | null;
}

/** 校验一手牌能不能出：牌型是否合法、能不能压过上一手。出牌前预览与引擎共用。 */
export function checkPlay(cards: Card[], lastCombo: Combo | null): PlayCheck {
  if (cards.length === 0) return { combo: null, error: "请选择要出的牌" };
  const combo = parseCombo(cards);
  if (!combo) return { combo: null, error: "牌型不合法" };
  if (!beats(combo, lastCombo)) {
    return { combo, error: lastCombo ? `压不过上家的${COMBO_NAMES[lastCombo.type]}` : "压不过上家" };
  }
  return { combo, error: null };
}

function toRanks(cards: Card[]): number[] {
  return cards.map((c) => c.rank);
}

/** 按“拿来当带牌对原有牌型的破坏程度”排序候选点数：刚好够用 > 拆三张 > 拆炸弹。 */
function sortedWingRanks(counts: Map<number, number>, exclude: Set<number>, size: number): number[] {
  const order = (c: number): number => (c === size ? 0 : c === size + 1 ? 1 : c === size + 2 ? 2 : 3);
  return [...counts.keys()]
    .filter((r) => !exclude.has(r) && (counts.get(r) ?? 0) >= size)
    .sort((a, b) => order(counts.get(a)!) - order(counts.get(b)!) || a - b);
}

/** 给飞机挑 k 张单牌翅膀：先用零散单张，再整对带走，最后才拆三张/炸弹。 */
function pickSingleWings(
  byRank: Map<number, Card[]>,
  counts: Map<number, number>,
  exclude: Set<number>,
  need: number,
): Card[] | null {
  const picked: Card[] = [];
  const takeFrom = (rank: number, n: number): void => {
    picked.push(...byRank.get(rank)!.slice(0, n));
  };
  const ascending = [...counts.keys()].sort((a, b) => a - b);

  // 1) 零散单张
  for (const r of ascending) {
    if (picked.length >= need) break;
    if (!exclude.has(r) && counts.get(r) === 1) takeFrom(r, 1);
  }
  // 2) 整对当作两张单牌，不留下单张
  if (picked.length < need) {
    for (const r of ascending) {
      if (picked.length >= need) break;
      if (!exclude.has(r) && counts.get(r) === 2) takeFrom(r, Math.min(2, need - picked.length));
    }
  }
  // 3) 拆三张 / 炸弹
  if (picked.length < need) {
    for (const r of sortedWingRanks(counts, exclude, 1)) {
      if (picked.length >= need) break;
      const c = counts.get(r) ?? 0;
      if (c < 3) continue;
      takeFrom(r, Math.min(c, need - picked.length));
    }
  }
  return picked.length === need ? picked : null;
}

/**
 * 枚举手牌里所有（或足够 AI 使用的）合法牌型。
 * 带牌只取最小的若干张，避免组合爆炸；对 AI 与提示功能足够。
 */
export function enumerateCombos(hand: Card[]): Combo[] {
  const combos: Combo[] = [];
  const byRank = new Map<number, Card[]>();
  for (const card of hand) {
    const list = byRank.get(card.rank) ?? [];
    list.push(card);
    byRank.set(card.rank, list);
  }
  const ranks = [...byRank.keys()].sort((a, b) => a - b);
  const counts = new Map<number, number>(ranks.map((r) => [r, byRank.get(r)!.length]));

  const push = (type: ComboType, rank: number, cards: Card[]): void => {
    combos.push({ type, rank, length: cards.length, cards });
  };

  for (const rank of ranks) {
    const pool = byRank.get(rank)!;
    push("single", rank, pool.slice(0, 1));
    if (pool.length >= 2) push("pair", rank, pool.slice(0, 2));
    if (pool.length >= 3) push("triple", rank, pool.slice(0, 3));
    if (pool.length >= 4) push("bomb", rank, pool.slice(0, 4));
  }

  if (counts.get(16) && counts.get(17)) {
    push("rocket", 17, [...byRank.get(16)!, ...byRank.get(17)!]);
  }

  // 三带一 / 三带二
  for (const rank of ranks) {
    if ((counts.get(rank) ?? 0) < 3) continue;
    const triple = byRank.get(rank)!.slice(0, 3);
    const exclude = new Set([rank]);
    const kickerRank = sortedWingRanks(counts, exclude, 1)[0];
    if (kickerRank !== undefined) push("triple1", rank, [...triple, byRank.get(kickerRank)![0]]);
    const pairRank = sortedWingRanks(counts, exclude, 2)[0];
    if (pairRank !== undefined) push("triple2", rank, [...triple, ...byRank.get(pairRank)!.slice(0, 2)]);
  }

  // 顺子
  for (let len = 5; len <= 12; len += 1) {
    for (let start = 3; start + len - 1 <= MAX_CHAIN_RANK; start += 1) {
      const picked: Card[] = [];
      let ok = true;
      for (let r = start; r < start + len; r += 1) {
        const pool = byRank.get(r);
        if (!pool || pool.length === 0) {
          ok = false;
          break;
        }
        picked.push(pool[0]);
      }
      if (ok) push("straight", start + len - 1, picked);
    }
  }

  // 连对
  for (let len = 3; len <= 10; len += 1) {
    for (let start = 3; start + len - 1 <= MAX_CHAIN_RANK; start += 1) {
      const picked: Card[] = [];
      let ok = true;
      for (let r = start; r < start + len; r += 1) {
        const pool = byRank.get(r);
        if (!pool || pool.length < 2) {
          ok = false;
          break;
        }
        picked.push(...pool.slice(0, 2));
      }
      if (ok) push("pairStraight", start + len - 1, picked);
    }
  }

  // 飞机（含翅膀）
  for (let len = 2; len <= 6; len += 1) {
    for (let start = 3; start + len - 1 <= MAX_CHAIN_RANK; start += 1) {
      const body: Card[] = [];
      let ok = true;
      for (let r = start; r < start + len; r += 1) {
        const pool = byRank.get(r);
        if (!pool || pool.length < 3) {
          ok = false;
          break;
        }
        body.push(...pool.slice(0, 3));
      }
      if (!ok) continue;
      const end = start + len - 1;
      push("plane", end, body);

      const chainRanks = new Set<number>();
      for (let r = start; r <= end; r += 1) chainRanks.add(r);
      const wingSingles = pickSingleWings(byRank, counts, chainRanks, len);
      if (wingSingles) push("plane1", end, [...body, ...wingSingles]);
      const wingPairRanks = sortedWingRanks(counts, chainRanks, 2).slice(0, len);
      if (wingPairRanks.length === len) {
        push("plane2", end, [...body, ...wingPairRanks.flatMap((r) => byRank.get(r)!.slice(0, 2))]);
      }
    }
  }

  // 四带二 / 四带两对
  for (const rank of ranks) {
    if ((counts.get(rank) ?? 0) < 4) continue;
    const four = byRank.get(rank)!.slice(0, 4);
    const exclude = new Set([rank]);
    const singleRanks = sortedWingRanks(counts, exclude, 1).slice(0, 2);
    if (singleRanks.length === 2) {
      push("four2", rank, [...four, ...singleRanks.map((r) => byRank.get(r)![0])]);
    }
    const pairRanks = sortedWingRanks(counts, exclude, 2).slice(0, 2);
    if (pairRanks.length === 2) {
      push("four2pair", rank, [...four, ...pairRanks.flatMap((r) => byRank.get(r)!.slice(0, 2))]);
    }
  }

  // 去重（同一组牌只保留一个解读）
  const seen = new Set<string>();
  const unique: Combo[] = [];
  for (const combo of combos) {
    const key = `${combo.type}|${combo.rank}|${combo.length}|${toRanks(combo.cards)
      .sort((a, b) => a - b)
      .join(",")}|${combo.cards.map((c) => c.id).sort().join(",")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(combo);
  }
  return unique;
}

/** 按点数分组计数，供 AI 复用。 */
export function rankCounts(cards: Card[]): Map<number, number> {
  return countRanks(cards);
}

/**
 * 拆牌代价：出这手牌会不会把原有对子/三张/炸弹打散。
 * 用于 AI 决策与提示排序，避免一上来就拆好牌。
 */
export function splitPenalty(combo: Combo, counts: Map<number, number>): number {
  if (combo.type === "bomb" || combo.type === "rocket") return 0;
  const used = new Map<number, number>();
  for (const card of combo.cards) used.set(card.rank, (used.get(card.rank) ?? 0) + 1);
  let penalty = 0;
  for (const [rank, n] of used) {
    const total = counts.get(rank) ?? 0;
    if (n >= total) continue;
    if (total === 4) penalty += 260; // 拆炸弹
    else if (total === 3) penalty += n === 2 ? 26 : 34; // 拆三张
    else if (total === 2) penalty += 14; // 拆对子
  }
  return penalty;
}
