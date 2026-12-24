import { type Board, EMPTY, clone, breakShell, neighbors6 } from "./board";
import { type MatchLine, cellsOf, findMatches } from "./match";
import { applyGravity } from "./gravity";
import { type Spawn, refillFromTop } from "./refill";
import type { Rng } from "./rng";

/** 连锁层数上限：超过即不变量被破坏（bug），抛错交给 ErrorBoundary，不静默死循环。 */
export const MAX_CHAIN = 40;

export interface ClearLayer {
  /** 1-based 连锁层号 */
  chain: number;
  lines: MatchLine[];
  /** 去重后的消除格，升序 */
  cleared: number[];
  /** 与 cleared 一一对齐的宝石类型（消除前的值），目标计数靠它 */
  clearedTypes: number[];
  brokenShells: number[];
  spawns: Spawn[];
  /** clear → gravity → refill 之后的棋盘 */
  boardAfter: Board;
}

export interface Resolution {
  board: Board;
  layers: ClearLayer[];
  totalCleared: number;
  totalShells: number;
}

/** 置空被消格，并破掉与它们六邻接的封锁壳。 */
function clearWithShells(b: Board, cleared: ReadonlySet<number>): { board: Board; brokenShells: number[] } {
  const out = clone(b);
  const broken = new Set<number>();
  for (const i of cleared) {
    out.types[i] = EMPTY;
    out.special[i] = 0;
    out.shell[i] = 0;
    for (const n of neighbors6(out, i)) {
      if (breakShell(out, n)) broken.add(n);
    }
  }
  return { board: out, brokenShells: [...broken].sort((a, c) => a - c) };
}

function runLoop(start: Board, rng: Rng, seedCells: readonly number[] | null): Resolution {
  let board = clone(start);
  const layers: ClearLayer[] = [];
  let totalCleared = 0;
  let totalShells = 0;

  for (;;) {
    let lines: MatchLine[];
    let clearedSet: Set<number>;
    if (seedCells !== null && layers.length === 0) {
      // 线爆块触发：强行清除选定格，这一步不计线长加成
      lines = [];
      clearedSet = new Set(seedCells);
    } else {
      lines = findMatches(board);
      if (lines.length === 0) break;
      clearedSet = cellsOf(lines);
    }

    const cleared = [...clearedSet].sort((p, q) => p - q);
    const clearedTypes = cleared.map((i) => board.types[i]);
    const { board: clearedBoard, brokenShells } = clearWithShells(board, clearedSet);
    const fallen = applyGravity(clearedBoard).board;
    const filled = refillFromTop(fallen, rng);

    if (layers.length >= MAX_CHAIN) throw new Error(`chain overflow: 连锁超过 ${MAX_CHAIN} 层`);
    layers.push({
      chain: layers.length + 1,
      lines,
      cleared,
      clearedTypes,
      brokenShells,
      spawns: filled.spawns,
      boardAfter: filled.board,
    });
    totalCleared += cleared.length;
    totalShells += brokenShells.length;
    board = filled.board;
  }

  return { board, layers, totalCleared, totalShells };
}

export function resolveBoard(b: Board, rng: Rng): Resolution {
  return runLoop(b, rng, null);
}

/** 从「已被点爆的格」开始清除，之后照常接上塌落与连锁（线爆块用）。 */
export function resolveCells(b: Board, cells: readonly number[], rng: Rng): Resolution {
  return runLoop(b, rng, cells);
}
