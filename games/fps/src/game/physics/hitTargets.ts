import type { Vector3 } from "three";

export interface WeaponHitTarget {
  isHeadshot(point: Vector3): boolean;
  applyDamage(damage: number, point: Vector3, headshot: boolean): void;
}

export const weaponHitTargets = new Map<number, WeaponHitTarget>();

export function registerWeaponHitTarget(handle: number, target: WeaponHitTarget): void {
  weaponHitTargets.set(handle, target);
}

export function unregisterWeaponHitTarget(handle: number): void {
  weaponHitTargets.delete(handle);
}
