// 桌面 2D 瞄准几何（XZ 平面）。瞄准辅助线与 AI 共用，纯函数、无 three / rapier 依赖。

import { BALL_R, POCKETS, POCKET_R, TABLE, type Vec2 } from "./config.ts";

export interface BallPose {
  id: number;
  x: number;
  z: number;
  alive: boolean;
}

export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, z: a.z * s });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
export const len = (a: Vec2): number => Math.hypot(a.x, a.z);

export function norm(a: Vec2): Vec2 {
  const l = len(a);
  return l < 1e-9 ? { x: 0, z: 0 } : { x: a.x / l, z: a.z / l };
}

/** 两球心贴靠时母球中心所在的位置（ghost ball） */
export function ghostPosition(
  target: Vec2,
  pocket: Vec2,
  r: number = BALL_R,
): Vec2 {
  const toPocket = norm(sub(pocket, target));
  return sub(target, scale(toPocket, r * 2));
}

/**
 * 射线与「目标球心为圆心、半径 contactR 的圆」求首个交点。
 * 母球球心沿 dir 前进，与目标球心距离小于 2r 即发生接触。
 */
export function rayCircle(
  origin: Vec2,
  dir: Vec2,
  center: Vec2,
  contactR: number,
): number | null {
  const oc = sub(origin, center);
  const b = dot(oc, dir);
  const c = dot(oc, oc) - contactR * contactR;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 1e-5 ? t : null;
}

/** 母球沿 dir 前进，最先碰到的目标球（返回球与行进距离） */
export function firstBallOnRay(
  origin: Vec2,
  dir: Vec2,
  balls: BallPose[],
  ignoreId: number,
  r: number = BALL_R,
): { id: number; t: number } | null {
  let best: { id: number; t: number } | null = null;
  for (const b of balls) {
    if (!b.alive || b.id === ignoreId) continue;
    const t = rayCircle(origin, dir, { x: b.x, z: b.z }, r * 2);
    if (t !== null && (best === null || t < best.t)) best = { id: b.id, t };
  }
  return best;
}

/** 射线打到库边内侧（球心可达边界）的距离 */
export function rayCushion(
  origin: Vec2,
  dir: Vec2,
  r: number = BALL_R,
): number {
  const hx = TABLE.halfLength - r;
  const hz = TABLE.halfWidth - r;
  let best = Infinity;
  if (dir.x > 1e-9) best = Math.min(best, (hx - origin.x) / dir.x);
  if (dir.x < -1e-9) best = Math.min(best, (-hx - origin.x) / dir.x);
  if (dir.z > 1e-9) best = Math.min(best, (hz - origin.z) / dir.z);
  if (dir.z < -1e-9) best = Math.min(best, (-hz - origin.z) / dir.z);
  return best > 0 ? best : Infinity;
}

/** 线段到一点的最近距离（用于遮挡检测） */
export function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return len(sub(p, a));
  let t = dot(sub(p, a), ab) / l2;
  t = Math.max(0, Math.min(1, t));
  return len(sub(p, add(a, scale(ab, t))));
}

/**
 * 线段是否被其它球挡住。
 * 接触判定用 contactR（默认 2r 再加一点余量），返回最近的阻挡球。
 */
export function segmentBlocked(
  from: Vec2,
  to: Vec2,
  balls: BallPose[],
  ignoreIds: number[],
  contactR: number = BALL_R * 2,
): number | null {
  let blocker: number | null = null;
  for (const b of balls) {
    if (!b.alive || ignoreIds.includes(b.id)) continue;
    if (pointSegmentDistance({ x: b.x, z: b.z }, from, to) < contactR) {
      blocker = b.id;
      break;
    }
  }
  return blocker;
}

export interface Prediction {
  kind: "ball" | "cushion" | "none";
  /** 母球接触点（球心位置） */
  contact: Vec2;
  /** ghost ball 轮廓位置，等价于 contact */
  ghost: Vec2;
  /** 目标球出射方向 */
  targetDir: Vec2 | null;
  /** 母球分离方向 */
  cueDir: Vec2 | null;
  hitBallId: number | null;
}

/** 预测一杆的落点：母球沿 dir 前进，先撞球则给出目标球与分离角，否则给出库边反射 */
export function predictShot(
  cue: Vec2,
  dir: Vec2,
  balls: BallPose[],
  r: number = BALL_R,
): Prediction {
  const hit = firstBallOnRay(cue, dir, balls, 0, r);
  const wall = rayCushion(cue, dir, r);
  const empty: Prediction = {
    kind: "none",
    contact: add(cue, scale(dir, Math.min(wall, 4))),
    ghost: cue,
    targetDir: null,
    cueDir: null,
    hitBallId: null,
  };
  if (!hit || hit.t > wall) {
    const contact = add(cue, scale(dir, wall));
    const horizontal = Math.abs(dir.x) > Math.abs(dir.z);
    const refl: Vec2 = horizontal ? { x: -dir.x, z: dir.z } : { x: dir.x, z: -dir.z };
    return {
      kind: hit ? "ball" : "cushion",
      contact,
      ghost: contact,
      targetDir: null,
      cueDir: norm(refl),
      hitBallId: null,
    };
  }
  const ball = balls.find((b) => b.id === hit.id);
  if (!ball) return empty;
  const ghost = add(cue, scale(dir, hit.t));
  const n = norm(sub({ x: ball.x, z: ball.z }, ghost));
  const tangent = norm(sub(dir, scale(n, dot(dir, n))));
  return {
    kind: "ball",
    contact: ghost,
    ghost,
    targetDir: n,
    cueDir: len(tangent) > 1e-6 ? tangent : null,
    hitBallId: ball.id,
  };
}

/** 目标球到袋口的路径是否畅通 */
export function pathToPocketClear(
  target: Vec2,
  pocket: Vec2,
  balls: BallPose[],
  ignoreIds: number[],
): boolean {
  return segmentBlocked(target, pocket, balls, ignoreIds, BALL_R * 2) === null;
}

/**
 * 母球自由摆放是否合法：落在指定 X 范围内、不越界、不与其他球重叠、不压在袋口上。
 * 玩家拖拽摆放与 AI 摆放共用。
 */
export function cuePlacementValid(
  p: Vec2,
  balls: BallPose[],
  xRange: readonly [number, number],
): boolean {
  const hx = TABLE.halfLength - BALL_R;
  const hz = TABLE.halfWidth - BALL_R;
  if (p.x < xRange[0] || p.x > xRange[1]) return false;
  if (Math.abs(p.x) > hx || Math.abs(p.z) > hz) return false;
  for (const b of balls) {
    if (!b.alive || b.id === 0) continue;
    if (Math.hypot(p.x - b.x, p.z - b.z) < BALL_R * 2 + 0.0005) return false;
  }
  for (const pocket of POCKETS) {
    if (Math.hypot(p.x - pocket.x, p.z - pocket.z) < POCKET_R + BALL_R) return false;
  }
  return true;
}
