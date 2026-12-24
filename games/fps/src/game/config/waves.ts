import type { BossKind, EnemyKind } from "../types";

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
