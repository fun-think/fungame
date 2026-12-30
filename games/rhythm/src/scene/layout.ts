/** 场景布局常量（米）—— 轨道、乐队、镜头与相机基准。 */
import { LANE_W } from "../game/constants";

export const LANE_X = [-1.5 * LANE_W, -0.5 * LANE_W, 0.5 * LANE_W, 1.5 * LANE_W] as const;
export const HIGHWAY_HALF = 2 * LANE_W; // 2.16
/** 乐队四名成员站在轨道尽头的四个台阶上，x 与轨道一一对应（略微外扩） */
export const BAND_X = [-2.36, -0.8, 0.8, 2.36] as const;
export const BAND_Z = -4.72;
export const RISER_R = 0.84;
export const RISER_H = 0.5;

export const CAM = {
  x: 0,
  y: 5.55,
  z: 10.6,
  lookX: 0,
  lookY: 1.05,
  lookZ: -1.35,
  fov: 43,
};

/** 音符悬浮在轨道板上方的高度 */
export const NOTE_Y = 0.34;
