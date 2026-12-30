/** 连连看规则核心：棋盘数据、≤ 2 次转弯的连线寻路（允许绕棋盘外圈一格）、可解棋盘生成、洗牌。纯函数、无渲染依赖，可在 Node / vitest 中直接测试。 */
import { EMPTY } from "./board";

export { EMPTY };

export interface CellPos {
  r: number;
  c: number;
}

/** 路径点使用含外圈的填充坐标：r ∈ [0, rows+1]，c ∈ [0, cols+1]（外圈始终可通行）。 */
export interface GridPoint {
  r: number;
  c: number;
}

export type Board = number[][];

export interface ValidPair {
  a: CellPos;
  b: CellPos;
  kind: number;
  path: GridPoint[];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleArray<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** 填充坐标下的格子是否可通行：外圈永远为空；内圈格子为空(-1)时可通过。 */
export function isFree(board: Board, rows: number, cols: number, pr: number, pc: number): boolean {
  if (pr === 0 || pc === 0 || pr === rows + 1 || pc === cols + 1) return true;
  return board[pr - 1][pc - 1] === EMPTY;
}

/** 同行 / 同列且两端之间（不含端点）全部为空。端点本身可以是待消除的棋子。 */
export function lineClear(board: Board, rows: number, cols: number, a: GridPoint, b: GridPoint): boolean {
  if (a.r !== b.r && a.c !== b.c) return false;
  const dr = Math.sign(b.r - a.r);
  const dc = Math.sign(b.c - a.c);
  let r = a.r + dr;
  let c = a.c + dc;
  while (r !== b.r || c !== b.c) {
    if (!isFree(board, rows, cols, r, c)) return false;
    r += dr;
    c += dc;
  }
  return true;
}

/** 去掉重复点和共线的中间点（剩下的每个中间点都是真正的转弯点）。 */
export function simplifyPath(points: GridPoint[]): GridPoint[] {
  const pts: GridPoint[] = [];
  for (const p of points) {
    const last = pts[pts.length - 1];
    if (last && last.r === p.r && last.c === p.c) continue;
    pts.push({ r: p.r, c: p.c });
  }
  let changed = true;
  while (changed && pts.length > 2) {
    changed = false;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      if ((a.r === b.r && b.r === c.r) || (a.c === b.c && b.c === c.c)) {
        pts.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return pts;
}

export function turnsOf(path: GridPoint[]): number {
  return Math.max(0, path.length - 2);
}

export function pathCost(path: GridPoint[]): number {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.abs(path[i].r - path[i - 1].r) + Math.abs(path[i].c - path[i - 1].c);
  return turnsOf(path) * 1000 + len;
}

/** 找一条 from → to 的合法连线（完整路径，含端点的填充坐标；最多 4 个点 = 2 次转弯）。 */
export function findPath(board: Board, rows: number, cols: number, from: CellPos, to: CellPos): GridPoint[] | null {
  if (from.r === to.r && from.c === to.c) return null;
  const A: GridPoint = { r: from.r + 1, c: from.c + 1 };
  const B: GridPoint = { r: to.r + 1, c: to.c + 1 };

  // 0 次转弯
  if ((A.r === B.r || A.c === B.c) && lineClear(board, rows, cols, A, B)) return [A, B];

  // 1 次转弯
  const c1: GridPoint = { r: A.r, c: B.c };
  const c2: GridPoint = { r: B.r, c: A.c };
  for (const C of [c1, c2]) {
    if (
      isFree(board, rows, cols, C.r, C.c) &&
      lineClear(board, rows, cols, A, C) &&
      lineClear(board, rows, cols, C, B)
    ) {
      return simplifyPath([A, C, B]);
    }
  }

  // 2 次转弯：枚举从 A 直线可达的每个空格 X
  for (let r = 0; r <= rows + 1; r++) {
    for (let c = 0; c <= cols + 1; c++) {
      if (!isFree(board, rows, cols, r, c)) continue;
      const X: GridPoint = { r, c };
      if ((A.r !== X.r && A.c !== X.c) || !lineClear(board, rows, cols, A, X)) continue;
      // X 与 B 同行 / 同列
      if ((X.r === B.r || X.c === B.c) && lineClear(board, rows, cols, X, B)) {
        return simplifyPath([A, X, B]);
      }
      const k1: GridPoint = { r: X.r, c: B.c };
      const k2: GridPoint = { r: B.r, c: X.c };
      for (const C of [k1, k2]) {
        if (
          isFree(board, rows, cols, C.r, C.c) &&
          lineClear(board, rows, cols, X, C) &&
          lineClear(board, rows, cols, C, B)
        ) {
          return simplifyPath([A, X, C, B]);
        }
      }
    }
  }
  return null;
}

export function occupiedCount(board: Board): number {
  let n = 0;
  for (const row of board) for (const v of row) if (v !== EMPTY) n++;
  return n;
}

/** 是否存在可消除的一对；返回代价最小（转弯少、路径短）的一对，供提示与死局检测使用。 */
export function findValidPair(board: Board, rows: number, cols: number): ValidPair | null {
  const byKind = new Map<number, CellPos[]>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const kind = board[r][c];
      if (kind === EMPTY) continue;
      let list = byKind.get(kind);
      if (!list) {
        list = [];
        byKind.set(kind, list);
      }
      list.push({ r, c });
    }
  }
  let best: ValidPair | null = null;
  let bestCost = Infinity;
  for (const [kind, cells] of byKind) {
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        const path = findPath(board, rows, cols, cells[i], cells[j]);
        if (!path) continue;
        const cost = pathCost(path);
        if (cost < bestCost) {
          bestCost = cost;
          best = { a: cells[i], b: cells[j], kind, path };
          if (cost <= 1001) return best; // 不可能更好了（0 转弯相邻 / 1 格）
        }
      }
    }
  }
  return best;
}

