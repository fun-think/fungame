import type { BossKind, EnemyKind } from "../types";
import { WAVE_FLOW } from "./gameplay";

export interface WaveSpawn {
  kind: EnemyKind;
  count: number;
}

export interface WaveConfig {
  wave: number;
  enemies: WaveSpawn[];
  boss: BossKind | null;
}

export const WAVES: WaveConfig[] = [
  { wave: 1, enemies: [{ kind: "grunt", count: 6 }], boss: null },
  {
    wave: 2,
    enemies: [
      { kind: "grunt", count: 8 },
      { kind: "runner", count: 2 },
    ],
    boss: null,
  },
  {
    wave: 3,
    enemies: [
      { kind: "grunt", count: 8 },
      { kind: "runner", count: 4 },
      { kind: "marksman", count: 2 },
    ],
    boss: null,
  },
  {
    wave: 4,
    enemies: [
      { kind: "grunt", count: 10 },
      { kind: "runner", count: 4 },
      { kind: "marksman", count: 3 },
    ],
    boss: null,
  },
  {
    wave: 5,
    enemies: [
      { kind: "grunt", count: 4 },
      { kind: "marksman", count: 2 },
    ],
    boss: "foreman",
  },
  {
    wave: 6,
    enemies: [
      { kind: "grunt", count: 10 },
      { kind: "runner", count: 6 },
      { kind: "marksman", count: 3 },
    ],
    boss: null,
  },
  {
    wave: 7,
    enemies: [
      { kind: "grunt", count: 12 },
      { kind: "runner", count: 6 },
      { kind: "marksman", count: 4 },
    ],
    boss: null,
  },
  {
    wave: 8,
    enemies: [
      { kind: "grunt", count: 12 },
      { kind: "runner", count: 8 },
      { kind: "marksman", count: 5 },
    ],
    boss: null,
  },
  {
    wave: 9,
    enemies: [
      { kind: "grunt", count: 14 },
      { kind: "runner", count: 8 },
      { kind: "marksman", count: 6 },
    ],
    boss: null,
  },
  { wave: 10, enemies: [], boss: "warden" },
];

export const FINAL_WAVE = WAVES.length;

export function waveHealthMultiplier(wave: number): number {
  return Math.min(1 + 0.05 * Math.max(0, wave - 1), 1.5);
}

export function waveDamageMultiplier(wave: number): number {
  return Math.min(1 + 0.03 * Math.max(0, wave - 1), 1.3);
}

export function waveClearBonus(wave: number): number {
  return 200 * wave;
}

/** 每波开场同时出现的敌人数：前两波 2 个，之后每两波 +1，最多 maxInitialBatch 个 */
export function waveInitialBatch(wave: number): number {
  const extra = Math.floor((Math.max(1, wave) - 1) / 2);
  return Math.min(WAVE_FLOW.initialBatch + extra, WAVE_FLOW.maxInitialBatch);
}

/** 后续出怪间隔（秒）：随波次线性缩短，后期不低于下限 */
export function waveSpawnInterval(wave: number): number {
  return Math.max(
    WAVE_FLOW.minSpawnInterval,
    WAVE_FLOW.spawnInterval - (Math.max(1, wave) - 1) * WAVE_FLOW.spawnIntervalStep,
  );
}

/** 同时存活上限：随波次逐波提高，直到全局上限 */
export function waveMaxAlive(wave: number): number {
  return Math.min(
    WAVE_FLOW.maxWaveEnemies,
    WAVE_FLOW.maxAliveBase + (Math.max(1, wave) - 1) * WAVE_FLOW.maxAliveStep,
  );
}

const QUEUE_ORDER: Record<EnemyKind, number> = { grunt: 0, runner: 1, marksman: 2 };

/** 生成一波的出怪队列：按 拾荒者 → 突袭者 → 枪手 的威胁等级排序（同类内部随机打乱），
 *  让每波开场先来基础敌人、新兵种与远程敌人留在中后段，形成一波之内的难度爬升 */
export function buildWaveQueue(wave: number, random: () => number = Math.random): EnemyKind[] {
  const config = WAVES[wave - 1];
  if (!config) return [];
  const groups = new Map<EnemyKind, EnemyKind[]>();
  for (const group of config.enemies) {
    const list = groups.get(group.kind) ?? [];
    for (let i = 0; i < group.count; i++) list.push(group.kind);
    groups.set(group.kind, list);
  }
  const kinds = [...groups.keys()].sort((a, b) => QUEUE_ORDER[a] - QUEUE_ORDER[b]);
  const queue: EnemyKind[] = [];
  for (const kind of kinds) {
    const list = groups.get(kind) ?? [];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    queue.push(...list);
  }
  return queue;
}
