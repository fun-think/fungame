import { Vector3 } from "three";
import type { ImpactSurface } from "../audio";
import { playerRuntime } from "../playerRuntime";
import type { WeaponId } from "../types";

export type FxCommand =
  | {
      type: "muzzle";
      position: [number, number, number];
      direction: [number, number, number];
      weaponId: WeaponId;
      /** 玩家开火时弹出弹壳（敌人开火不弹） */
      shell: boolean;
    }
  | { type: "tracer"; from: [number, number, number]; to: [number, number, number]; color: number }
  | {
      type: "impact";
      position: [number, number, number];
      normal: [number, number, number];
      color: number;
      surface: ImpactSurface;
      /** 子弹入射方向（碎屑沿弹道方向飞溅） */
      direction?: [number, number, number];
    }
  | {
      type: "spark";
      position: [number, number, number];
      normal: [number, number, number];
      color: number;
      headshot: boolean;
      /** 子弹入射方向 */
      direction?: [number, number, number];
      /** 霰弹等多弹丸命中：加大火花与碎屑的体量 */
      heavy?: boolean;
      /** 致命一击：命中处只冒一小团灰烟，不冒火星 / 碎片 / 任何光点 */
      lethal?: boolean;
    }
  /** 敌人倒地时的灰黑烟（size 用于按体型放大烟团） */
  | { type: "smolder"; position: [number, number, number]; size: number }
  /** 敌人 / Boss 消失时的爆炸：只有灰黑浓烟，不带火星 / 碎片 / 任何光点 */
  | { type: "death"; position: [number, number, number] }
  | { type: "shockwave"; position: [number, number, number]; radius: number; color: number };

export const fxQueue: FxCommand[] = [];

function tuple(v: Vector3): [number, number, number] {
  return [v.x, v.y, v.z];
}

export const fx = {
  muzzleFlash(
    position: Vector3,
    direction: Vector3,
    weaponId: WeaponId = "rifle",
    shell = false,
  ): void {
    fxQueue.push({ type: "muzzle", position: tuple(position), direction: tuple(direction), weaponId, shell });
  },
  tracer(from: Vector3, to: Vector3, color = 0xffd18a): void {
    fxQueue.push({ type: "tracer", from: tuple(from), to: tuple(to), color });
  },
  impact(
    position: Vector3,
    normal: Vector3,
    _color = 0xffc46b,
    surface: ImpactSurface = "concrete",
    direction?: Vector3,
  ): void {
    fxQueue.push({
      type: "impact",
      position: tuple(position),
      normal: tuple(normal),
      color: 0xffc46b,
      surface,
      direction: direction ? tuple(direction) : undefined,
    });
  },
  spark(
    position: Vector3,
    normal: Vector3,
    color = 0xffd27a,
    headshot = false,
    direction?: Vector3,
    heavy = false,
    lethal = false,
  ): void {
    fxQueue.push({
      type: "spark",
      position: tuple(position),
      normal: tuple(normal),
      color,
      headshot,
      direction: direction ? tuple(direction) : undefined,
      heavy,
      lethal,
    });
  },
  /** 倒地过程持续冒出的灰黑烟 */
  smolder(position: Vector3, size = 1): void {
    fxQueue.push({ type: "smolder", position: tuple(position), size });
  },
  /** 机体爆炸并消失（只有灰黑浓烟） */
  enemyDeath(position: Vector3): void {
    fxQueue.push({ type: "death", position: tuple(position) });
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
