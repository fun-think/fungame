import { type Board, EMPTY, SHELL, clone, forEachColumn } from "./board";

export interface FallMove {
  from: number;
  to: number;
}

export interface GravityResult {
  board: Board;
  moves: FallMove[];
}

/**
 * 单侧 -Y 重力：每个 (x,z) 柱独立压实。
 * 带封锁壳的格既不掉落，也阻断上方块穿透 —— 柱被壳切成上下若干段，各自独立塌落。
 */
export function applyGravity(b: Board): GravityResult {
  const out = clone(b);
  const moves: FallMove[] = [];

  forEachColumn(b, (_x, _z, cellsTopDown) => {
    const cells = [...cellsTopDown].reverse(); // 自底向上

    const compact = (seg: number[]) => {
      const payloads = seg
        .filter((i) => b.types[i] !== EMPTY)
        .map((i) => ({ type: b.types[i], shell: b.shell[i], special: b.special[i], src: i }));
      seg.forEach((dest, j) => {
        const p = payloads[j];
        if (!p) {
          out.types[dest] = EMPTY;
          out.shell[dest] = 0;
          out.special[dest] = 0;
          return;
        }
        out.types[dest] = p.type;
        out.shell[dest] = p.shell;
        out.special[dest] = p.special;
        if (p.src !== dest) moves.push({ from: p.src, to: dest });
      });
    };

    let start = 0;
    for (let k = 0; k <= cells.length; k++) {
      const isShell = k < cells.length && b.shell[cells[k]] === SHELL;
      if (k === cells.length || isShell) {
        compact(cells.slice(start, k));
        start = k + 1; // 壳格本身留在原位
      }
    }
  });

  return { board: out, moves };
}
