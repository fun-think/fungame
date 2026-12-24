import { describe, it, expect } from "vitest";
import { fromGrid, create, idx, EMPTY, LINE_NONE, type Board } from "../../game/board";
import { mulberry32 } from "../../game/rng";
import { refillFromTop } from "../../game/refill";

const spec = (w: number, h: number, d: number, typeCount = 4) => ({ w, h, d, typeCount });
const types = (b: Board) => [...b.types];

describe("refillFromTop 顶部补块", () => {
  it("补满后无空洞，新块无壳无特殊", () => {
    const b = fromGrid(spec(2, 3, 1), [-1, 5, -1, 6, -1, -1]);
    const res = refillFromTop(b, mulberry32(3));
    expect(types(res.board)).not.toContain(EMPTY);
    for (let i = 0; i < res.board.types.length; i++) {
      expect(res.board.shell[i]).toBe(0);
      expect(res.board.special[i]).toBe(LINE_NONE);
    }
  });

  it("离盘顶越远的空位，虚拟起点越高", () => {
    const b = create(spec(1, 5, 1));
    b.types[0] = 7;
    b.types[1] = 7;
    b.types[2] = 7; // y=3, y=4 为空
    const res = refillFromTop(b, mulberry32(11));
    const byCell = new Map(res.spawns.map((s) => [s.cell, s.spawnY]));
    expect(byCell.get(idx(b, 0, 4, 0))).toBe(5); // 最顶上的空位：h + 0
    expect(byCell.get(idx(b, 0, 3, 0))).toBe(6); // 再往下一个：h + 1
    expect(res.spawns.length).toBe(2);
  });

  it("新块类型取自 typeCount 且都能出现", () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 500; seed++) {
      const b = create(spec(1, 1, 1, 4));
      const res = refillFromTop(b, mulberry32(seed));
      const t = res.board.types[0];
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(4);
      seen.add(t);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });

  it("同种子同盘可复现", () => {
    const mk = () => fromGrid(spec(3, 3, 3, 4), new Array(27).fill(EMPTY));
    const a = refillFromTop(mk(), mulberry32(77));
    const b = refillFromTop(mk(), mulberry32(77));
    expect(types(a.board)).toEqual(types(b.board));
    expect(a.spawns).toEqual(b.spawns);
  });

  it("无空位时不产生 spawn 且棋盘等价", () => {
    const b = fromGrid(spec(2, 2, 1), [0, 1, 2, 3]);
    const res = refillFromTop(b, mulberry32(1));
    expect(res.spawns).toEqual([]);
    expect(types(res.board)).toEqual([0, 1, 2, 3]);
  });

  it("不就地修改输入棋盘", () => {
    const b = create(spec(1, 3, 1));
    const before = types(b);
    refillFromTop(b, mulberry32(2));
    expect(types(b)).toEqual(before);
  });
});
