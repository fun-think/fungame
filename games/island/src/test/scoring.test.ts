import { describe, expect, it } from "vitest";
import { DIFFICULTIES, RANK_TABLE, levelForXp, rankFor, xpTotalForLevel } from "../game/config";

describe("scoring & progression", () => {
  it("xp thresholds grow linearly", () => {
    expect(xpTotalForLevel(1)).toBe(0);
    expect(xpTotalForLevel(2)).toBe(300);
    expect(xpTotalForLevel(3)).toBe(800);
    expect(xpTotalForLevel(4)).toBe(1500);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(299)).toBe(1);
    expect(levelForXp(300)).toBe(2);
    expect(levelForXp(799)).toBe(2);
    expect(levelForXp(800)).toBe(3);
    expect(levelForXp(1500)).toBe(4);
    expect(levelForXp(999999)).toBeGreaterThan(10);
  });

  it("ranks follow score thresholds", () => {
    expect(rankFor(0)).toBe("C");
    expect(rankFor(6199)).toBe("C");
    expect(rankFor(6200)).toBe("B");
    expect(rankFor(9500)).toBe("A");
    expect(rankFor(12500)).toBe("S");
    expect(rankFor(999999)).toBe("S");
    // 阈值单调
    for (let i = 1; i < RANK_TABLE.length; i++) expect(RANK_TABLE[i].min).toBeLessThan(RANK_TABLE[i - 1].min);
  });

  it("difficulty multipliers are ordered", () => {
    expect(DIFFICULTIES.easy.scoreMul).toBeLessThan(DIFFICULTIES.veteran.scoreMul);
    expect(DIFFICULTIES.veteran.scoreMul).toBeLessThan(DIFFICULTIES.maniac.scoreMul);
    expect(DIFFICULTIES.easy.dmgMul).toBeLessThan(DIFFICULTIES.veteran.dmgMul);
    expect(DIFFICULTIES.maniac.dmgMul).toBeGreaterThan(DIFFICULTIES.veteran.dmgMul);
  });
});
