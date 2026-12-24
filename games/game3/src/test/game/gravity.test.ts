import { describe, it, expect } from "vitest";
import { fromGrid, LINE_Y, EMPTY, type Board } from "../../game/board";
import { applyGravity, type FallMove } from "../../game/gravity";

const spec = (w: number, h: number, d: number) => ({ w, h, d, typeCount: 8 });
const sorted = (moves: FallMove[]) => [...moves].sort((a, b) => a.from - b.from || a.to - b.to);
const types = (b: Board) => [...b.types];

describe("applyGravity 单侧 -Y 塌落", () => {
  it("单柱压实", () => {
    const b = fromGrid(spec(1, 4, 1), [0, -1, 1, -1]);
    const res = applyGravity(b);
    expect(types(res.board)).toEqual([0, 1, -1, -1]);
    expect(res.moves).toEqual([{ from: 2, to: 1 }]);
  });

  it("相对顺序保持", () => {
    const b = fromGrid(spec(1, 4, 1), [5, 4, -1, 3]);
    const res = applyGravity(b);
    expect(types(res.board)).toEqual([5, 4, 3, -1]);
    expect(res.moves).toEqual([{ from: 3, to: 2 }]);
  });

  it("多柱各自独立压实", () => {
    // 柱 x=0 洞在底部，柱 x=1 洞在中部（idx = x + 2y）
    const b = fromGrid(spec(2, 3, 1), [-1, 5, 3, -1, 4, 6]);
    const res = applyGravity(b);
    expect(types(res.board)).toEqual([3, 5, 4, 6, -1, -1]);
    expect(sorted(res.moves)).toEqual([
      { from: 2, to: 0 },
      { from: 4, to: 2 },
      { from: 5, to: 3 },
    ]);
  });

  it("shell 与 special 随所属宝石一起移动", () => {
    const b = fromGrid(spec(1, 3, 1), [-1, 2, 4]);
    b.special[2] = LINE_Y;
    const res = applyGravity(b);
    expect(types(res.board)).toEqual([2, 4, -1]);
    expect(res.board.special[1]).toBe(LINE_Y); // 4 落到 y=1，special 跟着
    expect(res.board.special[2]).toBe(0);
  });

  it("封锁壳不掉落，且上方块不能穿透它下落", () => {
    const b = fromGrid(spec(1, 5, 1), [0, 1, 2, 3, 4], [2]);
    b.types[0] = EMPTY; // 清掉 y=0
    const res = applyGravity(b);
    // y=1 的块落到同段的 y=0；但壳上方的 3、4 一步都没动
    expect(types(res.board)).toEqual([1, EMPTY, 2, 3, 4]);
    expect(res.moves).toEqual([{ from: 1, to: 0 }]);
    expect(res.board.shell[2]).toBe(1);
  });

  it("柱被壳切成上下两段，各自塌落", () => {
    const b = fromGrid(spec(1, 5, 1), [0, 1, 2, 3, 4], [2]);
    b.types[0] = EMPTY; // 下段洞在 y=0
    b.types[3] = EMPTY; // 上段洞在 y=3
    const res = applyGravity(b);
    expect(types(res.board)).toEqual([1, EMPTY, 2, 4, EMPTY]);
    expect(sorted(res.moves)).toEqual([
      { from: 1, to: 0 },
      { from: 4, to: 3 },
    ]);
  });

  it("不就地修改输入棋盘", () => {
    const b = fromGrid(spec(1, 4, 1), [0, -1, 1, -1]);
    const before = types(b);
    applyGravity(b);
    expect(types(b)).toEqual(before);
  });

  it("已满的柱不产生任何 move", () => {
    const b = fromGrid(spec(2, 2, 2), [0, 1, 2, 3, 4, 5, 6, 7]);
    expect(applyGravity(b).moves).toEqual([]);
  });
});
