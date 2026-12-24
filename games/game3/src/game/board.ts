export type Axis = "x" | "y" | "z";

export const EMPTY = -1;
export const SHELL = 1;

/** 线爆块记录的轴向：0 无，1/2/3 = 沿 x/y/z 清整条直线。 */
export const LINE_NONE = 0;
export const LINE_X = 1;
export const LINE_Y = 2;
export const LINE_Z = 3;

export const LINE_AXIS: readonly Axis[] = ["x", "y", "z"];

/** 相邻两格中心在世界里的基准间距（格边长）。spread 只放大它，不放大宝石本身。 */
export const CELL = 1;

export interface Board {
  readonly w: number;
  readonly h: number;
  readonly d: number;
  /** 本盘启用的宝石种类数（0..typeCount-1）。refill 需要它，故随盘携带而非由调用方透传。 */
  readonly typeCount: number;
  types: Int16Array;
  shell: Uint8Array;
  special: Uint8Array;
}

export interface BoardSpec {
  w: number;
  h: number;
  d: number;
  typeCount: number;
  shells?: readonly number[];
}

export function size(b: Board): number {
  return b.w * b.h * b.d;
}

export function create(spec: BoardSpec): Board {
  const n = spec.w * spec.h * spec.d;
  const types = new Int16Array(n);
  types.fill(EMPTY);
  return {
    w: spec.w,
    h: spec.h,
    d: spec.d,
    typeCount: spec.typeCount,
    types,
    shell: new Uint8Array(n),
    special: new Uint8Array(n),
  };
}

/** 测试夹具：grid 按 idx 顺序（x 最快、其次 y、其次 z），-1 表示空。 */
export function fromGrid(spec: BoardSpec, grid: readonly number[], shells: readonly number[] = []): Board {
  const b = create(spec);
  if (grid.length !== size(b)) throw new RangeError(`grid 长度 ${grid.length} != 体积 ${size(b)}`);
  for (let i = 0; i < grid.length; i++) b.types[i] = grid[i];
  for (const i of shells) b.shell[i] = SHELL;
  return b;
}

export function clone(b: Board): Board {
  return {
    w: b.w,
    h: b.h,
    d: b.d,
    typeCount: b.typeCount,
    types: b.types.slice(),
    shell: b.shell.slice(),
    special: b.special.slice(),
  };
}

export function inBounds(b: Board, x: number, y: number, z: number): boolean {
  return x >= 0 && x < b.w && y >= 0 && y < b.h && z >= 0 && z < b.d;
}

export function idx(b: Board, x: number, y: number, z: number): number {
  if (!inBounds(b, x, y, z)) throw new RangeError(`格子越界 (${x},${y},${z}) 不在 ${b.w}x${b.h}x${b.d} 内`);
  return x + b.w * (y + b.h * z);
}

export function unidx(b: Board, i: number): readonly [number, number, number] {
  const x = i % b.w;
  const y = Math.floor(i / b.w) % b.h;
  const z = Math.floor(i / (b.w * b.h));
  return [x, y, z];
}

export function get(b: Board, x: number, y: number, z: number): number {
  return b.types[idx(b, x, y, z)];
}

export function set(b: Board, x: number, y: number, z: number, t: number): void {
  b.types[idx(b, x, y, z)] = t;
}

export function hasShell(b: Board, i: number): boolean {
  return b.shell[i] === SHELL;
}

/** 破壳露出内部宝石。返回是否真的破掉了（无壳时返回 false）。 */
export function breakShell(b: Board, i: number): boolean {
  if (!hasShell(b, i)) return false;
  b.shell[i] = 0;
  return true;
}

export function axisLen(b: Board, axis: Axis): number {
  return axis === "x" ? b.w : axis === "y" ? b.h : b.d;
}

/** 沿 axis 走一整条线，另两轴固定。线长按该轴自身长度。 */
export function forEachLine(b: Board, axis: Axis, fn: (cells: number[]) => void): void {
  const others = LINE_AXIS.filter((a) => a !== axis);
  const [o1, o2] = [others[0], others[1]];
  const len = axisLen(b, axis);
  for (let a = 0; a < axisLen(b, o1); a++) {
    for (let c = 0; c < axisLen(b, o2); c++) {
      const cells: number[] = [];
      for (let k = 0; k < len; k++) {
        const p: Record<Axis, number> = { x: 0, y: 0, z: 0 };
        p[axis] = k;
        p[o1] = a;
        p[o2] = c;
        cells.push(idx(b, p.x, p.y, p.z));
      }
      fn(cells);
    }
  }
}

/** 每个 (x,z) 柱，cellsTopDown 从 y = h-1 递减到 y = 0。 */
export function forEachColumn(
  b: Board,
  fn: (x: number, z: number, cellsTopDown: number[]) => void,
): void {
  const cells: number[] = [];
  for (let z = 0; z < b.d; z++) {
    for (let x = 0; x < b.w; x++) {
      cells.length = 0;
      for (let y = b.h - 1; y >= 0; y--) cells.push(idx(b, x, y, z));
      fn(x, z, cells);
    }
  }
}

/** 六邻接，只返回界内索引；空/壳的过滤交给调用方。 */
export function neighbors6(b: Board, i: number): number[] {
  const [x, y, z] = unidx(b, i);
  const out: number[] = [];
  if (x + 1 < b.w) out.push(idx(b, x + 1, y, z));
  if (x - 1 >= 0) out.push(idx(b, x - 1, y, z));
  if (y + 1 < b.h) out.push(idx(b, x, y + 1, z));
  if (y - 1 >= 0) out.push(idx(b, x, y - 1, z));
  if (z + 1 < b.d) out.push(idx(b, x, y, z + 1));
  if (z - 1 >= 0) out.push(idx(b, x, y, z - 1));
  return out;
}

/** 格中心的世界坐标：体积中心在原点，spread 只放大间距。 */
export function posOf(b: Board, i: number, spread: number): readonly [number, number, number] {
  const [x, y, z] = unidx(b, i);
  return [
    (x - (b.w - 1) / 2) * CELL * spread,
    (y - (b.h - 1) / 2) * CELL * spread,
    (z - (b.d - 1) / 2) * CELL * spread,
  ];
}
