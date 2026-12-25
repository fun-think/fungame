import { describe, it, expect } from "vitest";
import { type BoardSpec, create, unidx } from "../../game/board";
import { type Level, LEVELS, levelById } from "../../game/levels";

/** 用 board.unidx 还原成 "x,y,z"，避免两处公式漂移 */
const xyz = (l: Level): Set<string> => {
  const b = create(l as BoardSpec);
  return new Set((l.shells ?? []).map((i) => unidx(b, i).join(",")));
};

describe("六关数据", () => {
  it("与 spec §6 的表一致", () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(LEVELS.map((l) => [l.w, l.h, l.d])).toEqual([
      [4, 4, 4],
      [5, 5, 5],
      [5, 5, 5],
      [6, 6, 5],
      [6, 6, 6],
      [7, 7, 6],
    ]);
    expect(LEVELS.map((l) => l.typeCount)).toEqual([4, 4, 5, 5, 5, 6]);
    expect(LEVELS.map((l) => l.moves)).toEqual([20, 22, 24, 26, 28, 30]);
    expect(LEVELS.map((l) => l.coef)).toEqual([1.0, 1.1, 1.2, 1.35, 1.5, 1.7]);
    // Task 21 依 2000 局模拟器的分数分布调平后的门标（spec §6 的「三星门标」列同一张表）。
    // 数值本身的合理性由 `sim.test.ts` 那条「门标高于随机策略中位得分」看着，这里只钉「表没漂」。
    expect(LEVELS.map((l) => l.threeStar)).toEqual([11000, 74000, 41000, 31500, 61000, 89000]);
  });

  it("每关都有中文名与一句教学提示", () => {
    for (const l of LEVELS) {
      expect(l.name.length).toBeGreaterThan(0);
      expect(l.lesson.length).toBeGreaterThan(0);
      expect(l.targets.length).toBeGreaterThan(0);
    }
  });

  it("前四关与第六关没有封锁壳", () => {
    for (const id of [1, 2, 4, 6]) expect(levelById(id).shells ?? []).toEqual([]);
  });

  it("第 1、2、4 关目标", () => {
    expect(levelById(1).targets).toEqual([{ kind: "clearAny", n: 25 }]);
    expect(levelById(2).targets).toEqual([{ kind: "clearType", type: 0, n: 30 }]);
    expect(levelById(4).targets).toEqual([{ kind: "score", n: 12000 }]);
  });

  it("第 3 关壳在 y=2 的 4 条边中点 + 4 个角，共 8 格", () => {
    const l = levelById(3);
    expect(l.shells?.length).toBe(8);
    expect(xyz(l)).toEqual(
      new Set(["0,2,2", "4,2,2", "2,2,0", "2,2,4", "0,2,0", "4,2,0", "0,2,4", "4,2,4"]),
    );
    expect(l.targets).toEqual([
      { kind: "clearType", type: 1, n: 30 },
      { kind: "shells", n: 6 },
    ]);
  });

  it("第 5 关壳为 x,y,z ∈ {2,3} 的 8 格", () => {
    const l = levelById(5);
    expect(xyz(l)).toEqual(
      new Set(["2,2,2", "3,2,2", "2,3,2", "3,3,2", "2,2,3", "3,2,3", "2,3,3", "3,3,3"]),
    );
    expect(l.targets).toEqual([{ kind: "shells", n: 8 }]);
  });

  it("第 6 关三色各 55（Task 21 调平：20 在 30 步里太够，随机策略 97.05% 通关 n=2000，spec §6 要它 < 15%）", () => {
    expect(levelById(6).targets).toEqual([{ kind: "clearEach", types: [0, 1, 2], n: 55 }]);
  });

  it("levelById 找不到抛 RangeError", () => {
    expect(() => levelById(0)).toThrow(RangeError);
    expect(() => levelById(7)).toThrow(RangeError);
  });
});
