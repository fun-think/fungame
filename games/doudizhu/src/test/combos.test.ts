import { describe, expect, it } from "vitest";
import { createDeck, removeCards, sortDesc } from "../game/cards.ts";
import {
  canBeat,
  generateBeatingMoves,
  getComboCandidates,
  isBombLike,
  parseCombo,
  resolvePlay,
  type ComboType,
} from "../game/combos.ts";
import { idsOf, parseCards } from "./helpers.ts";

function typeOf(spec: string): ComboType | null {
  return parseCombo(parseCards(spec))?.type ?? null;
}

describe("parseCombo 牌型识别", () => {
  it("基础牌型：单张 / 对子 / 三张 / 炸弹 / 王炸", () => {
    expect(typeOf("3")).toBe("single");
    expect(typeOf("小王")).toBe("single");
    expect(typeOf("Q Q")).toBe("pair");
    expect(typeOf("7 7 7")).toBe("triple");
    expect(typeOf("9 9 9 9")).toBe("bomb");
    expect(typeOf("小王 大王")).toBe("rocket");
    expect(typeOf("3 4")).toBeNull();
  });

  it("三带一 / 三带二 / 四带二 / 四带两对", () => {
    expect(typeOf("5 5 5 9")).toBe("triple_single");
    expect(typeOf("5 5 5 9 9")).toBe("triple_pair");
    expect(typeOf("8 8 8 8 3 4")).toBe("four_two_single");
    expect(typeOf("8 8 8 8 3 3")).toBe("four_two_single");
    expect(typeOf("8 8 8 8 3 3 5 5")).toBe("four_two_pair");
    // 两个炸弹不能当四带两对
    expect(typeOf("8 8 8 8 3 3 3 3")).toBeNull();
    // 四带二不带 3 张以上
    expect(typeOf("8 8 8 8 3 3 3")).toBeNull();
  });

  it("顺子：≥5 张连续单牌，不含 2 与王", () => {
    expect(typeOf("3 4 5 6 7")).toBe("straight");
    expect(typeOf("10 J Q K A")).toBe("straight");
    expect(typeOf("3 4 5 6 7 8 9 10 J Q K A")).toBe("straight");
    expect(typeOf("3 4 5 6")).toBeNull();
    expect(typeOf("J Q K A 2")).toBeNull();
    expect(typeOf("10 J Q K A 2")).toBeNull();
    expect(typeOf("3 4 5 6 8")).toBeNull();
    expect(typeOf("小王 3 4 5 6 7")).toBeNull();
  });

  it("连对：≥3 对连续对子，不含 2", () => {
    expect(typeOf("3 3 4 4 5 5")).toBe("pair_straight");
    expect(typeOf("Q Q K K A A")).toBe("pair_straight");
    expect(typeOf("3 3 4 4")).toBeNull();
    expect(typeOf("K K A A 2 2")).toBeNull();
    expect(typeOf("3 3 4 4 6 6")).toBeNull();
  });

  it("飞机：纯飞机 / 带单 / 带对", () => {
    expect(typeOf("3 3 3 4 4 4")).toBe("airplane");
    expect(typeOf("K K K A A A")).toBe("airplane");
    expect(typeOf("A A A 2 2 2")).toBeNull();
    expect(typeOf("3 3 3 4 4 4 5 6")).toBe("airplane_single");
    expect(typeOf("3 3 3 4 4 4 5 5")).toBe("airplane_single");
    expect(typeOf("3 3 3 4 4 4 小王 大王")).toBe("airplane_single");
    expect(typeOf("3 3 3 4 4 4 5 5 6 6")).toBe("airplane_pair");
    expect(typeOf("3 3 3 4 4 4 5 5 5 5")).toBeNull();
    expect(typeOf("3 3 3 3 4 4 4 5")).toBeNull();
    expect(typeOf("3 3 3 4 4 4 4 5 5 6 6")).toBeNull();
    expect(typeOf("3 3 3 4 4 4 5 5 5 6 6 6 7 8 9 10")).toBe("airplane_single");
  });

  it("多解时优先规范解释", () => {
    // 4 组连续三张：规范解释为 4 连飞机，而不是 3 连飞机带 3 张单牌
    const combo = parseCombo(parseCards("666 555 444 333"));
    expect(combo?.type).toBe("airplane");
    expect(combo?.length).toBe(4);
    // 333444555666 也有 airplane_single 解释，但候选中包含两种
    const types = getComboCandidates(parseCards("333 444 555 666")).map((c) => `${c.type}:${c.length}`);
    expect(types).toContain("airplane:4");
    expect(types).toContain("airplane_single:3");
  });

  it("mainRank 与 length 正确", () => {
    const straight = parseCombo(parseCards("3 4 5 6 7 8"))!;
    expect(straight.mainRank).toBe(8);
    expect(straight.length).toBe(6);
    const pairs = parseCombo(parseCards("9 9 10 10 J J Q Q"))!;
    expect(pairs.mainRank).toBe(12);
    expect(pairs.length).toBe(4);
    const plane = parseCombo(parseCards("7 7 7 8 8 8 9 9 9 3 4 5"))!;
    expect(plane.mainRank).toBe(9);
    expect(plane.length).toBe(3);
    const four = parseCombo(parseCards("K K K K 3 4"))!;
    expect(four.mainRank).toBe(13);
  });
});

