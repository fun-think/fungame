/**
 * 手牌拆解：用带记忆化的回溯搜索，把一手牌拆成组数最少（其次主点数尽量小）的合法牌型组合。
 * 用于 AI 评估手牌强度、领出选择、跟牌后的手牌结构比较，以及「提示」。
 */
import { cardName, rankIndex, removeCards, sortDesc, type Card } from "./cards.ts";
import { parseCombo, type Combo, type ComboType } from "./combos.ts";

export interface PlanGroup {
  type: ComboType;
  /** 组成该组的点数下标（3→0 … 大王→14），长度等于牌张数 */
  ranks: number[];
  /** 比较主点数下标 */
  mainIdx: number;
}

interface Solved {
  cost: number;
  groups: PlanGroup[];
}

const GROUP_COST = 1000;

const memo = new Map<string, Solved>();

export function clearDecomposeCache(): void {
  memo.clear();
}

/** 15 维点数计数（下标 = 点数 - 3） */
export function handCounts(hand: readonly Card[]): number[] {
  const counts = new Array<number>(15).fill(0);
  for (const card of hand) counts[rankIndex(card.rank)]++;
  return counts;
}

function countsKey(c: readonly number[]): string {
  let key = "";
  for (let i = 0; i < c.length; i++) key += String.fromCharCode(48 + c[i]);
  return key;
}

function subtract(c: readonly number[], removes: ReadonlyArray<readonly [number, number]>): number[] {
  const next = c.slice();
  for (const [i, n] of removes) next[i] -= n;
  return next;
}

/** 散牌取牌权重：优先拆散张，其次对子、三张、炸弹，王最后 */
function singleWeight(count: number, idx: number): number {
  if (idx >= 13) return 60 + idx * 10 + count;
  if (count === 1) return idx;
  if (count === 2) return 20 + idx;
  if (count === 3) return 40 + idx;
  return 60 + idx;
}

function pairWeight(count: number, idx: number): number {
  if (idx >= 13) return 60 + idx * 10 + count;
  if (count === 2) return idx;
  if (count === 3) return 20 + idx;
  return 40 + idx;
}

function cheapestSingles(c: readonly number[], exclude: ReadonlySet<number>, need: number): number[] | null {
  const order: number[] = [];
  for (let i = 0; i < 15; i++) {
    if (c[i] > 0 && !exclude.has(i)) order.push(i);
  }
  order.sort((a, b) => singleWeight(c[a], a) - singleWeight(c[b], b));
  const picked: number[] = [];
  for (const i of order) {
    for (let k = 0; k < c[i] && picked.length < need; k++) picked.push(i);
    if (picked.length === need) return picked;
  }
  return null;
}

function cheapestPairs(c: readonly number[], exclude: ReadonlySet<number>, need: number): number[] | null {
  const order: number[] = [];
  for (let i = 0; i < 15; i++) {
    if (c[i] >= 2 && !exclude.has(i)) order.push(i);
  }
  if (order.length < need) return null;
  order.sort((a, b) => pairWeight(c[a], a) - pairWeight(c[b], b));
  const picked: number[] = [];
  for (let k = 0; k < need; k++) picked.push(order[k], order[k]);
  return picked;
}

