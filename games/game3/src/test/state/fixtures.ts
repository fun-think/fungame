import { type Board, fromGrid } from "../../game/board";
import { makeSwap, isSwapValid, allMoves } from "../../game/moves";

/** 死局盘：2×3×1 两列各 3 格，任何交换都无法让任一列同色 */
export function deadlockBoardFixture(): Board {
  return fromGrid({ w: 2, h: 3, d: 1, typeCount: 2 }, [0, 0, 0, 1, 1, 1]);
}

/** 扫一对「能换但换不出线」的相邻格，用来驱动 swapback 分支 */
export function findInvalidNeighbor(state: { board: Board }): { a: number; b: number } {
  const b = state.board;
  for (const candidate of allNeighborPairs(b)) {
    const s = makeSwap(b, candidate.a, candidate.b);
    if (s && !isSwapValid(b, s)) return candidate;
  }
  throw new Error("这个盘上找不到非法相邻格，测试夹具需要换一个种子");
}

function allNeighborPairs(b: Board): { a: number; b: number }[] {
  const out: { a: number; b: number }[] = [];
  for (let z = 0; z < b.d; z++)
    for (let y = 0; y < b.h; y++)
      for (let x = 0; x < b.w; x++) {
        const a = x + b.w * (y + b.h * z);
        for (const [dx, dy, dz] of [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ] as const) {
          const nx = x + dx,
            ny = y + dy,
            nz = z + dz;
          if (nx >= b.w || ny >= b.h || nz >= b.d) continue;
          out.push({ a, b: nx + b.w * (ny + b.h * nz) });
        }
      }
  return out;
}

/** 有解的相邻格对（allMoves 已按合法性过滤） */
export function anyValidPair(board: Board): { a: number; b: number } {
  const moves = allMoves(board);
  if (moves.length === 0) throw new Error("死局盘没有合法步");
  return { a: moves[0].a, b: moves[0].b };
}
