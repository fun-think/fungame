import { describe, expect, it } from "vitest";
import { createDeck, makeRng, shuffle } from "../game/cards.ts";
import { createRound } from "../game/engine.ts";

const ids = (cards: readonly { id: string }[]) => cards.map((c) => c.id).join(",");

describe("洗牌与随机数", () => {
  it("相同种子的随机序列与洗牌结果可复现", () => {
    const a = makeRng(20261230);
    const b = makeRng(20261230);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
    expect(ids(shuffle(createDeck(), makeRng(7)))).toEqual(ids(shuffle(createDeck(), makeRng(7))));
    expect(ids(shuffle(createDeck(), makeRng(7)))).not.toEqual(ids(shuffle(createDeck(), makeRng(8))));
  });

  it("Fisher–Yates 洗牌分布均匀：4 张牌的 24 种排列在 24000 次洗牌中近似等概率", () => {
    const deck = ["A", "B", "C", "D"];
    const counts = new Map<string, number>();
    const rng = makeRng(123456789);
    const rounds = 24000;
    for (let i = 0; i < rounds; i++) {
      const key = shuffle(deck, rng).join("");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(24);
    const expected = rounds / 24;
    let chi = 0;
    for (const n of counts.values()) chi += ((n - expected) ** 2) / expected;
    // 自由度 23、显著性 0.01 的卡方临界值约 41.6
    expect(chi).toBeLessThan(41.6);
    expect(chi).toBeGreaterThan(2);
  });

  it("发牌守恒：整副 54 张牌唯一地分布在三家手牌与底牌中", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const round = createRound(seed * 37 + 1);
      const all = [...round.hands.flat(), ...round.bottom];
      expect(all).toHaveLength(54);
      expect(new Set(all.map((c) => c.id)).size).toBe(54);
      // 随机数发生器彼此独立，不同种子不会偷懒返回同一副牌
      if (seed > 1) {
        const prev = createRound((seed - 1) * 37 + 1);
        expect(ids(round.hands[0])).not.toEqual(ids(prev.hands[0]));
      }
    }
  });
});
