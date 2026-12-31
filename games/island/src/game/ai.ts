/** 潜行 / 感知辅助（纯函数）：视野范围、警觉增速、背后击倒判定。 */
import { clamp } from "./math";

export interface PerceptionInput {
  enemyX: number;
  enemyZ: number;
  enemyYaw: number;
  playerX: number;
  playerZ: number;
  dist: number;
  /** 玩家蹲伏插值 0..1 */
  crouchT: number;
  playerInGrass: boolean;
  playerSprinting: boolean;
  /** 基础视野距离 */
  sight: number;
  /** 视野角（度）；>= 360 表示全向 */
  fovDeg: number;
  losBlocked: boolean;
  sightMul: number;
  alerted: boolean;
}

/** 计算该敌人当前对玩家的有效视距（蹲伏 / 高草 / 冲刺 / 警戒修正） */
export function effectiveSightRange(p: PerceptionInput): number {
  let range = p.sight * p.sightMul * (p.alerted ? 1.15 : 1);
  if (p.crouchT > 0.55) range *= 0.62;
  if (p.crouchT > 0.55 && p.playerInGrass) range = Math.min(range, 6);
  if (p.playerSprinting) range *= 1.15;
  return range;
}

/** 敌人能否看见玩家（距离 + 视锥 + 遮挡） */
export function canSeePlayer(p: PerceptionInput): boolean {
  if (p.losBlocked) return false;
  const range = effectiveSightRange(p);
  if (p.dist > range) return false;
  if (p.fovDeg >= 359) return true;
  const dx = p.playerX - p.enemyX;
  const dz = p.playerZ - p.enemyZ;
  const len = Math.hypot(dx, dz) || 1;
  const fx = -Math.sin(p.enemyYaw);
  const fz = -Math.cos(p.enemyYaw);
  const dot = (dx * fx + dz * fz) / len;
  return dot >= Math.cos((p.fovDeg * Math.PI) / 180 / 2);
}

/** 每帧警觉增量（看见玩家时）；看不见时调用方以 0.35/s 回落 */
export function awarenessRate(dist: number, range: number, crouchT: number, awarenessMul: number): number {
  const closeness = clamp(1 - dist / Math.max(1, range), 0, 1);
  const crouchMul = crouchT > 0.55 ? 0.72 : 1;
  return (0.55 + 1.35 * closeness) * crouchMul * awarenessMul;
}

/** 玩家是否位于敌人背后（用于潜行击倒） */
export function isBehindEnemy(enemyYaw: number, enemyX: number, enemyZ: number, playerX: number, playerZ: number): boolean {
  const dx = playerX - enemyX;
  const dz = playerZ - enemyZ;
  const len = Math.hypot(dx, dz) || 1;
  const fx = -Math.sin(enemyYaw);
  const fz = -Math.cos(enemyYaw);
  const dot = (dx * fx + dz * fz) / len;
  return dot <= -0.28;
}

/** 敌人朝向水平坐标的 yaw（与引擎约定一致） */
export function yawTo(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}
