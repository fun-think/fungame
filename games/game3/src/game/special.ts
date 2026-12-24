import { type Axis, type Board, LINE_X, LINE_Y, LINE_Z, axisLen, clone, unidx } from "./board";
import type { ClearLayer } from "./resolve";

const CODE: Record<Axis, number> = { x: LINE_X, y: LINE_Y, z: LINE_Z };

export function specialAxis(code: number): Axis | null {
  return code === LINE_X ? "x" : code === LINE_Y ? "y" : code === LINE_Z ? "z" : null;
}

/** 某条 ≥4 的线穿过 swapCell 时，在该格记下这条线的轴向。只生成一个。 */
export function maybeSpawnSpecial(b: Board, layer: ClearLayer, swapCell: number): Board {
  const line = layer.lines.find((l) => l.length >= 4 && l.cells.includes(swapCell));
  if (!line) return b;
  const out = clone(b);
  out.special[swapCell] = CODE[line.axis];
  return out;
}

/** 沿该格记录的轴向清整条直线；挡在路上的封锁壳一并清除。 */
export function lineClearCells(b: Board, cell: number): number[] {
  const axis = specialAxis(b.special[cell]);
  if (!axis) return [];
  const [x, y, z] = unidx(b, cell);
  const base: Record<Axis, number> = { x, y, z };
  const out: number[] = [];
  for (let k = 0; k < axisLen(b, axis); k++) {
    const p = { ...base, [axis]: k };
    out.push(p.x + b.w * (p.y + b.h * p.z));
  }
  return out.sort((a, c) => a - c);
}
