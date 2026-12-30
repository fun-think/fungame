/** 棋盘 / 棋子的世界坐标布局（单位：格 = 1.0，棋盘中心为原点，+Z 朝向相机，+X 向右）。 */
import { BLACK, FILES, RANKS, fileOf, rankOf, type Mode, type Side } from "../game/types.ts";

export const CELL = 1.0;
/** 棋盘面（棋子落脚点）的世界高度 */
export const BOARD_Y = 0.622;
/** 棋盘面（含木纹 + 刻线贴图）半宽 / 半深 */
export const FACE_HW = 5.2;
export const FACE_HD = 5.7;
/** 外框半宽 / 半深 */
export const FRAME_HW = 5.86;
export const FRAME_HD = 6.36;
/** 棋子落脚高度偏移（视觉缩放用，略高于棋盘面避免 z-fighting） */
export const PIECE_Y = BOARD_Y + 0.002;

/** 黑方玩家视角时把棋盘旋转 180° 呈现（不旋转棋盘贴图，文字始终正向） */
export function isFlippedView(mode: Mode, playerSide: Side): boolean {
  return mode === "ai" && playerSide === BLACK;
}

/** 棋盘格（sq 索引）→ 棋盘局部 (x, z) 坐标。 */
export function squareToBoard(sqIndex: number, flipped: boolean): [number, number] {
  const x = fileOf(sqIndex);
  const y = rankOf(sqIndex);
  const vx = flipped ? FILES - 1 - x : x;
  const vy = flipped ? RANKS - 1 - y : y;
  return [(vx - 4) * CELL, (4.5 - vy) * CELL];
}

/** 棋盘局部 (x, z) → 最近的交叉点 sq 索引（flipped 时反变换） */
export function boardToSquare(x: number, z: number, flipped: boolean): number {
  let vx = Math.round(x / CELL + 4);
  let vy = Math.round(4.5 - z / CELL);
  vx = Math.max(0, Math.min(FILES - 1, vx));
  vy = Math.max(0, Math.min(RANKS - 1, vy));
  const gx = flipped ? FILES - 1 - vx : vx;
  const gy = flipped ? RANKS - 1 - vy : vy;
  return gy * FILES + gx;
}
