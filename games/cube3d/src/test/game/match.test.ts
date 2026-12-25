import { describe, it, expect } from "vitest";
import { fromGrid } from "../../game/board";
import { findMatches, cellsOf } from "../../game/match";

const spec = (w: number, h: number, d: number) => ({ w, h, d, typeCount: 8 });

describe("findMatches 三轴成线", () => {
  it("X 轴 3 连", () => {
    const b = fromGrid(spec(3, 1, 1), [1, 1, 1]);
    const m = findMatches(b);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ axis: "x", type: 1, length: 3 });
    expect(m[0].cells).toEqual([0, 1, 2]);
  });

  it("Y 轴 4 连是一条线而不是两条 3 连", () => {
    const b = fromGrid(spec(1, 4, 1), [2, 2, 2, 2]);
    const m = findMatches(b);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ axis: "y", type: 2, length: 4 });
    expect(m[0].cells).toEqual([0, 1, 2, 3]);
  });

  it("Z 轴 5 连", () => {
    const b = fromGrid(spec(1, 1, 5), [0, 0, 0, 0, 0]);
    const m = findMatches(b);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ axis: "z", type: 0, length: 5 });
    expect(m[0].cells).toEqual([0, 1, 2, 3, 4]);
  });

  it("恰好 2 连不成线", () => {
    expect(findMatches(fromGrid(spec(2, 1, 1), [3, 3]))).toEqual([]);
  });

  it("同一条线上两段分离的 3 连返回两条线", () => {
    const m = findMatches(fromGrid(spec(7, 1, 1), [1, 1, 1, 2, 1, 1, 1]));
    expect(m).toHaveLength(2);
    expect(m[0].cells).toEqual([0, 1, 2]);
    expect(m[1].cells).toEqual([4, 5, 6]);
  });

  it("空格打断连续", () => {
    expect(findMatches(fromGrid(spec(5, 1, 1), [1, 1, -1, 1, 1]))).toEqual([]);
  });

  it("封锁壳打断连续且自身不成线", () => {
    const b = fromGrid(spec(5, 1, 1), [1, 1, 1, 1, 1], [2]);
    expect(findMatches(b)).toEqual([]);
  });

  it("一次交换成 T 形：两条线，消除并集 5 格", () => {
    //      0 5 1
    //      5 5 5     ← y=1 行 与 x=1 列 同型，交点 (1,1) 共用
    //      2 5 3
    const b = fromGrid(spec(3, 3, 1), [0, 5, 1, 5, 5, 5, 2, 5, 3]);
    const m = findMatches(b);
    expect(m).toHaveLength(2);
    const axes = m.map((l) => l.axis).sort();
    expect(axes).toEqual(["x", "y"]);
    expect([...cellsOf(m)].sort((p, q) => p - q)).toEqual([1, 3, 4, 5, 7]);
  });

  it("lineIndex 在同轴上互不相同且覆盖 0..n-1", () => {
    // 三轴都要 ≥3 才可能成线，故用 3×3×3 全同型盘
    const b = fromGrid(spec(3, 3, 3), new Array(3 * 3 * 3).fill(0));
    const m = findMatches(b);
    const expectCount: Record<string, number> = { x: 3 * 3, y: 3 * 3, z: 3 * 3 };
    for (const axis of ["x", "y", "z"] as const) {
      const ids = m.filter((l) => l.axis === axis).map((l) => l.lineIndex);
      expect(new Set(ids).size).toBe(expectCount[axis]);
      expect([...new Set(ids)].sort((p, q) => p - q)).toEqual(
        [...Array(expectCount[axis]).keys()],
      );
    }
  });
});
