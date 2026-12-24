import { type Axis, type Board, EMPTY, SHELL, LINE_AXIS, forEachLine } from "./board";

export interface MatchLine {
  axis: Axis;
  /** 该轴上第几条线（forEachLine 的枚举顺序） */
  lineIndex: number;
  cells: number[];
  type: number;
  length: number;
}

/** 带壳的格不是宝石：既不成线，也打断连续。 */
function matchableAt(b: Board, i: number): number {
  return b.shell[i] === SHELL ? EMPTY : b.types[i];
}

export function findMatches(b: Board): MatchLine[] {
  const out: MatchLine[] = [];
  for (const axis of LINE_AXIS) {
    let lineIndex = 0;
    forEachLine(b, axis, (cells) => {
      let start = 0;
      for (let k = 1; k <= cells.length; k++) {
        const prev = matchableAt(b, cells[k - 1]);
        const cur = k === cells.length ? EMPTY : matchableAt(b, cells[k]);
        if (cur !== prev) {
          const len = k - start;
          if (prev !== EMPTY && len >= 3) {
            out.push({ axis, lineIndex, cells: cells.slice(start, k), type: prev, length: len });
          }
          start = k;
        }
      }
      lineIndex++;
    });
  }
  return out;
}

/** 若干条线合并成去重的消除格集合（T/L 形的交点只算一次）。 */
export function cellsOf(lines: readonly MatchLine[]): Set<number> {
  const s = new Set<number>();
  for (const l of lines) for (const c of l.cells) s.add(c);
  return s;
}
