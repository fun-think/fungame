import { type Board, type BoardSpec, SHELL, create } from "./board";
import { findMatches } from "./match";
import { findAnyMove } from "./moves";
import type { Rng } from "./rng";

const MAX_SETTLE_ROUNDS = 500;
const MAX_REGEN_ATTEMPTS = 64;

/**
 * 生成初始盘：填满 → 消掉现成线 → 置封锁壳 → 要求有解。
 * 无解则整体重生成。同种子必然同盘。
 */
export function createBoard(spec: BoardSpec, rng: Rng): Board {
  for (let attempt = 0; attempt < MAX_REGEN_ATTEMPTS; attempt++) {
    const b = create(spec);
    for (let i = 0; i < b.types.length; i++) b.types[i] = rng.int(spec.typeCount);

    let rounds = 0;
    for (;;) {
      const lines = findMatches(b);
      if (lines.length === 0) break;
      if (++rounds > MAX_SETTLE_ROUNDS) throw new Error("createBoard: 消解现成线超过上限");
      for (const l of lines) for (const c of l.cells) b.types[c] = rng.int(spec.typeCount);
    }

    // 壳打断连续，只会让成线更松，所以置壳后再查一次即可
    for (const i of spec.shells ?? []) {
      b.shell[i] = SHELL;
      b.types[i] = rng.int(spec.typeCount);
    }
    if (findMatches(b).length > 0) continue;
    if (findAnyMove(b) === null) continue;
    return b;
  }
  throw new Error(`createBoard: ${MAX_REGEN_ATTEMPTS} 次仍未生成有解的初始盘`);
}
