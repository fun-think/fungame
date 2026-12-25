import { describe, it, expect } from "vitest";
import { type Board, type BoardSpec, fromGrid, create, EMPTY } from "../../game/board";
import { mulberry32 } from "../../game/rng";
import { findAnyMove } from "../../game/moves";
import { shuffleTypes, SHUFFLE_MAX_ATTEMPTS } from "../../game/shuffle";

const spec = (w: number, h: number, d: number, typeCount = 2): BoardSpec => ({ w, h, d, typeCount });
/** 死局盘：2×3×1 两列各 3 格，任何交换都无法让任一列同色 */
const deadlock = (): Board => fromGrid(spec(2, 3, 1), [0, 0, 0, 1, 1, 1]);
const shellCells = (b: Board) => {
  const out: number[] = [];
  for (let i = 0; i < b.shell.length; i++) if (b.shell[i] === 1) out.push(i);
  return out;
};

describe("shuffleTypes 死局自救", () => {
  it("上限是 50", () => {
    expect(SHUFFLE_MAX_ATTEMPTS).toBe(50);
  });

  it("死局盘洗后有解", () => {
    const res = shuffleTypes(deadlock(), mulberry32(4));
    expect(res.attempts).toBeGreaterThanOrEqual(1);
    expect(res.regenerated).toBe(false);
    expect(findAnyMove(res.board)).not.toBeNull();
  });

  it("封锁壳的位置与数量不变，壳内宝石类型可以变", () => {
    const b = fromGrid(spec(3, 4, 1, 4), [0, 0, 1, 1, 2, 2, 0, 1, 2, 0, 1, 2], [1, 5]);
    const res = shuffleTypes(b, mulberry32(12));
    expect(shellCells(res.board)).toEqual([1, 5]);
    expect(res.board.types[1]).not.toBe(EMPTY);
  });

  it("空格保持为空", () => {
    const b = create(spec(3, 3, 1, 3));
    b.types[0] = 0;
    b.types[1] = 1;
    b.types[2] = 2;
    const res = shuffleTypes(b, mulberry32(6));
    for (let i = 3; i < 9; i++) expect(res.board.types[i]).toBe(EMPTY);
  });

  it("同种子结果一致", () => {
    const a = shuffleTypes(deadlock(), mulberry32(99));
    const b = shuffleTypes(deadlock(), mulberry32(99));
    expect([...a.board.types]).toEqual([...b.board.types]);
  });

  it("special 随所属宝石一起搬动", () => {
    const b = fromGrid(spec(2, 3, 1, 2), [0, 0, 0, 1, 1, 1]);
    b.special[0] = 2; // LINE_Y
    const res = shuffleTypes(b, mulberry32(3));
    const withSpecial: number[] = [];
    for (let i = 0; i < res.board.special.length; i++) if (res.board.special[i] === 2) withSpecial.push(i);
    expect(withSpecial.length).toBe(1); // 特殊块既没被复制也没被丢掉
    expect([...res.board.types].filter((t) => t === 0).length).toBe(
      [...b.types].filter((t) => t === 0).length,
    ); // 每种宝石的总个数守恒，只是换了位置
  });
});