describe("canBeat 大小比较", () => {
  const combo = (spec: string) => parseCombo(parseCards(spec))!;

  it("同型同长比主点数", () => {
    expect(canBeat(combo("8 8"), combo("7 7"))).toBe(true);
    expect(canBeat(combo("7 7"), combo("8 8"))).toBe(false);
    expect(canBeat(combo("4 5 6 7 8"), combo("3 4 5 6 7"))).toBe(true);
    expect(canBeat(combo("4 5 6 7 8 9"), combo("3 4 5 6 7"))).toBe(false); // 长度不同
    expect(canBeat(combo("5 5 5 3"), combo("4 4 4 A"))).toBe(true); // 三带一比三张
    expect(canBeat(combo("3 3 3 4 4"), combo("2 2 2 3 3"))).toBe(false);
    expect(canBeat(combo("7 7 7 8 8 8 3 4"), combo("6 6 6 5 5 5 K A"))).toBe(true);
  });

  it("炸弹与王炸", () => {
    expect(canBeat(combo("3 3 3 3"), combo("A A A 2"))).toBe(true);
    expect(canBeat(combo("4 4 4 4"), combo("3 3 3 3"))).toBe(true);
    expect(canBeat(combo("3 3 3 3"), combo("4 4 4 4"))).toBe(false);
    expect(canBeat(combo("小王 大王"), combo("2 2 2 2"))).toBe(true);
    expect(canBeat(combo("2 2 2 2"), combo("小王 大王"))).toBe(false);
    expect(canBeat(combo("3 3 3 3"), combo("小王 大王"))).toBe(false);
    expect(canBeat(combo("3"), null)).toBe(true);
    expect(isBombLike(combo("小王 大王"))).toBe(true);
    expect(isBombLike(combo("4 4 4 4"))).toBe(true);
  });
});

describe("resolvePlay 选择校验", () => {
  it("自由出牌取规范牌型，非法牌型报错", () => {
    expect(resolvePlay(parseCards("3 4 5 6 7"), null).combo?.type).toBe("straight");
    expect(resolvePlay(parseCards("3 5 7"), null).error).toBe("invalid");
    expect(resolvePlay([], null).error).toBe("empty");
  });

  it("跟牌需要压过，否则报 too-small", () => {
    const target = parseCombo(parseCards("8 8"))!;
    expect(resolvePlay(parseCards("9 9"), target).combo?.mainRank).toBe(9);
    expect(resolvePlay(parseCards("7 7"), target).error).toBe("too-small");
    expect(resolvePlay(parseCards("9 9 9"), target).error).toBe("too-small");
    expect(resolvePlay(parseCards("小王 大王"), target).combo?.type).toBe("rocket");
  });
});

