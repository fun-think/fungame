import type { Side, Vec2 } from "./types";

/** 按住多久可以蓄满。 */
export const CHARGE_DURATION = 1.5;
/** 最轻一按也能跳出的距离，保证不会落回当前平台。 */
export const MIN_JUMP_DISTANCE = 2.3;
export const MAX_JUMP_DISTANCE = 8.2;
/** 落点距平台中心这么近就算“完美”。 */
export const PERFECT_RADIUS = 0.22;
/** 判定时从平台边缘往里收一点，避免视觉上悬空还算成功。 */
export const LANDING_INSET = 0.93;
/** 同时保留在场景里的平台数量上限。 */
export const MAX_PLATFORMS = 16;

/**
 * 镜头在 (+x, +y, +z) 的等距位置：世界 -x 与 -z 正好投影成
 * 屏幕左上方 / 右上方两条 45° 斜线，和微信跳一跳一致。
 */
export const SIDE_DIRECTIONS: Record<Side, Vec2> = {
  right: { x: 0, z: -1 },
  left: { x: -1, z: 0 },
};

export const PALETTES = [
  { color: "#8FC7B5", topColor: "#F7F0DF", accent: "#E7B05C" },
  { color: "#EE9D8C", topColor: "#FFF1E4", accent: "#C45F4C" },
  { color: "#E7C476", topColor: "#FFF7E2", accent: "#B98532" },
  { color: "#A9B4DE", topColor: "#F2F0FC", accent: "#7B87C7" },
  { color: "#8FBAD7", topColor: "#EBF5FA", accent: "#5F8FAB" },
  { color: "#C6B1D8", topColor: "#F8F0FA", accent: "#9473B3" },
] as const;
