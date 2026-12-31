import { Engine } from "../game/engine";
import { TICK } from "../game/config";
import { dirToAngles } from "../game/math";
import { terrainHeight } from "../game/terrain";
import { IDLE_STEP, type Difficulty, type EnemyState, type StepInput } from "../game/types";

export function makeEngine(difficulty: Difficulty = "veteran", seed = 1234): Engine {
  return new Engine({ difficulty, seed });
}

export function stepN(e: Engine, steps: number, input: Partial<StepInput> = {}): void {
  const s: StepInput = { ...IDLE_STEP, ...input };
  for (let i = 0; i < steps; i++) e.step(TICK, s);
}

export function aimAt(e: Engine, tx: number, ty: number, tz: number): void {
  const eye = e.eyePos();
  const { yaw, pitch } = dirToAngles(tx - eye.x, ty - eye.y, tz - eye.z);
  e.player.yaw = yaw;
  e.player.pitch = pitch;
}

export function placePlayer(e: Engine, x: number, z: number): void {
  e.player.x = x;
  e.player.z = z;
  e.player.y = terrainHeight(x, z);
  e.player.vx = 0;
  e.player.vy = 0;
  e.player.vz = 0;
  e.player.onGround = true;
}

export function freezeEnemy(e: Engine, en: EnemyState, x: number, z: number, yaw = 0): void {
  en.x = x;
  en.z = z;
  en.y = terrainHeight(x, z);
  en.fixedY = false;
  en.yaw = yaw;
  en.baseYaw = yaw;
  en.patrol = [[x, z]];
  en.wpIndex = 0;
  en.pauseT = 999;
  en.stagger = 999;
  en.active = true;
  void e;
}

export function callPrivate<T>(e: Engine, name: string, ...args: unknown[]): T {
  const fn = (e as unknown as Record<string, (...a: unknown[]) => T>)[name];
  if (typeof fn !== "function") throw new Error("missing private method " + name);
  return fn.apply(e, args);
}

export function enemyByOutpost(e: Engine, outpost: string, type?: string): EnemyState {
  const en = e.enemies.find((x) => x.outpost === outpost && (!type || x.type === type));
  if (!en) throw new Error(`no enemy ${outpost}/${type}`);
  return en;
}

export function equip(e: Engine, slotIndex: number): void {
  // 等待切枪动画结束
  stepN(e, 24, { select: slotIndex });
}
