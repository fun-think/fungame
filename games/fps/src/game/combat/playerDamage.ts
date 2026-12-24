import { Vector3 } from "three";
import { audio } from "../audio";
import { debugFlags } from "../debug";
import { fx } from "../effects/FxManager";
import { playerRuntime, relativeDamageAngleDeg } from "../playerRuntime";
import { useGameStore } from "../store";

export function hurtPlayer(amount: number, sourcePosition: Vector3): void {
  const store = useGameStore.getState();
  if (store.phase !== "playing") return;
  if (import.meta.env.DEV && debugFlags.godMode) return;
  const angle = relativeDamageAngleDeg(playerRuntime.yaw, playerRuntime.position, sourcePosition);
  store.damagePlayer(amount, angle);
  fx.screenShake(Math.min(0.075, 0.015 + amount * 0.0015));
  audio.playPlayerHurt();
}
