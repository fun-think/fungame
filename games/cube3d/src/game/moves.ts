import { type Axis, type Board, EMPTY, SHELL, clone, idx, unidx } from "./board";
import { type MatchLine, findMatches } from "./match";

export interface Swap {
  a: number;
  b: number;
  axis: Axis;
  dir: 1 | -1;
}

function swapAt(arr: Int16Array | Uint8Array, i: number, j: number): void {
  const t = arr[i];
  arr[i] = arr[j];
  arr[j] = t;
}

/** 两端都必须非空、无壳，且互为六邻接；否则 null。 */
export function makeSwap(b: Board, a: number, other: number): Swap | null {
  const n = b.w * b.h * b.d;
  if (a === other || a < 0 || other < 0 || a >= n || other >= n) return null;
  if (b.types[a] === EMPTY || b.types[other] === EMPTY) return null;
  if (b.shell[a] === SHELL || b.shell[other] === SHELL) return null;

  const [ax, ay, az] = unidx(b, a);
  const [bx, by, bz] = unidx(b, other);
  const deltas: readonly [Axis, number][] = [
    ["x", bx - ax],
    ["y", by - ay],
    ["z", bz - az],
  ];
  const moved = deltas.filter(([, d]) => d !== 0);
  if (moved.length !== 1 || Math.abs(moved[0][1]) !== 1) return null;
  const [axis, d] = moved[0];
  return { a, b: other, axis, dir: d > 0 ? 1 : -1 };
}

export function applySwap(b: Board, s: Swap): Board {
  const out = clone(b);
  swapAt(out.types, s.a, s.b);
  swapAt(out.shell, s.a, s.b);
  swapAt(out.special, s.a, s.b);
  return out;
}

export function isSwapValid(b: Board, s: Swap | null): boolean {
  if (!s) return false;
  return findMatches(applySwap(b, s)).length > 0;
}

/** 每个无向邻接对只枚举一次：每格只试 +X/+Y/+Z。 */
function forEachNeighborPair(b: Board, fn: (s: Swap) => boolean | void): boolean {
  for (let z = 0; z < b.d; z++) {
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const a = idx(b, x, y, z);
        const cands: readonly [Axis, number, number, number][] = [
          ["x", x + 1, y, z],
          ["y", x, y + 1, z],
          ["z", x, y, z + 1],
        ];
        for (const [, nx, ny, nz] of cands) {
          if (nx >= b.w || ny >= b.h || nz >= b.d) continue;
          const s = makeSwap(b, a, idx(b, nx, ny, nz));
          if (!s) continue;
          if (fn(s) === true) return true;
        }
      }
    }
  }
  return false;
}

export function allMoves(b: Board): Swap[] {
  const out: Swap[] = [];
  forEachNeighborPair(b, (s) => {
    if (findMatches(applySwap(b, s)).length > 0) out.push(s);
  });
  return out;
}

export function findAnyMove(b: Board): { swap: Swap; lines: MatchLine[] } | null {
  let found: { swap: Swap; lines: MatchLine[] } | null = null;
  forEachNeighborPair(b, (s) => {
    const lines = findMatches(applySwap(b, s));
    if (lines.length === 0) return;
    found = { swap: s, lines };
    return true;
  });
  return found;
}
