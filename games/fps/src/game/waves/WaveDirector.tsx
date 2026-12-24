import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useEffect, useRef, useState } from "react";
import { MathUtils, Vector3 } from "three";
import { audio } from "../audio";
import { gameClock } from "../clock";
import { debugFlags, debugHooks } from "../debug";
import { WAVE_FLOW } from "../config/gameplay";
import {
  FINAL_WAVE,
  WAVES,
  waveDamageMultiplier,
  waveHealthMultiplier,
} from "../config/waves";
import { BossEncounter } from "../bosses/BossEncounter";
import { EnemyManager } from "../enemies/EnemyManager";
import type { EnemyManagerHandle } from "../enemies/enemyTypes";
import { inputState } from "../input";
import { hasLineOfSight } from "../physics/queries";
import { playerRuntime } from "../playerRuntime";
import { useGameStore } from "../store";
import type { BossKind, EnemyKind } from "../types";
import { BOSS_SPAWN, ENEMY_SPAWNS } from "../world/arenaLayout";

interface WaveRuntime {
  wave: number;
  queue: EnemyKind[];
  active: boolean;
  intermissionActive: boolean;
  intermissionUntil: number;
  nextSpawnAt: number;
  boss: BossKind | null;
  bossDefeated: boolean;
}

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function WaveDirector() {
  const { world, rapier } = useRapier();
  const managerRef = useRef<EnemyManagerHandle | null>(null);
  const [bossKind, setBossKind] = useState<BossKind | null>(null);
  const [bossInstance, setBossInstance] = useState(0);
  const runtime = useRef<WaveRuntime>({
    wave: 0,
    queue: [],
    active: false,
    intermissionActive: false,
    intermissionUntil: 0,
    nextSpawnAt: 0,
    boss: null,
    bossDefeated: false,
  });
  const lastRemaining = useRef(-1);
  const lastIntermission = useRef(-1);
  const queryContext = useRef({ world, rapier });
  queryContext.current = { world, rapier };

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const clear = () => {
      runtime.current.queue = [];
      managerRef.current?.clearAll();
    };
    debugHooks.clearWave = clear;
    return () => {
      if (debugHooks.clearWave === clear) debugHooks.clearWave = null;
    };
  }, []);

  const chooseSpawn = (): { x: number; z: number } => {
    const player = playerRuntime.position;
    const candidates = ENEMY_SPAWNS.map((spawn) => {
      const distance = Math.hypot(spawn.x - player.x, spawn.z - player.z);
      const from = playerRuntime.eyePosition;
      const to = new Vector3(spawn.x, 1.4, spawn.z);
      const visible = hasLineOfSight(queryContext.current, from, to);
      return { ...spawn, distance, visible };
    }).filter((spawn) => spawn.distance >= WAVE_FLOW.spawnMinPlayerDistance);
    const hidden = candidates.filter((spawn) => !spawn.visible);
    const pool = hidden.length > 0 ? hidden : candidates;
    if (pool.length > 0) {
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      return {
        x: MathUtils.clamp(chosen.x + (Math.random() - 0.5) * 2.2, -16.8, 16.8),
        z: MathUtils.clamp(chosen.z + (Math.random() - 0.5) * 2.2, -12.8, 12.8),
      };
    }
    const farthest = [...ENEMY_SPAWNS].sort(
      (a, b) =>
        Math.hypot(b.x - player.x, b.z - player.z) -
        Math.hypot(a.x - player.x, a.z - player.z),
    )[0];
    return farthest;
  };

  const spawnOne = (kind: EnemyKind, category: "wave" | "boss", wave: number): boolean => {
    const manager = managerRef.current;
    if (!manager) return false;
    const spawn = chooseSpawn();
    return manager.spawn({
      kind,
      category,
      x: spawn.x,
      z: spawn.z,
      healthMultiplier: waveHealthMultiplier(wave),
      damageMultiplier: waveDamageMultiplier(wave),
    });
  };

  const startWave = (waveNumber: number): void => {
    const config = WAVES[waveNumber - 1];
    if (!config) return;
    const queue: EnemyKind[] = [];
    for (const group of config.enemies) {
      for (let i = 0; i < group.count; i++) queue.push(group.kind);
    }
    runtime.current = {
      wave: waveNumber,
      queue: shuffled(queue),
      active: true,
      intermissionActive: false,
      intermissionUntil: 0,
      nextSpawnAt: gameClock.elapsed + WAVE_FLOW.spawnInterval,
      boss: config.boss,
      bossDefeated: false,
    };
    storeWave(waveNumber);
    const store = useGameStore.getState();
    store.setWave(waveNumber);
    store.setIntermissionSecondsLeft(0);
    store.setBoss(null);
    if (config.boss) {
      setBossKind(config.boss);
      setBossInstance((value) => value + 1);
    } else {
      setBossKind(null);
    }
    audio.playWaveStart();
    store.announce(
      config.boss
        ? `第 ${waveNumber} 波 — 检测到重型信号`
        : `第 ${waveNumber} 波 — 敌人接近`,
    );
    if (config.boss) {
      const bossName = config.boss === "foreman" ? "重装工头" : "熔炉守卫";
      store.announce(`警告：${bossName} 正在进入仓库`);
    }
    const initial = Math.min(WAVE_FLOW.initialBatch, runtime.current.queue.length);
    for (let i = 0; i < initial; i++) {
      const kind = runtime.current.queue.shift();
      if (!kind) break;
      if (!spawnOne(kind, "wave", waveNumber)) {
        runtime.current.queue.unshift(kind);
        break;
      }
    }
    lastRemaining.current = -1;
  };

  const spawnBossAdds = (kind: EnemyKind, count: number): void => {
    const current = runtime.current;
    if (!current.active || useGameStore.getState().phase !== "playing") return;
    for (let i = 0; i < count; i++) {
      const manager = managerRef.current;
      if (!manager) return;
      const spawn = chooseSpawn();
      const spawned = manager.spawn({
        kind,
        category: "boss",
        x: spawn.x,
        z: spawn.z,
        healthMultiplier: waveHealthMultiplier(current.wave),
        damageMultiplier: waveDamageMultiplier(current.wave),
      });
      if (!spawned) break;
    }
  };

  const handleBossDefeated = (): void => {
    const current = runtime.current;
    current.bossDefeated = true;
    setBossKind(null);
    if (current.wave >= FINAL_WAVE) {
      current.active = false;
      managerRef.current?.clearAll("boss");
      useGameStore.getState().setBoss(null);
      useGameStore.getState().setEnemiesRemaining(0);
      useGameStore.getState().finishRun("victory");
    }
  };

  useFrame(() => {
    const store = useGameStore.getState();
    if (import.meta.env.DEV && debugFlags.jumpWave !== null) {
      const targetWave = debugFlags.jumpWave;
      debugFlags.jumpWave = null;
      managerRef.current?.clearAll();
      setBossKind(null);
      store.setBoss(null);
      runtime.current.wave = Math.max(0, targetWave - 1);
      runtime.current.active = false;
      runtime.current.intermissionActive = false;
      runtime.current.queue = [];
      startWave(targetWave);
      return;
    }
    if (store.phase !== "playing") return;
    if (runtime.current.wave === 0) {
      startWave(1);
      return;
    }
    const now = gameClock.elapsed;
    const manager = managerRef.current;
    if (!manager) return;

    if (runtime.current.intermissionActive) {
      const remaining = Math.max(0, runtime.current.intermissionUntil - now);
      const display = Math.ceil(remaining);
      if (display !== lastIntermission.current) {
        lastIntermission.current = display;
        store.setIntermissionSecondsLeft(display);
      }
      if (inputState.consumeKeyPress("KeyF")) {
        runtime.current.intermissionUntil = now;
      }
      if (now >= runtime.current.intermissionUntil) {
        startWave(runtime.current.wave + 1);
      }
      if (lastRemaining.current !== 0) {
        lastRemaining.current = 0;
        store.setEnemiesRemaining(0);
      }
      return;
    }

    if (!runtime.current.active) return;

    const alive = manager.getAliveCount();
    if (
      runtime.current.queue.length > 0 &&
      alive < WAVE_FLOW.maxWaveEnemies &&
      now >= runtime.current.nextSpawnAt
    ) {
      const kind = runtime.current.queue.shift();
      if (kind && !spawnOne(kind, "wave", runtime.current.wave)) {
        runtime.current.queue.unshift(kind);
      }
      runtime.current.nextSpawnAt = now + WAVE_FLOW.spawnInterval;
    }

    const remaining = runtime.current.queue.length + manager.getAliveCount();
    if (remaining !== lastRemaining.current) {
      lastRemaining.current = remaining;
      store.setEnemiesRemaining(remaining);
    }

    const bossBlocks = runtime.current.boss !== null && !runtime.current.bossDefeated;
    if (runtime.current.queue.length === 0 && manager.getAliveCount() === 0 && !bossBlocks) {
      const clearedWave = runtime.current.wave;
      runtime.current.active = false;
      runtime.current.intermissionActive = true;
      runtime.current.intermissionUntil = now + WAVE_FLOW.intermissionSeconds;
      runtime.current.boss = null;
      lastIntermission.current = WAVE_FLOW.intermissionSeconds;
      store.addWaveClearBonus(clearedWave);
      store.applyWaveSupply();
      store.setEnemiesRemaining(0);
      store.setIntermissionSecondsLeft(WAVE_FLOW.intermissionSeconds);
      store.setBoss(null);
      audio.playWaveClear();
      store.announce(`第 ${clearedWave} 波清除 — 补给已投放`);
      if (clearedWave >= FINAL_WAVE) {
        store.finishRun("victory");
      }
    }
  });

  return (
    <>
      <EnemyManager ref={managerRef} />
      {bossKind && (
        <BossEncounter
          key={`${bossKind}-${bossInstance}`}
          kind={bossKind}
          spawnAt={bossKind === "warden" ? BOSS_SPAWN : { x: 0, z: -8.5 }}
          spawnAdds={spawnBossAdds}
          onDefeated={handleBossDefeated}
        />
      )}
    </>
  );
}

function storeWave(wave: number): void {
  useGameStore.getState().setWave(wave);
}
