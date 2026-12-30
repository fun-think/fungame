/** 局面评估（红方视角的棋子位置价值表，黑方纵向镜像）。 */
import {
  ADVISOR,
  BLACK,
  CANNON,
  CHARIOT,
  ELEPHANT,
  HORSE,
  KING,
  PIECE_VALUE,
  RED,
  SOLDIER,
  SQUARES,
  type PieceType,
  type Side,
} from "./types.ts";

function flipRows(rows: number[][]): Int16Array {
  const out = new Int16Array(SQUARES);
  for (let r = 0; r < 10; r++) {
    const y = 9 - r;
    for (let x = 0; x < 9; x++) out[y * 9 + x] = rows[r][x];
  }
  return out;
}

const PST_ROOK = flipRows([
  [14, 14, 12, 18, 16, 18, 12, 14, 14],
  [16, 20, 18, 24, 26, 24, 18, 20, 16],
  [12, 12, 12, 18, 18, 18, 12, 12, 12],
  [12, 18, 16, 22, 22, 22, 16, 18, 12],
  [12, 14, 12, 18, 18, 18, 12, 14, 12],
  [12, 16, 14, 20, 20, 20, 14, 16, 12],
  [6, 10, 8, 14, 14, 14, 8, 10, 6],
  [4, 8, 6, 14, 12, 14, 6, 8, 4],
  [8, 4, 8, 16, 8, 16, 8, 4, 8],
  [-2, 10, 6, 14, 12, 14, 6, 10, -2],
]);

const PST_HORSE = flipRows([
  [4, 8, 16, 12, 4, 12, 16, 8, 4],
  [4, 10, 28, 16, 8, 16, 28, 10, 4],
  [12, 14, 16, 20, 18, 20, 16, 14, 12],
  [8, 24, 18, 24, 20, 24, 18, 24, 8],
  [6, 16, 14, 18, 16, 18, 14, 16, 6],
  [4, 12, 16, 14, 12, 14, 16, 12, 4],
  [2, 6, 8, 6, 10, 6, 8, 6, 2],
  [4, 2, 8, 8, 4, 8, 8, 2, 4],
  [0, 2, 4, 4, -2, 4, 4, 2, 0],
  [0, -4, 0, 0, 0, 0, 0, -4, 0],
]);

const PST_CANNON = flipRows([
  [6, 4, 0, -10, -12, -10, 0, 4, 6],
  [2, 2, 0, -4, -14, -4, 0, 2, 2],
  [2, 2, 0, -10, -8, -10, 0, 2, 2],
  [0, 0, -2, 4, 10, 4, -2, 0, 0],
  [0, 0, 0, 2, 8, 2, 0, 0, 0],
  [-2, 0, 4, 2, 6, 2, 4, 0, -2],
  [0, 0, 0, 2, 4, 2, 0, 0, 0],
  [4, 0, 8, 6, 10, 6, 8, 0, 4],
  [0, 2, 4, 6, 6, 6, 4, 2, 0],
  [0, 0, 2, 6, 6, 6, 2, 0, 0],
]);

const PST_SOLDIER = flipRows([
  [30, 34, 40, 46, 50, 46, 40, 34, 30],
  [30, 34, 40, 46, 48, 46, 40, 34, 30],
  [28, 30, 36, 40, 42, 40, 36, 30, 28],
  [24, 26, 30, 34, 36, 34, 30, 26, 24],
  [20, 22, 26, 28, 30, 28, 26, 22, 20],
  [8, 0, 10, 0, 12, 0, 10, 0, 8],
  [4, 0, 6, 0, 8, 0, 6, 0, 4],
  [2, 0, 4, 0, 4, 0, 4, 0, 2],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
]);

const PST_ADVISOR = flipRows([
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 2, 0, 2, 0, 0, 0],
  [0, 0, 0, 0, 4, 0, 0, 0, 0],
]);

const PST_ELEPHANT = flipRows([
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 2, 0, 2, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 4, 0, 0, 0, 4, 0, 0],
  [0, 0, 0, 0, 2, 0, 0, 0, 0],
  [0, 0, 2, 0, 0, 0, 2, 0, 0],
]);

const PST_KING = flipRows([
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, -2, 0, -2, 0, 0, 0],
  [0, 0, 0, 0, 2, 0, 0, 0, 0],
  [0, 0, 0, 2, 4, 2, 0, 0, 0],
]);

const PST: Record<PieceType, Int16Array> = {
  [KING]: PST_KING,
  [ADVISOR]: PST_ADVISOR,
  [ELEPHANT]: PST_ELEPHANT,
  [HORSE]: PST_HORSE,
  [CHARIOT]: PST_ROOK,
  [CANNON]: PST_CANNON,
  [SOLDIER]: PST_SOLDIER,
};

/** 黑方棋子在索引 i 处时，对应的红方视角镜像索引（纵向翻转） */
const MIRROR: Int16Array = (() => {
  const m = new Int16Array(SQUARES);
  for (let i = 0; i < SQUARES; i++) {
    const x = i % 9;
    const y = (i / 9) | 0;
    m[i] = (9 - y) * 9 + x;
  }
  return m;
})();

/** 静态评估：返回相对 side 的分数（正数对 side 有利）。 */
export function evaluate(board: Int8Array, side: Side): number {
  let red = 0;
  let black = 0;
  let redKing = false;
  let blackKing = false;
  for (let i = 0; i < SQUARES; i++) {
    const p = board[i];
    if (p === 0) continue;
    const t = Math.abs(p) as PieceType;
    if (p > 0) {
      if (t === KING) redKing = true;
      red += PIECE_VALUE[t] + PST[t][i];
    } else {
      if (t === KING) blackKing = true;
      black += PIECE_VALUE[t] + PST[t][MIRROR[i]];
    }
  }
  const diff = red - black;
  let score = side === RED ? diff : -diff;
  if (side === RED && !redKing) score -= 100000;
  if (side === BLACK && !blackKing) score -= 100000;
  return score;
}
