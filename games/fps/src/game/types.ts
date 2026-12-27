export type WeaponId = "pistol" | "rifle" | "shotgun";
export type EnemyKind = "grunt" | "runner" | "marksman";
export type BossKind = "foreman" | "warden";
export type KillTarget = EnemyKind | BossKind;
export type GamePhase = "title" | "countdown" | "playing" | "paused" | "results";
export type RunResult = "victory" | "defeat" | null;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface Settings {
  sensitivity: number;
  invertY: boolean;
  fov: number;
  masterVolume: number;
  cameraShake: boolean;
}

export interface RunStats {
  kills: number;
  headshotKills: number;
  shotsFired: number;
  shotsHit: number;
  damageTaken: number;
  elapsedSeconds: number;
}

export interface BossHudState {
  kind: BossKind;
  name: string;
  health: number;
  maxHealth: number;
  phase: number;
}

export interface DamageFlash {
  id: number;
  angleDeg: number;
  amount: number;
}

export interface HitFlash {
  id: number;
  headshot: boolean;
  /** 本次命中直接击杀目标（HUD 显示击杀命中标记） */
  kill: boolean;
}

export interface SaveData {
  version: 1;
  settings: Settings;
  bestScore: number;
}