function solve(c: readonly number[]): Solved {
  const key = countsKey(c);
  const cached = memo.get(key);
  if (cached) return cached;

  let r = 0;
  while (r < 15 && c[r] === 0) r++;
  if (r === 15) {
    const empty: Solved = { cost: 0, groups: [] };
    memo.set(key, empty);
    return empty;
  }

  let best: Solved | null = null;
  const consider = (
    type: ComboType,
    ranks: number[],
    mainIdx: number,
    removes: Array<[number, number]>,
  ) => {
    const next = subtract(c, removes);
    const sub = solve(next);
    const cost = GROUP_COST + mainIdx + sub.cost;
    if (!best || cost < best.cost) {
      best = { cost, groups: [{ type, ranks, mainIdx }, ...sub.groups] };
    }
  };

  const count = c[r];

  // 单张 / 对子 / 三张 / 炸弹
  consider("single", [r], r, [[r, 1]]);
  if (count >= 2) consider("pair", [r, r], r, [[r, 2]]);
  if (count >= 3) consider("triple", [r, r, r], r, [[r, 3]]);
  if (count >= 4) consider("bomb", [r, r, r, r], r, [[r, 4]]);

  // 王炸
  if (r === 13 && c[14] > 0) {
    consider("rocket", [13, 14], 14, [
      [13, 1],
      [14, 1],
    ]);
  }

  // 三带一 / 三带二（最低点作为三张）
  if (count >= 3) {
    const kickerOrder = [...Array(15).keys()]
      .filter((j) => j !== r && c[j] > 0)
      .sort((a, b) => singleWeight(c[a], a) - singleWeight(c[b], b))
      .slice(0, 2);
    for (const j of kickerOrder) {
      consider("triple_single", [r, r, r, j], r, [
        [r, 3],
        [j, 1],
      ]);
    }
    const pairOrder = [...Array(15).keys()]
      .filter((j) => j !== r && c[j] >= 2)
      .sort((a, b) => pairWeight(c[a], a) - pairWeight(c[b], b))
      .slice(0, 2);
    for (const j of pairOrder) {
      consider("triple_pair", [r, r, r, j, j], r, [
        [r, 3],
        [j, 2],
      ]);
    }
  }

  // 最低点作为带牌：单张配三张 / 对子配三张（4 张以上三张取点数最高的一档）
  if (count === 1) {
    for (let j = r + 1; j < 13; j++) {
      if (c[j] >= 3) {
        consider("triple_single", [j, j, j, r], j, [
          [j, 3],
          [r, 1],
        ]);
      }
    }
  } else if (count === 2) {
    for (let j = r + 1; j < 13; j++) {
      if (c[j] >= 3) {
        consider("triple_pair", [j, j, j, r, r], j, [
          [j, 3],
          [r, 2],
        ]);
      }
    }
  }

  // 四带二
  if (count >= 4) {
    const singles = cheapestSingles(c, new Set([r]), 2);
    if (singles) {
      consider("four_two_single", [r, r, r, r, ...singles], r, [
        [r, 4],
        ...singles.map((x) => [x, 1] as [number, number]),
      ]);
    }
    const pairs = cheapestPairs(c, new Set([r]), 2);
    if (pairs) {
      consider("four_two_pair", [r, r, r, r, ...pairs], r, [
        [r, 4],
        ...pairs.map((x) => [x, 1] as [number, number]),
      ]);
    }
  }

  // 顺子 / 连对 / 飞机（只考虑从最低点开始，且不含 2 与王）
  if (r <= 11) {
    // 顺子：长度 5..12
    let run = 1;
    while (r + run <= 11 && c[r + run] >= 1) run++;
    for (let len = 5; len <= run; len++) {
      const ranks: number[] = [];
      const removes: Array<[number, number]> = [];
      for (let i = 0; i < len; i++) {
        ranks.push(r + i);
        removes.push([r + i, 1]);
      }
      consider("straight", ranks, r + len - 1, removes);
    }

    // 连对：长度 3..10
    let run2 = c[r] >= 2 ? 1 : 0;
    while (run2 > 0 && r + run2 <= 11 && c[r + run2] >= 2) run2++;
    for (let len = 3; len <= run2; len++) {
      const ranks: number[] = [];
      const removes: Array<[number, number]> = [];
      for (let i = 0; i < len; i++) {
        ranks.push(r + i, r + i);
        removes.push([r + i, 2]);
      }
      consider("pair_straight", ranks, r + len - 1, removes);
    }

    // 飞机（纯 / 带单 / 带对）：长度 2..10
    let run3 = c[r] >= 3 ? 1 : 0;
    while (run3 > 0 && r + run3 <= 11 && c[r + run3] >= 3) run3++;
    for (let len = 2; len <= run3; len++) {
      const body: number[] = [];
      const removes: Array<[number, number]> = [];
      const exclude = new Set<number>();
      for (let i = 0; i < len; i++) {
        body.push(r + i, r + i, r + i);
        removes.push([r + i, 3]);
        exclude.add(r + i);
      }
      const after = subtract(c, removes);
      consider("airplane", body, r + len - 1, removes);
      const wings1 = cheapestSingles(after, exclude, len);
      if (wings1) {
        consider(
          "airplane_single",
          [...body, ...wings1],
          r + len - 1,
          [...removes, ...wings1.map((x) => [x, 1] as [number, number])],
        );
      }
      const wings2 = cheapestPairs(after, exclude, len);
      if (wings2) {
        consider(
          "airplane_pair",
          [...body, ...wings2],
          r + len - 1,
          [...removes, ...wings2.map((x) => [x, 1] as [number, number])],
        );
      }
    }
  }

  if (!best) {
    // 理论上不可达：单张总是合法选项
    throw new Error(`decompose failed at key ${key}`);
  }
  if (memo.size > 40000) memo.clear();
  memo.set(key, best);
  return best;
}

/** 手牌的最优分组方案（不构造具体牌张） */
export function decomposePlan(hand: readonly Card[]): PlanGroup[] {
  if (hand.length === 0) return [];
  return solve(handCounts(hand)).groups;
}

/** 手牌的最少组数 */
export function groupCountOf(hand: readonly Card[]): number {
  if (hand.length === 0) return 0;
  return solve(handCounts(hand)).groups.length;
}

/** 手牌拆成具体牌型列表（按拆解顺序） */
export function decomposeHand(hand: readonly Card[]): Combo[] {
  const groups = decomposePlan(hand);
  const pools = new Map<number, Card[]>();
  for (const card of sortDesc(hand)) {
    const idx = rankIndex(card.rank);
    const list = pools.get(idx);
    if (list) list.push(card);
    else pools.set(idx, [card]);
  }
  const out: Combo[] = [];
  for (const group of groups) {
    const cards: Card[] = [];
    let ok = true;
    for (const idx of group.ranks) {
      const list = pools.get(idx);
      if (!list || list.length === 0) {
        ok = false;
        break;
      }
      cards.push(list.shift()!);
    }
    if (!ok) continue;
    const combo = parseCombo(cards);
    if (combo) out.push(combo);
  }
  return out;
}

/** 出掉 cards 后剩余手牌的最少组数（供 AI 比较） */
export function groupCountAfter(hand: readonly Card[], cards: readonly Card[]): number {
  return groupCountOf(removeCards(hand, cards));
}

/** 调试用：打印手牌与拆解结果 */
export function describePlan(hand: readonly Card[]): string {
  return decomposeHand(hand)
    .map((c) => `${c.type}(${c.cards.map(cardName).join(" ")})`)
    .join(" + ");
}
