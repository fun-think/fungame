import { describe, it, expect } from "vitest";
import { BASE_PER_GEM, CHAIN_CAP, chainMult, lenBonus, lineScore } from "../../game/score";

describe("计分", () => {
  it("常数与 spec 一致", () => {
    expect(BASE_PER_GEM).toBe(60);
    expect(CHAIN_CAP).toBe(8);
  });

  it("chainMult：1.5 的连锁层次幂，封顶 8", () => {
    expect(chainMult(1)).toBe(1);
    expect(chainMult(2)).toBe(1.5);
    expect(chainMult(3)).toBe(2.25);
    expect(chainMult(12)).toBe(8);
    expect(chainMult(0)).toBe(1); // 防御：第 0 层当作第 1 层
  });

  it("lenBonus：3→1.0 4→1.5 ≥5→2.5", () => {
    expect(lenBonus(3)).toBe(1.0);
    expect(lenBonus(4)).toBe(1.5);
    expect(lenBonus(5)).toBe(2.5);
    expect(lenBonus(9)).toBe(2.5);
  });

  it("lineScore = 60 × 线长 × 连锁倍率 × 线长加成 × 关卡系数", () => {
    expect(lineScore(3, 1, 1)).toBe(180);
    expect(lineScore(4, 1, 1)).toBe(360);
    expect(lineScore(3, 2, 1)).toBe(270);
    expect(lineScore(4, 2, 1.35)).toBe(Math.round(60 * 4 * 1.5 * 1.5 * 1.35));
    expect(lineScore(4, 2, 1.35)).toBe(729);
  });

  it("返回整数", () => {
    for (const [len, chain, coef] of [[3, 1, 1.35], [5, 4, 1.7], [4, 7, 1.35]] as const) {
      expect(Number.isInteger(lineScore(len, chain, coef))).toBe(true);
    }
  });
});
