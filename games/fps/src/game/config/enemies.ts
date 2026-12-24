import type { BossKind, BossHudState, EnemyKind } from "../types";

export type EnemyAttackKind = "melee" | "lunge" | "ranged";

export interface EnemyConfig {
  kind: EnemyKind;
  name: string;
  maxHealth: number;
  speed: number;
  radius: number;
  totalHeight: number;
  colliderHalfHeight: number;
  headshotHeight: number;
  eyeHeight: number;
  attackKind: EnemyAttackKind;
  damage: number;
  attackRange: number;
  attackAngleDeg: number;
  windupSeconds: number;
  recoverySeconds: number;
  cooldownSeconds: number;
  preferredMinRange: number;
  preferredMaxRange: number;
  score: number;
  color: number;
  accent: number;
}

export const ENEMY_CONFIGS: Record<EnemyKind, EnemyConfig> = {
  grunt: {
    kind: "grunt",
    name: "拾荒者",
    maxHealth: 100,
    speed: 3.2,
    radius: 0.4,
    totalHeight: 1.8,
    colliderHalfHeight: 0.5,
    headshotHeight: 1.4,
    eyeHeight: 1.55,
    attackKind: "melee",
    damage: 15,
    attackRange: 1.9,
    attackAngleDeg: 70,
    windupSeconds: 0.45,
    recoverySeconds: 0.35,
    cooldownSeconds: 1.2,
    preferredMinRange: 0,
    preferredMaxRange: 1.6,
    score: 100,
    color: 0x7c8994,
    accent: 0xff8a32,
  },
  runner: {
    kind: "runner",
    name: "突袭者",
    maxHealth: 60,
    speed: 6,
    radius: 0.3,
    totalHeight: 1.55,
    colliderHalfHeight: 0.425,
    headshotHeight: 1.18,
    eyeHeight: 1.3,
    attackKind: "lunge",
    damage: 12,
    attackRange: 2.25,
    attackAngleDeg: 55,
    windupSeconds: 0.3,
    recoverySeconds: 0.7,
    cooldownSeconds: 1.5,
    preferredMinRange: 0,
    preferredMaxRange: 2.1,
    score: 150,
    color: 0x6d5d59,
    accent: 0xff3b30,
  },
  marksman: {
    kind: "marksman",
    name: "枪手",
    maxHealth: 80,
    speed: 2.6,
    radius: 0.35,
    totalHeight: 1.9,
    colliderHalfHeight: 0.55,
    headshotHeight: 1.48,
    eyeHeight: 1.68,
    attackKind: "ranged",
    damage: 18,
    attackRange: 22,
    attackAngleDeg: 360,
    windupSeconds: 0.7,
    recoverySeconds: 0.45,
    cooldownSeconds: 2.2,
    preferredMinRange: 10,
    preferredMaxRange: 16,
    score: 200,
    color: 0x657580,
    accent: 0xffce4a,
  },
};

export interface BossConfig {
  kind: BossKind;
  name: string;
  maxHealth: number;
  radius: number;
  totalHeight: number;
  colliderHalfHeight: number;
  headshotHeight: number | null;
  coreRadius: number | null;
  score: number;
  speed: number;
  color: number;
  accent: number;
}

export const BOSS_CONFIGS: Record<BossKind, BossConfig> = {
  foreman: {
    kind: "foreman",
    name: "重装工头",
    maxHealth: 900,
    radius: 0.72,
    totalHeight: 3.5,
    colliderHalfHeight: 1.3,
    headshotHeight: 2.55,
    coreRadius: null,
    score: 1500,
    speed: 2.3,
    color: 0x858a8e,
    accent: 0xff6a1a,
  },
  warden: {
    kind: "warden",
    name: "熔炉守卫",
    maxHealth: 2600,
    radius: 1.25,
    totalHeight: 4.6,
    colliderHalfHeight: 1.55,
    headshotHeight: null,
    coreRadius: 0.72,
    score: 5000,
    speed: 1.8,
    color: 0x737a80,
    accent: 0xff4d1b,
  },
};

export function makeBossHud(kind: BossKind): BossHudState {
  const config = BOSS_CONFIGS[kind];
  return {
    kind,
    name: config.name,
    health: config.maxHealth,
    maxHealth: config.maxHealth,
    phase: 1,
  };
}
