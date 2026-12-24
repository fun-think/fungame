import { gameClock } from "./clock";
import { playerRuntime } from "./playerRuntime";
import { useGameStore } from "./store";
import type { EnemyKind } from "./types";

export interface EnemyDebugInfo {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  mode: string;
  distance: number;
  hasLOS: boolean;
  moveSpeed: number;
}

export const enemyDebug = new Map<number, EnemyDebugInfo>();

export const bossDebug = {
  position: null as { x: number; y: number; z: number } | null,
  model: null as { x: number; y: number; z: number } | null,
  mode: "",
  health: 0,
  attack: "",
};

export const debugFlags = {
  godMode: false,
  jumpWave: null as number | null,
};

export const debugHooks = {
  teleportPlayer: null as ((x: number, z: number) => void) | null,
  setPlayerLook: null as ((yaw: number, pitch: number) => void) | null,
  damageBoss: null as ((amount: number) => void) | null,
  clearWave: null as (() => void) | null,
};

export function installDebugApi(): void {
  if (!import.meta.env.DEV) return;
  const api = {
    getState: () => {
      const state = useGameStore.getState();
      return {
        phase: state.phase,
        health: state.health,
        wave: state.wave,
        enemiesRemaining: state.enemiesRemaining,
        score: state.score,
        boss: state.boss,
        countdown: state.countdownValue,
        intermission: state.intermissionSecondsLeft,
      };
    },
    getEnemies: () => Array.from(enemyDebug.values()),
    getBoss: () => ({ ...bossDebug }),
    getPlayer: () => ({
      x: playerRuntime.position.x,
      y: playerRuntime.position.y,
      z: playerRuntime.position.z,
      yaw: playerRuntime.yaw,
      pitch: playerRuntime.pitch,
    }),
    setPlayerYaw: (yaw: number, pitch = 0) => {
      if (debugHooks.setPlayerLook) {
        debugHooks.setPlayerLook(yaw, pitch);
        return;
      }
      playerRuntime.yaw = yaw;
      playerRuntime.pitch = pitch;
    },
    jumpWave: (wave: number) => {
      debugFlags.jumpWave = wave;
    },
    setGodMode: (enabled: boolean) => {
      debugFlags.godMode = enabled;
    },
    teleportPlayer: (x: number, z: number) => {
      debugHooks.teleportPlayer?.(x, z);
    },
    damageBoss: (amount: number) => {
      debugHooks.damageBoss?.(amount);
    },
    damagePlayer: (amount: number) => {
      useGameStore.getState().damagePlayer(amount, 0);
    },
    clearWave: () => {
      debugHooks.clearWave?.();
    },
    clock: () => gameClock.elapsed,
  };
  (window as unknown as { __LS: typeof api }).__LS = api;
}
