import { Vector3 } from "three";
import { playerRuntime } from "../playerRuntime";

export type FxCommand =
  | { type: "muzzle"; position: [number, number, number]; direction: [number, number, number] }
  | { type: "tracer"; from: [number, number, number]; to: [number, number, number]; color: number }
  | { type: "impact"; position: [number, number, number]; normal: [number, number, number]; color: number }
  | { type: "spark"; position: [number, number, number]; normal: [number, number, number]; color: number }
  | { type: "death"; position: [number, number, number]; color: number }
  | { type: "shockwave"; position: [number, number, number]; radius: number; color: number };

export const fxQueue: FxCommand[] = [];

function tuple(v: Vector3): [number, number, number] {
  return [v.x, v.y, v.z];
}

export const fx = {
  muzzleFlash(position: Vector3, direction: Vector3): void {
    fxQueue.push({ type: "muzzle", position: tuple(position), direction: tuple(direction) });
  },
  tracer(from: Vector3, to: Vector3, color = 0xffd18a): void {
    fxQueue.push({ type: "tracer", from: tuple(from), to: tuple(to), color });
  },
  impact(position: Vector3, normal: Vector3, color = 0xffc46b): void {
    fxQueue.push({ type: "impact", position: tuple(position), normal: tuple(normal), color });
  },
  spark(position: Vector3, normal: Vector3, color = 0xffd27a): void {
    fxQueue.push({ type: "spark", position: tuple(position), normal: tuple(normal), color });
  },
  enemyDeath(position: Vector3, color = 0xff7938): void {
    fxQueue.push({ type: "death", position: tuple(position), color });
  },
  shockwave(position: Vector3, radius: number, color = 0xff5a20): void {
    fxQueue.push({ type: "shockwave", position: tuple(position), radius, color });
  },
  screenShake(strength: number): void {
    playerRuntime.shake = Math.min(0.12, Math.max(playerRuntime.shake, strength));
  },
};

export function clearFxQueue(): void {
  fxQueue.length = 0;
}
