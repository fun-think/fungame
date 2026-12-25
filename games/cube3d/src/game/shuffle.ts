import { type Board, EMPTY, SHELL, clone } from "./board";
import { findAnyMove } from "./moves";
import type { Rng } from "./rng";

export const SHUFFLE_MAX_ATTEMPTS = 50;

/**
 * 原地洗牌自救：只搬「无壳且非空」的格，封锁壳与空位一律不动，特殊块随所属宝石一起走。
 * 洗到出现合法步为止；50 次仍无解则 regenerated = true，由调用方重开棋盘
 * （本模块不调 createBoard，避免 game/shuffle → game/create 的耦合）。
 */
export function shuffleTypes(
  b: Board,
  rng: Rng,
): { board: Board; attempts: number; regenerated: boolean } {
  const movable: number[] = [];
  for (let i = 0; i < b.types.length; i++) {
    if (b.types[i] === EMPTY || b.shell[i] === SHELL) continue;
    movable.push(i);
  }

  for (let attempt = 1; attempt <= SHUFFLE_MAX_ATTEMPTS; attempt++) {
    const out = clone(b);
    for (let k = movable.length - 1; k > 0; k--) {
      const j = rng.int(k + 1);
      const a = movable[k];
      const c = movable[j];
      const t = out.types[a];
      out.types[a] = out.types[c];
      out.types[c] = t;
      const s = out.special[a];
      out.special[a] = out.special[c];
      out.special[c] = s;
    }
    if (findAnyMove(out) !== null) return { board: out, attempts: attempt, regenerated: false };
  }

  return { board: b, attempts: SHUFFLE_MAX_ATTEMPTS, regenerated: true };
}