describe("generateBeatingMoves 候选生成", () => {
  const hand = parseCards("3 3 4 4 5 5 6 7 8 9 9 9 10 J J J J 小王 大王");

  it("单张 / 对子 / 三带 / 顺子", () => {
    const singles = generateBeatingMoves(hand, parseCombo(parseCards("10"))!).filter((m) => m.type === "single");
    expect(singles.map((m) => m.mainRank)).toEqual([11, 16, 17]);

    const pairs = generateBeatingMoves(hand, parseCombo(parseCards("3 3"))!).filter((m) => m.type === "pair");
    expect(pairs.map((m) => m.mainRank)).toEqual([4, 5, 9, 11]);

    const pairStraights = generateBeatingMoves(hand, parseCombo(parseCards("3 3 4 4 5 5"))!);
    expect(pairStraights.some((m) => m.type === "pair_straight")).toBe(false);
    expect(pairStraights.some((m) => m.type === "bomb")).toBe(true);
    expect(pairStraights.some((m) => m.type === "rocket")).toBe(true);

    const tripleSingles = generateBeatingMoves(hand, parseCombo(parseCards("8 8 8 3"))!).filter(
      (m) => m.type === "triple_single",
    );
    expect(tripleSingles.length).toBeGreaterThan(0);
    for (const m of tripleSingles) {
      expect(m.mainRank).toBeGreaterThan(8);
      expect(m.size).toBe(4);
    }

    const straights = generateBeatingMoves(hand, parseCombo(parseCards("3 4 5 6 7 8"))!).filter(
      (m) => m.type === "straight",
    );
    expect(straights.length).toBeGreaterThan(0);
    for (const m of straights) {
      expect(m.size).toBe(6);
      expect(m.mainRank).toBeGreaterThan(8);
    }
  });

  it("所有候选都合法、确实能压过，且牌都来自手牌", () => {
    const handIds = new Set(hand.map((c) => c.id));
    const targets = ["3", "2", "5 5", "A", "3 4 5 6 7", "2 2", "小王", "3 3 3 4 4 4 5 6"];
    for (const spec of targets) {
      const target = parseCombo(parseCards(spec))!;
      const moves = generateBeatingMoves(hand, target);
      for (const move of moves) {
        expect(canBeat(move, target)).toBe(true);
        expect(move.cards.length).toBe(move.size);
        for (const c of move.cards) expect(handIds.has(c.id)).toBe(true);
        expect(new Set(move.cards.map((c) => c.id)).size).toBe(move.cards.length);
        // 生成的组合重新解析后应仍是合法牌型
        expect(parseCombo(move.cards)).not.toBeNull();
      }
    }
  });

  it("王炸无法被压；炸弹只能用更大炸弹或王炸压", () => {
    const bombHand = parseCards("4 4 4 4 6 6 6 6 小王 大王");
    expect(generateBeatingMoves(bombHand, parseCombo(parseCards("小王 大王"))!)).toHaveLength(0);
    const beats = generateBeatingMoves(bombHand, parseCombo(parseCards("5 5 5 5"))!);
    expect(beats.map((m) => m.type)).toEqual(["bomb", "rocket"]);
    expect(beats[0].mainRank).toBe(6);
  });
});

describe("牌堆与手牌操作", () => {
  it("整副牌 54 张且唯一", () => {
    const deck = createDeck();
    expect(deck).toHaveLength(54);
    expect(new Set(idsOf(deck)).size).toBe(54);
    expect(deck.filter((c) => c.suit === "joker")).toHaveLength(2);
  });

  it("removeCards 不修改原手牌，排序稳定", () => {
    const hand = parseCards("3 5 5 K 小王");
    const sorted = sortDesc(hand);
    const left = removeCards(sorted, parseCards("5 5"));
    expect(idsOf(left)).toEqual(idsOf(parseCards("小王 K 3")));
    expect(sorted).toHaveLength(5);
  });
});
