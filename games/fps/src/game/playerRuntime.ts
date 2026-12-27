import { Vector3 } from "three";
import { ARENA } from "./config/gameplay";
import { DEFAULT_WEAPON } from "./config/weapons";
import type { WeaponId } from "./types";

// The camera reads yaw/pitch from this runtime every frame, so development
// tooling can rotate the view without touching React state.

export interface PlayerRuntime {
  position: Vector3;
  eyePosition: Vector3;
  forward: Vector3;
  yaw: number;
  pitch: number;
  grounded: boolean;
  sprinting: boolean;
  moving: boolean;
  adsHeld: boolean;
  weaponId: WeaponId;
  recoilPitch: number;
  recoilYaw: number;
  /** 开火时的镜头横滚（度），与俯仰 / 偏航后坐一起指数回正 */
  recoilRoll: number;
  /** 开火瞬间的 FOV 冲击（度），快速回落到 0 */
  fovKick: number;
  shake: number;
  colliderHandle: number;
  bobPhase: number;
}

export const playerRuntime: PlayerRuntime = {
  position: new Vector3(...ARENA.playerSpawn),
  eyePosition: new Vector3(),
  forward: new Vector3(0, 0, -1),
  yaw: ARENA.playerYaw,
  pitch: 0,
  grounded: true,
  sprinting: false,
  moving: false,
  adsHeld: false,
  weaponId: DEFAULT_WEAPON,
  recoilPitch: 0,
  recoilYaw: 0,
  recoilRoll: 0,
  fovKick: 0,
  shake: 0,
  colliderHandle: -1,
  bobPhase: 0,
};

export function resetPlayerRuntime(): void {
  playerRuntime.position.set(...ARENA.playerSpawn);
  playerRuntime.eyePosition.copy(playerRuntime.position);
  playerRuntime.forward.set(0, 0, -1);
  playerRuntime.yaw = ARENA.playerYaw;
  playerRuntime.pitch = 0;
  playerRuntime.grounded = true;
  playerRuntime.sprinting = false;
  playerRuntime.moving = false;
  playerRuntime.adsHeld = false;
  playerRuntime.weaponId = DEFAULT_WEAPON;
  playerRuntime.recoilPitch = 0;
  playerRuntime.recoilYaw = 0;
  playerRuntime.recoilRoll = 0;
  playerRuntime.fovKick = 0;
  playerRuntime.shake = 0;
  playerRuntime.colliderHandle = -1;
  playerRuntime.bobPhase = 0;
}

/**
 * Signed angle from the player's forward direction to the damage source.
 * 0 = directly ahead, 90 = right, 180 = behind, -90 = left.
 */
export function relativeDamageAngleDeg(
  yaw: number,
  playerPosition: { x: number; z: number },
  sourcePosition: { x: number; z: number },
): number {
  const dx = sourcePosition.x - playerPosition.x;
  const dz = sourcePosition.z - playerPosition.z;
  if (dx === 0 && dz === 0) return 0;
  const length = Math.hypot(dx, dz);
  const nx = dx / length;
  const nz = dz / length;
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const angle = Math.atan2(nx * rightX + nz * rightZ, nx * forwardX + nz * forwardZ);
  return (angle * 180) / Math.PI;
}
