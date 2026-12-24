export type PieceType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";

export type Cell = PieceType | null;

export type Matrix = number[][];

export const BOARD_W = 10;
export const BOARD_H = 20;

export const SHAPES: Record<PieceType, Matrix> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

export const COLORS: Record<PieceType, string> = {
  I: "#38e8ff",
  O: "#ffd166",
  T: "#bd7bff",
  S: "#5cffa6",
  Z: "#ff5f72",
  J: "#4d8dff",
  L: "#ff9f43",
};

export const PIECE_TYPES: PieceType[] = ["I", "O", "T", "S", "Z", "J", "L"];

/** 旋转矩阵：dir = 1 顺时针，dir = -1 逆时针 */
export function rotateShape(matrix: Matrix, dir: 1 | -1): Matrix {
  const size = matrix.length;
  const out: Matrix = Array.from({ length: size }, () => Array(size).fill(0));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (dir === 1) out[x][size - 1 - y] = matrix[y][x];
      else out[size - 1 - x][y] = matrix[y][x];
    }
  }
  return out;
}

/** 取出矩阵中所有实心格子的相对坐标 */
export function shapeCells(matrix: Matrix): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  matrix.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v) cells.push({ x, y });
    }),
  );
  return cells;
}

/** 出生位置：水平居中 */
export function spawnX(matrix: Matrix): number {
  return Math.floor((BOARD_W - matrix.length) / 2);
}
