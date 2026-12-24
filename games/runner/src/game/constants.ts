// 三条跑道的中心坐标
export const LANE_XS = [-2.4, 0, 2.4];

export const PLAYER_HALF_W = 0.4;
export const PLAYER_HALF_D = 0.35;
export const PLAYER_HEIGHT = 1.7;
export const ROLL_HEIGHT = 0.85;
export const ROLL_TIME = 0.55;

export const GRAVITY = -30;
export const JUMP_SPEED = 10;

export const BASE_SPEED = 13;
export const MAX_SPEED = 27;
export const SPEED_ACCEL = 0.35;

// 关卡在镜头前方多远处生成 / 身后多远处回收
export const SPAWN_Z = -165;
export const DESPAWN_Z = 14;
export const START_SPAWN_Z = -40;
export const ROW_GAP = 17;

export const COIN_Y = 0.9;

export type ObstacleKind = "barrier" | "gate" | "train";

export interface ObstacleSpec {
  w: number;
  h: number;
  d: number;
  y0: number;
}

// barrier 需要跳过，gate 需要翻滚通过，train 只能变道躲开
export const OBSTACLE_SPECS: Record<ObstacleKind, ObstacleSpec> = {
  barrier: { w: 1.95, h: 0.9, d: 0.9, y0: 0 },
  gate: { w: 2.15, h: 1.45, d: 0.8, y0: 1.25 },
  train: { w: 2.05, h: 3.1, d: 9, y0: 0 },
};
