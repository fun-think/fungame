import { describe, expect, it } from "vitest";
import { createDeck, makeRng, shuffle, sortDesc, type Card } from "../game/cards.ts";
import { canBeat, parseCombo, type Combo } from "../game/combos.ts";
import {
  clearDecomposeCache,
  decomposeHand,
  decomposePlan,
  describePlan,
  groupCountAfter,
  groupCountOf,
} from "../game/decompose.ts";
import { idsOf, parseCards } from "./helpers.ts";

function expectPlanValid(hand: readonly Card[], combos: readonly Combo[]) {
  const handIds = new Set(idsOf(hand));
  const used: string[] = [];
  for (const combo of combos) {
    expect(parseCombo(combo.cards)).not.toBeNull();
    for (const c of combo.cards) {
      expect(handIds.has(c.id)).toBe(true);
      used.push(c.id);
    }
  }
  expect(new Set(used).size).toBe(used.length);
  expect(used.length).toBe(hand.length);
}

describe("decomposeHand 手牌拆解", () => {
  it("常见牌型拆成最少组数", () => {
    expect(decomposeHand(parseCards("3 4 5 6 7"))).toHaveLength(1);
    expect(decomposeHand(parseCards("333 444"))).toHaveLength(1);
    expect(decomposeHand(parseCards("333 444 5 6"))).toHaveLength(1);
    expect(decomposeHand(parseCards("333 444 66 77"))).toHaveLength(1);
    expect(decomposeHand(parseCards("333 444 555 66 77"))).toHaveLength(2);
    expect(decomposeHand(parseCards("3333 44 55"))).toHaveLength(1);
    expect(decomposeHand(parseCards("3333 44"))).toHaveLength(1);
    expect(decomposeHand(parseCards("小王 大王"))).toHaveLength(1);
    expect(decomposeHand(parseCards("2 2 2 2"))).toHaveLength(1);
    expect(decomposeHand(parseCards("3 4 5 6 7 8 9 10 J Q K A"))).toHaveLength(1);
  });

  it("连对与顺子之间选组数更少的方案", () => {
    // 334455 + 6 + 7 = 3 组；若拆成 34567 + 3 + 4 + 5 则要 4 组
    expect(decomposeHand(parseCards("33 44 55 6 7"))).toHaveLength(3);
    expect(groupCountOf(parseCards("33 44 55 6 7"))).toBe(3);
    // 顺子 34567 + 对子 33 = 2 组
    expect(decomposeHand(parseCards("33 4 5 6 7"))).toHaveLength(2);
  });

  it("三张带散牌 / 对子能减少组数", () => {
    // 777 + 3 + 9 = 2 组（三带一 + 单张）
    expect(decomposeHand(parseCards("777 3 9"))).toHaveLength(2);
    expect(decomposeHand(parseCards("777 3 9 K"))).toHaveLength(3);
    // 最低点 3 作为带牌：3 + 777 + 99 → 三带一(777+3) + 99 = 2 组
    expect(decomposeHand(parseCards("3 777 99"))).toHaveLength(2);
  });

  it("拆解出的牌覆盖整手牌且每组都能从手牌解析成合法牌型", () => {
    const hands = [
      "3 3 4 4 5 5 6 6 7 8 9 10 J Q K A 2",
      "333 444 555 666 7 8 9 10 J",
      "2 2 2 2 小王 大王 A A K K Q Q J J 10 9 8 7 6",
      "3 7 9 10 J Q K A 2 2 2 5 5 8 8 小王 大王",
    ];
    for (const spec of hands) {
      const hand = parseCards(spec);
      expectPlanValid(hand, decomposeHand(hand));
    }
  });

  it("groupCountAfter 与直接拆解一致", () => {
    const hand = parseCards("333 444 5 6 7 8 9 10 J");
    expect(groupCountAfter(hand, parseCards("333 444 5 6"))).toBe(groupCountOf(parseCards("7 8 9 10 J")));
    expect(groupCountAfter(hand, hand)).toBe(0);
  });

  it("空手牌返回 0 组", () => {
    expect(decomposeHand([])).toEqual([]);
    expect(decomposePlan([])).toEqual([]);
    expect(groupCountOf([])).toBe(0);
  });

  it("随机 17 张手牌：拆解快速、完整且组数合理", () => {
    clearDecomposeCache();
    const rng = makeRng(20261230);
    const deck = createDeck();
    let slowest = 0;
    let total = 0;
    const rounds = 80;
    for (let i = 0; i < rounds; i++) {
      const hand = sortDesc(shuffle(deck, rng).slice(0, i % 5 === 0 ? 20 : 17));
      const t0 = performance.now();
      const combos = decomposeHand(hand);
      const ms = performance.now() - t0;
      slowest = Math.max(slowest, ms);
      total += ms;
      expectPlanValid(hand, combos);
      expect(combos.length).toBeLessThanOrEqual(hand.length === 20 ? 12 : 11);
    }
    // 平均应在几毫秒内完成（不同机器差异较大，给足余量）
    expect(total / rounds).toBeLessThan(60);
    expect(slowest).toBeLessThan(400);
    expect(describePlan(parseCards("333 444 5 6"))).toContain("airplane_single");
  });

  it("拆解方案之间可以互相压过（同型更大者优先用于跟牌并不矛盾）", () => {
    const a = parseCombo(parseCards("777 3"))!;
    const b = parseCombo(parseCards("888 4"))!;
    expect(canBeat(b, a)).toBe(true);
  });
});