export function hasAnyMove(board: Board, rows: number, cols: number): boolean {
  return findValidPair(board, rows, cols) !== null;
}

/** 随机贪心求解器：反复随机挑一个棋子，再随机找它能连通的同类伙伴消掉。 */
export function canSolve(src: Board, rows: number, cols: number, rng: () => number, trials = 4): boolean {
  const total = occupiedCount(src);
  for (let t = 0; t < trials; t++) {
    const b = src.map((row) => row.slice());
    let remaining = total;
    while (remaining > 0) {
      const cells: CellPos[] = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (b[r][c] !== EMPTY) cells.push({ r, c });
      shuffleArray(cells, rng);
      let moved = false;
      for (const cell of cells) {
        const kind = b[cell.r][cell.c];
        if (kind === EMPTY) continue;
        const partners: CellPos[] = [];
        for (const o of cells) {
          if (o.r === cell.r && o.c === cell.c) continue;
          if (b[o.r][o.c] !== kind) continue;
          if (findPath(b, rows, cols, cell, o)) partners.push(o);
        }
        if (!partners.length) continue;
        const o = partners[Math.floor(rng() * partners.length)];
        b[cell.r][cell.c] = EMPTY;
        b[o.r][o.c] = EMPTY;
        remaining -= 2;
        moved = true;
        break;
      }
      if (!moved) break;
    }
    if (remaining === 0) return true;
  }
  return false;
}

/** 生成一副新的棋盘：rows×cols 必须为偶数；kindCount 种珍宝均衡成对出现 */
export function makeBoard(rows: number, cols: number, kindCount: number, rng: () => number): Board {
  const cells = rows * cols;
  if (cells % 2 !== 0) throw new Error("makeBoard: rows*cols must be even");
  if (kindCount < 1 || kindCount > cells / 2) throw new Error("makeBoard: bad kindCount");
  const pairs = cells / 2;
  const acceptDirect = 90;
  for (let attempt = 0; attempt < 140; attempt++) {
    const pairKinds: number[] = [];
    for (let p = 0; p < pairs; p++) pairKinds.push(p % kindCount);
    shuffleArray(pairKinds, rng);
    const flat: number[] = [];
    for (const k of pairKinds) flat.push(k, k);
    shuffleArray(flat, rng);
    const board: Board = [];
    for (let r = 0; r < rows; r++) board.push(flat.slice(r * cols, (r + 1) * cols));
    // 前 90 次要求完整可解；极端种子兜底只要求当前有解（后续死局会自动洗牌）
    if (attempt >= acceptDirect) return board;
    if (canSolve(board, rows, cols, rng, attempt < 45 ? 5 : 9)) return board;
  }
  throw new Error("makeBoard: failed to generate a solvable board");
}

/** 把当前剩余棋子重新洗到现有的占位格上（不改变哪些格有棋子）。返回新棋盘。 */
export function shuffleBoard(src: Board, rows: number, cols: number, rng: () => number): Board {
  const kinds: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (src[r][c] !== EMPTY) kinds.push(src[r][c]);
  shuffleArray(kinds, rng);
  const out = src.map((row) => row.slice());
  let k = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (out[r][c] !== EMPTY) out[r][c] = kinds[k++];
  return out;
}

/** 反复洗牌直到有解；优先要求整盘可解。 */
export function shuffleUntilPlayable(src: Board, rows: number, cols: number, rng: () => number): Board {
  let best: Board | null = null;
  let bestMoves = -1;
  for (let i = 0; i < 80; i++) {
    const b = shuffleBoard(src, rows, cols, rng);
    if (!hasAnyMove(b, rows, cols)) continue;
    if (best === null) best = b;
    if (i < 24 && canSolve(b, rows, cols, rng, 3)) return b;
    // 记录可消对更多的一副作为兜底
    const moves = countImmediateMoves(b, rows, cols);
    if (moves > bestMoves) {
      bestMoves = moves;
      best = b;
    }
  }
  return best ?? shuffleBoard(src, rows, cols, rng);
}

function countImmediateMoves(board: Board, rows: number, cols: number): number {
  let n = 0;
  const byKind = new Map<number, CellPos[]>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = board[r][c];
      if (k === EMPTY) continue;
      const list = byKind.get(k) ?? [];
      list.push({ r, c });
      byKind.set(k, list);
    }
  }
  for (const cells of byKind.values()) {
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        if (findPath(board, rows, cols, cells[i], cells[j])) n++;
      }
    }
  }
  return n;
}
