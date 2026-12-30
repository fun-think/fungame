/** 场景尺寸辅助常量（逻辑坐标；1 格 = 1.0 世界单位）。 */
import { CELL } from "../game/constants";

export const PLINTH_TOP_Y = 0.111;
export const TILE_BASE_Y = 0.114;
export const PATH_Y = 1.06;
export const HINT_Y = 0.98;
export const RING_Y = 0.118;

/** 棋盘平台（含外圈走道）占地。 */
export function boardExtents(cols: number, rows: number) {
  const padW = (cols + 2) * CELL;
  const padD = (rows + 2) * CELL;
  const fieldW = cols * CELL;
  const fieldD = rows * CELL;
  return { padW, padD, fieldW, fieldD, baseW: padW + 0.78, baseD: padD + 0.78 };
}

/** 低画质档：触屏设备或 ?low=1（关闭棋盘棋子投影、缩小阴影贴图、默认关闭 Bloom）。 */
export const LOW_QUALITY =
  typeof window !== "undefined" &&
  ((window.matchMedia?.("(pointer: coarse)").matches ?? false) || new URLSearchParams(window.location.search).get("low") === "1");
