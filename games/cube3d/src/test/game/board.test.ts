import { describe, it, expect } from "vitest";
import {
  create,
  fromGrid,
  clone,
  size,
  idx,
  unidx,
  inBounds,
  get,
  set,
  hasShell,
  breakShell,
  axisLen,
  forEachLine,
  forEachColumn,
  neighbors6,
  posOf,
  LINE_AXIS,
  EMPTY,
} from "../../game/board";

describe("board 寻址", () => {
  it("idx/unidx 往返且逐格唯一", () => {
    const b = create({ w: 5, h: 6, d: 4, typeCount: 4 });
    const seen = new Set<number>();
    for (let z = 0; z < 4; z++)
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 5; x++) {
          const i = idx(b, x, y, z);
          const [X, Y, Z] = unidx(b, i);
          expect([X, Y, Z]).toEqual([x, y, z]);
          seen.add(i);
        }
    expect(seen.size).toBe(5 * 6 * 4);
    expect(size(b)).toBe(120);
  });

  it("idx 越界抛 RangeError", () => {
    const b = create({ w: 3, h: 3, d: 3, typeCount: 4 });
    expect(() => idx(b, 3, 0, 0)).toThrow(RangeError);
    expect(() => idx(b, -1, 0, 0)).toThrow(RangeError);
    expect(() => idx(b, 0, 3, 0)).toThrow(RangeError);
    expect(() => idx(b, 0, 0, -1)).toThrow(RangeError);
    expect(inBounds(b, 2, 2, 2)).toBe(true);
    expect(inBounds(b, 3, 2, 2)).toBe(false);
  });

  it("create 全空、fromGrid 按 idx 顺序填充", () => {
    const b = create({ w: 2, h: 2, d: 1, typeCount: 4 });
    expect([...b.types]).toEqual([EMPTY, EMPTY, EMPTY, EMPTY]);
    const g = fromGrid({ w: 2, h: 2, d: 1, typeCount: 4 }, [0, 1, 2, 3]);
    expect([...g.types]).toEqual([0, 1, 2, 3]);
  });

  it("clone 是深拷贝，改副本不影响原盘", () => {
    const g = fromGrid({ w: 2, h: 1, d: 1, typeCount: 4 }, [0, 1], [1]);
    const c = clone(g);
    c.types[0] = 3;
    c.shell[0] = 1;
    expect(g.types[0]).toBe(0);
    expect(g.shell[0]).toBe(0);
  });

  it("forEachLine 沿该轴的长度收集、三条轴各覆盖每格恰好一次", () => {
    const b = create({ w: 4, h: 5, d: 3, typeCount: 4 });
    expect([axisLen(b, "x"), axisLen(b, "y"), axisLen(b, "z")]).toEqual([4, 5, 3]);
    for (const axis of LINE_AXIS) {
      const counts = new Map<number, number>();
      forEachLine(b, axis, (cells) => {
        expect(cells.length).toBe(axisLen(b, axis));
        cells.forEach((c) => counts.set(c, (counts.get(c) ?? 0) + 1));
      });
      expect([...counts.values()].every((n) => n === 1)).toBe(true);
      expect(counts.size).toBe(60);
    }
  });

  it("forEachColumn 自顶向下给出每柱，覆盖所有柱", () => {
    const b = create({ w: 3, h: 4, d: 2, typeCount: 4 });
    const cols: string[] = [];
    forEachColumn(b, (x, z, cellsTopDown) => {
      expect(cellsTopDown.length).toBe(4);
      expect(cellsTopDown[0]).toBe(idx(b, x, 3, z));
      expect(cellsTopDown[3]).toBe(idx(b, x, 0, z));
      cols.push(`${x},${z}`);
    });
    expect(cols.length).toBe(6);
  });

  it("neighbors6 只返回界内索引", () => {
    const b = create({ w: 3, h: 3, d: 3, typeCount: 4 });
    expect(neighbors6(b, idx(b, 1, 1, 1)).length).toBe(6);
    expect(neighbors6(b, idx(b, 0, 0, 0)).sort((p, q) => p - q)).toEqual(
      [idx(b, 1, 0, 0), idx(b, 0, 1, 0), idx(b, 0, 0, 1)].sort((p, q) => p - q),
    );
  });

  it("posOf 以体积中心为原点、随 spread 线性放大", () => {
    const b = create({ w: 3, h: 3, d: 3, typeCount: 4 });
    expect(posOf(b, idx(b, 1, 1, 1), 1)).toEqual([0, 0, 0]);
    expect(posOf(b, idx(b, 0, 0, 0), 1)).toEqual([-1, -1, -1]);
    expect(posOf(b, idx(b, 0, 0, 0), 2.2)).toEqual([-2.2, -2.2, -2.2]);
  });

  it("breakShell 只破一次并报告", () => {
    const b = fromGrid({ w: 2, h: 2, d: 2, typeCount: 4 }, [0, 1, 2, 3, 0, 1, 2, 3], [5]);
    expect(hasShell(b, 5)).toBe(true);
    expect(breakShell(b, 5)).toBe(true);
    expect(hasShell(b, 5)).toBe(false);
    expect(breakShell(b, 5)).toBe(false);
    expect(get(b, 1, 0, 1)).toBe(1); // 破壳后内部宝石仍在
  });

  it("set 写入后可读回", () => {
    const b = create({ w: 2, h: 2, d: 1, typeCount: 4 });
    set(b, 1, 1, 0, 2);
    expect(get(b, 1, 1, 0)).toBe(2);
    expect(b.types[idx(b, 1, 1, 0)]).toBe(2);
  });
});
