// 球的刚体注册表：Balls 挂载时登记，物理驱动、瞄准线、AI 都从这里读实时球位。
// 只引入类型，运行时不加载 rapier。

import type { RapierRigidBody } from "@react-three/rapier";
import type { BallPose } from "../game/geometry.ts";
import { BALL_GROUPS, POCKETED_BALL_GROUPS } from "./collisionGroups.ts";

const bodies = new Map<number, RapierRigidBody>();
/** 已经落进袋井的球：仍参与物理，但不再算台面上的活球 */
const inPocket = new Set<number>();

export function registerBall(id: number, body: RapierRigidBody | null): void {
  if (body) {
    bodies.set(id, body);
    // 重摆球局会换新刚体，此时球回到台面，落袋标记一并清掉
    inPocket.delete(id);
  } else {
    bodies.delete(id);
    inPocket.delete(id);
  }
}

export function getBall(id: number): RapierRigidBody | undefined {
  return bodies.get(id);
}

export function isInPocket(id: number): boolean {
  return inPocket.has(id);
}

/** 落袋：保留刚体与显示，只把碰撞层切成「球 + 袋井」 */
export function markInPocket(id: number): void {
  if (inPocket.has(id)) return;
  inPocket.add(id);
  const body = bodies.get(id);
  if (!body) return;
  body.collider(0)?.setCollisionGroups(POCKETED_BALL_GROUPS);
  body.wakeUp();
}

/** 把球放回台面（母球重摆、自由球摆放）：恢复碰撞层与活球状态 */
export function releaseBall(id: number): void {
  inPocket.delete(id);
  const body = bodies.get(id);
  if (!body) return;
  body.collider(0)?.setCollisionGroups(BALL_GROUPS);
  body.wakeUp();
}

/** 当前台面上所有球的平面位置；落袋球不算活球，瞄准与 AI 都不会再看到它 */
export function ballPoses(): BallPose[] {
  const out: BallPose[] = [];
  bodies.forEach((body, id) => {
    const t = body.translation();
    out.push({
      id,
      x: t.x,
      z: t.z,
      alive: body.isEnabled() && !inPocket.has(id),
    });
  });
  return out.sort((a, b) => a.id - b.id);
}

export function cuePose(): BallPose | null {
  const body = bodies.get(0);
  if (!body) return null;
  const t = body.translation();
  return {
    id: 0,
    x: t.x,
    z: t.z,
    alive: body.isEnabled() && !inPocket.has(0),
  };
}
