/** 浪花滑道 · SPLASH RUSH 3D — 玩法调参常量（不依赖 React / three / DOM） */
import { slopeSinAt } from "./track";

export type ObstacleKind = "buoy" | "ring" | "barricade";
export type PickupKind = "starfish" | "duck";

export interface ObstacleSpec {
  /** 中文名（教学 / 结算 / 调试） */
  label: string;
  /** 半宽（碰撞盒，米） */
  halfW: number;
  /** 碰撞高度（玩家脚底高于此值即可越过，米） */
  height: number;
  /** 半深（碰撞盒，米） */
  halfD: number;
}

/** 障碍碰撞规格：浮标高而窄（建议转向躲避，极限起跳也能越过），圆环低矮（一跳即过），路障中等（跳或绕） */
export const OBSTACLE_SPECS: Record<ObstacleKind, ObstacleSpec> = {
  buoy: { label: "浮标", halfW: 0.54, height: 1.58, halfD: 0.56 },
  ring: { label: "圆环", halfW: 0.7, height: 0.5, halfD: 0.55 },
  barricade: { label: "路障", halfW: 0.76, height: 1.0, halfD: 0.5 },
};

export const LANES = 3;
export const LANE_XS = [-2.1, 0, 2.1] as const;

// 滑道尺寸（米，渲染与玩法共用）
export const FLUME_HALF = 3.25;
export const FLUME_WALL_TOP = 1.22;
export const FLUME_LIP_X = 4.5;

// 重力滑行：滑道一路向下，坡陡处加速、缓坡处减速。
export const INITIAL_SPEED = 13;
export const MIN_SPEED = 13;
export const MAX_SPEED = 34;
export const SLIDE_GRAVITY = 28;
export const SLIDE_DRAG = 0.36;

/** 某一里程处坡度对应的加速度（m/s²） */
export function slideAccel(speed: number, s: number): number {
  return SLIDE_GRAVITY * slopeSinAt(s) - SLIDE_DRAG * (speed - MIN_SPEED);
}

/** 某里程坡度上的终端滑行速度（用来估计行到达时的速度，排布行距） */
export function cruiseSpeedAt(s: number): number {
  return Math.max(MIN_SPEED, Math.min(MAX_SPEED, MIN_SPEED + (SLIDE_GRAVITY / SLIDE_DRAG) * slopeSinAt(s)));
}

export interface SpeedTier {
  /** 进入该速度档的瞬时速度阈值（m/s） */
  at: number;
  name: string;
  en: string;
}

export const SPEED_TIERS: SpeedTier[] = [
  { at: 0, name: "碧波顺流", en: "CALM CURRENT" },
  { at: 18, name: "激流勇进", en: "RAPIDS" },
  { at: 22.5, name: "狂涛骇浪", en: "WILD WAVES" },
  { at: 28, name: "怒海飞驰", en: "MAELSTROM" },
];

/** 降档滞回：速度回落到档位阈值以下 HYSTERESIS 才降档，避免在阈值附近来回闪烁 */
export const TIER_HYSTERESIS = 0.9;

/** 按当前速度与上一帧档位（带滞回）求当前速度档 */
export function tierForSpeed(speed: number, current = 0): number {
  let tier = Math.max(0, Math.min(SPEED_TIERS.length - 1, current));
  while (tier < SPEED_TIERS.length - 1 && speed >= SPEED_TIERS[tier + 1].at) tier += 1;
  while (tier > 0 && speed < SPEED_TIERS[tier].at - TIER_HYSTERESIS) tier -= 1;
  return tier;
}

/** 当前速度在「当前档 → 下一档」之间的进度 0..1（最高档为 1） */
export function tierProgress(speed: number, tier: number): number {
  const next = SPEED_TIERS[tier + 1];
  if (!next) return 1;
  const cur = SPEED_TIERS[tier];
  return Math.max(0, Math.min(1, (speed - cur.at) / (next.at - cur.at)));
}

// 跳跃：顶点 ≈ 1.92 m，滞空 0.8 s
export const JUMP_V = 9.6;
export const GRAVITY = 24;
export const JUMP_BUFFER = 0.14;

// 碰撞
export const PLAYER_HALF_W = 0.42;
export const PLAYER_HALF_D = 0.42;
export const COLLIDE_CLEARANCE = 0.08;

// 生命 / 无敌
export const MAX_HEARTS = 3;
export const INVULN_TIME = 1.5;

// 收集与连击
export const COMBO_WINDOW = 2.8;
export const STAR_POINTS = 10;
export const DUCK_POINTS = 100;
export const MULT_STEPS: Array<{ at: number; mult: number }> = [
  { at: 0, mult: 1 },
  { at: 3, mult: 1.5 },
  { at: 6, mult: 2 },
  { at: 10, mult: 2.5 },
  { at: 15, mult: 3 },
];

export function comboMult(combo: number): number {
  let mult = 1;
  for (const step of MULT_STEPS) {
    if (combo >= step.at) mult = step.mult;
  }
  return mult;
}

// 世界 / 生成
export const SPAWN_Z = 150;
export const DESPAWN_Z = 12;
export const START_DISTANCE = 46;

// 撞击演出：硬直 70ms → 慢动作滑停 0.65s
export const HITSTOP_TIME = 0.07;
export const HITSTOP_SCALE = 0.04;
export const DEATH_SLOWMO = 0.65;
export const DEATH_SLOWMO_SCALE = 0.35;
/** 结算面板延迟出现，让撞击与慢动作演出看得清 */
export const OVER_PANEL_DELAY = 0.85;

// 里程碑提示
export const COMBO_MILESTONES = [3, 6, 10, 15, 25, 40, 60];
