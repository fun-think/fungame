import { describe, it, expect } from "vitest";
import { type BoardSpec, fromGrid, create, idx, hasShell, EMPTY } from "../../game/board";
import { mulberry32 } from "../../game/rng";
import { resolveBoard, resolveCells, MAX_CHAIN } from "../../game/resolve";

const spec = (w: number, h: number, d: number, typeCount = 8): BoardSpec => ({ w, h, d, typeCount });

/** 底纹 (x+2y+3z)%typeCount：三轴都无 3 连 */
function calm(w: number, h: number, d: number, typeCount = 4): ReturnType<typeof create> {
  const b = create(spec(w, h, d, typeCount));
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) b.types[idx(b, x, y, z)] = (x + 2 * y + 3 * z) % typeCount;
  return b;
}

describe("resolveBoard", () => {
  it("MAX_CHAIN 是 40", () => {
    expect(MAX_CHAIN).toBe(40);
  });

  it("一次消除：一层、清 3 格、补满", () => {
    const b = calm(4, 3, 2, 4);
    for (let x = 0; x < 3; x++) b.types[idx(b, x, 0, 0)] = 3; // 埋一条 x 向 3 连
    b.types[idx(b, 3, 0, 0)] = 0; // 底纹这里本来是 3，不清掉就成 4 连了
    const res = resolveBoard(b, mulberry32(5));
    expect(res.layers.length).toBe(1);
    expect(res.layers[0].chain).toBe(1);
    expect(res.layers[0].cleared.length).toBe(3);
    expect(res.totalCleared).toBe(3);
    expect([...res.board.types]).not.toContain(EMPTY);
  });

  it("clearedTypes 与 cleared 一一对齐（目标计数要靠它）", () => {
    const b = calm(4, 3, 2, 4);
    for (let x = 0; x < 3; x++) b.types[idx(b, x, 0, 0)] = 3;
    b.types[idx(b, 3, 0, 0)] = 0;
    const res = resolveBoard(b, mulberry32(5));
    const layer = res.layers[0];
    expect(layer.clearedTypes.length).toBe(layer.cleared.length);
    for (let k = 0; k < layer.cleared.length; k++) expect(layer.clearedTypes[k]).toBe(3);
  });

  it("破壳：与被消格六邻接的壳破，对角的壳不动", () => {
    const b = calm(3, 2, 2, 4);
    for (let x = 0; x < 3; x++) b.types[idx(b, x, 0, 0)] = 3;
    const near = idx(b, 1, 1, 0); // 与被消的 (1,0,0) 六邻接
    const diagonal = idx(b, 0, 1, 1); // 与 (0,0,0) 是面对角，不算邻接
    b.shell[near] = 1;
    b.shell[diagonal] = 1;
    const res = resolveBoard(b, mulberry32(9));
    expect(res.layers[0].brokenShells).toEqual([near]);
    expect(res.totalShells).toBe(1);
    expect(hasShell(res.layers[0].boardAfter, near)).toBe(false);
    expect(res.layers[0].boardAfter.types[near]).not.toBe(EMPTY); // 内部宝石露出而非消失
    expect(hasShell(res.layers[0].boardAfter, diagonal)).toBe(true);
  });

  it("不就地修改输入棋盘", () => {
    const b = calm(4, 3, 2, 4);
    for (let x = 0; x < 3; x++) b.types[idx(b, x, 0, 0)] = 3;
    const before = [...b.types];
    resolveBoard(b, mulberry32(5));
    expect([...b.types]).toEqual(before);
  });

  it("同种子同盘 → 逐层 boardAfter 完全一致", () => {
    const mk = () => {
      const b = calm(5, 5, 3, 4);
      for (let x = 0; x < 3; x++) b.types[idx(b, x, 0, 0)] = 3;
      for (let z = 0; z < 3; z++) b.types[idx(b, 0, 1, z)] = 2;
      return b;
    };
    const a = resolveBoard(mk(), mulberry32(31));
    const c = resolveBoard(mk(), mulberry32(31));
    expect(a.layers.map((l) => [...l.boardAfter.types])).toEqual(c.layers.map((l) => [...l.boardAfter.types]));
    expect(a.totalCleared).toBe(c.totalCleared);
  });

  it("resolveCells：从指定格强行开始清除，再接上正常连锁", () => {
    const b = calm(4, 3, 2, 4);
    const cells = [idx(b, 1, 0, 0), idx(b, 0, 0, 0)];
    const res = resolveCells(b, cells, mulberry32(3));
    expect(res.layers.length).toBeGreaterThanOrEqual(1);
    expect(res.layers[0].cleared).toEqual([...cells].sort((p, q) => p - q));
    expect(res.layers[0].lines).toEqual([]); // 强行清除不计线长加成
    expect(res.totalCleared).toBe(2);
    expect([...res.board.types]).not.toContain(EMPTY);
  });

  it("没有现成线时不做任何改动", () => {
    const b = fromGrid(spec(3, 3, 3, 4), Array.from({ length: 27 }, (_, i) => (i * 3) % 4));
    const res = resolveBoard(b, mulberry32(2));
    expect(res.layers).toEqual([]);
    expect(res.totalCleared).toBe(0);
    expect([...res.board.types]).toEqual([...b.types]);
  });
});
