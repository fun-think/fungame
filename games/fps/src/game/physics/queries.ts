import type { RapierContext } from "@react-three/rapier";
import { Vector3 } from "three";
import { playerRuntime } from "../playerRuntime";
import { weaponHitTargets } from "./hitTargets";

export interface RayHit {
  colliderHandle: number;
  point: Vector3;
  normal: Vector3;
  distance: number;
}

export interface PhysicsQueryContext {
  world: RapierContext["world"];
  rapier: RapierContext["rapier"];
}

function toVector3(value: { x: number; y: number; z: number }): Vector3 {
  return new Vector3(value.x, value.y, value.z);
}

export function castWeaponRay(
  ctx: PhysicsQueryContext,
  origin: Vector3,
  direction: Vector3,
  maxDistance: number,
): RayHit | null {
  const ray = new ctx.rapier.Ray(origin, direction);
  const hit = ctx.world.castRayAndGetNormal(
    ray,
    maxDistance,
    true,
    ctx.rapier.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    undefined,
    undefined,
    (collider) =>
      collider.handle !== playerRuntime.colliderHandle &&
      // 已禁用碰撞体的敌人（死亡倒地 / 爆炸消失过程中）不再吸收子弹，避免在尸体位置生成悬空弹孔
      collider.isEnabled(),
  );
  if (!hit) return null;
  const point = origin.clone().addScaledVector(direction, hit.timeOfImpact);
  return {
    colliderHandle: hit.collider.handle,
    point,
    normal: toVector3(hit.normal),
    distance: hit.timeOfImpact,
  };
}

export function hasLineOfSight(
  ctx: PhysicsQueryContext,
  from: Vector3,
  to: Vector3,
  extraExcludedHandle?: number,
): boolean {
  const delta = to.clone().sub(from);
  const distance = delta.length();
  if (distance <= 0.001) return true;
  delta.normalize();
  const ray = new ctx.rapier.Ray(from, delta);
  const hit = ctx.world.castRay(
    ray,
    distance - 0.02,
    true,
    ctx.rapier.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    undefined,
    undefined,
    (collider) =>
      collider.isEnabled() &&
      collider.handle !== playerRuntime.colliderHandle &&
      collider.handle !== extraExcludedHandle &&
      !weaponHitTargets.has(collider.handle),
  );
  return hit === null;
}
