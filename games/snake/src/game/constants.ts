/** 棋盘单边格数(奇数,保证存在中心格) */
export const GRID = 17;
/** 棋盘半径(格),用于把格子坐标换算成以原点为中心的世界坐标 */
export const HALF = (GRID - 1) / 2;

/** 蛇的初始长度 */
export const START_LENGTH = 5;
/** 初始每步时长(毫秒) */
export const BASE_INTERVAL = 220;
/** 最快每步时长(毫秒) */
export const MIN_INTERVAL = 90;
/** 每吃一个食物缩短的时长(毫秒) */
export const SPEEDUP = 5;

/** 蛇身单元格的边长(世界单位,单元格本身为 1x1) */
export const BODY_SIZE = 0.9;
/** 蛇身高度 */
export const BODY_HEIGHT = 0.5;
/** 蛇身中心离地高度 */
export const BODY_Y = BODY_HEIGHT / 2;

/** 二维格子坐标 / 方向 */
export type Cell = { x: number; z: number };

/** 格子坐标 -> 世界坐标 */
export function toWorld(v: number): number {
  return v - HALF;
}
