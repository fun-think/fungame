/** MOWSTAR 3D 玩法常量与数值表（引擎、HUD、卡牌与渲染共用）。 */

export const TICK = 1 / 60;
export const ARENA_RADIUS = 19.5;
export const PLAYER_BOUND = 18.4;
export const RUN_DURATION = 240;

export const BOSS_FIRST_TIME = 78;
export const BOSS_FINAL_TIME = 180;
export const BOSS_WARN_LEAD = 4;

export const PLAYER = {
  maxHp: 100,
  speed: 6.3,
  radius: 0.44,
  magnet: 3.0,
  critBase: 0.05,
  critMult: 2.0,
  invuln: 0.6,
  hitKnock: 1.4,
  dashSpeed: 25.5,
  dashTime: 0.19,
  dashCd: 1.9,
  dashDamage: 28,
  dashInvuln: 0.36,
  ultMax: 100,
  ultRadius: 11.5,
  ultDamage: 150,
  ultStun: 1.25,
} as const;

/* ------------------------------------------------------------------ 武器 */

export type WeaponId = "orbit" | "bolt" | "nova" | "meteor";
export type PassiveId = "speed" | "vitality" | "magnet" | "crit" | "power" | "haste";
export type UpgradeId = WeaponId | PassiveId;

export interface WeaponLevel {
  dmg: number;
  cd?: number;
  count?: number;
  radius?: number;
  spin?: number;
  size?: number;
  burn?: number;
  speed?: number;
  pierce?: number;
  splash?: number;
  knock?: number;
  pulses?: number;
}

export const ORBIT_LEVELS: WeaponLevel[] = [
  { dmg: 15, count: 2, radius: 2.55, spin: 2.7, size: 1.0, burn: 0 },
  { dmg: 18, count: 3, radius: 2.7, spin: 2.95, size: 1.05, burn: 0 },
  { dmg: 22, count: 4, radius: 2.95, spin: 3.2, size: 1.1, burn: 0 },
  { dmg: 28, count: 4, radius: 3.2, spin: 3.5, size: 1.16, burn: 6 },
  { dmg: 35, count: 5, radius: 3.5, spin: 3.9, size: 1.3, burn: 10 },
];

export const BOLT_LEVELS: WeaponLevel[] = [
  { dmg: 15, cd: 0.64, count: 1, speed: 24, pierce: 0, splash: 0 },
  { dmg: 17, cd: 0.56, count: 2, speed: 25, pierce: 0, splash: 0 },
  { dmg: 20, cd: 0.48, count: 2, speed: 26, pierce: 1, splash: 0 },
  { dmg: 24, cd: 0.4, count: 3, speed: 27, pierce: 1, splash: 1.2 },
  { dmg: 29, cd: 0.33, count: 4, speed: 29, pierce: 2, splash: 1.8 },
];

export const NOVA_LEVELS: WeaponLevel[] = [
  { dmg: 22, cd: 3.2, radius: 3.7, knock: 5.5, pulses: 1 },
  { dmg: 28, cd: 2.9, radius: 4.1, knock: 6, pulses: 1 },
  { dmg: 36, cd: 2.6, radius: 4.6, knock: 7, pulses: 1 },
  { dmg: 46, cd: 2.2, radius: 5.1, knock: 8, pulses: 1 },
  { dmg: 60, cd: 1.9, radius: 5.7, knock: 10, pulses: 2 },
];

export const METEOR_LEVELS: WeaponLevel[] = [
  { dmg: 38, cd: 3.0, count: 1, radius: 2.2, burn: 0 },
  { dmg: 44, cd: 2.7, count: 2, radius: 2.35, burn: 0 },
  { dmg: 56, cd: 2.35, count: 2, radius: 2.65, burn: 6 },
  { dmg: 70, cd: 2.0, count: 3, radius: 2.9, burn: 10 },
  { dmg: 88, cd: 1.65, count: 4, radius: 3.25, burn: 15 },
];

export const WEAPON_MAX = 5;

export const PASSIVE_MAX: Record<PassiveId, number> = {
  speed: 4,
  vitality: 4,
  magnet: 3,
  crit: 4,
  power: 4,
  haste: 4,
};

/** 强化/武器的展示配色；名称、图标与描述文案见 i18n.ts（按 id 取键） */
export interface UpgradeDef {
  color: string;
}

export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDef> = {
  orbit: { color: "#5eead4" },
  bolt: { color: "#fde047" },
  nova: { color: "#a78bfa" },
  meteor: { color: "#fb923c" },
  speed: { color: "#38bdf8" },
  vitality: { color: "#f87171" },
  magnet: { color: "#22d3ee" },
  crit: { color: "#fb7185" },
  power: { color: "#f472b6" },
  haste: { color: "#facc15" },
};

export const WEAPON_IDS: WeaponId[] = ["orbit", "bolt", "nova", "meteor"];
export const PASSIVE_IDS: PassiveId[] = ["speed", "vitality", "magnet", "crit", "power", "haste"];

/* ------------------------------------------------------------------ 敌人 */

export type EnemyKind = "gloop" | "spikebug" | "gloomstone" | "spitter" | "boss";

export interface EnemyDef {
  hp: number;
  speed: number;
  radius: number;
  dmg: number;
  xp: number;
  score: number;
  color: string;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  gloop: { hp: 24, speed: 2.75, radius: 0.46, dmg: 8, xp: 1, score: 10, color: "#a855f7" },
  spikebug: { hp: 18, speed: 3.05, radius: 0.4, dmg: 10, xp: 1, score: 14, color: "#fb923c" },
  gloomstone: { hp: 105, speed: 1.55, radius: 0.68, dmg: 16, xp: 3, score: 35, color: "#818cf8" },
  spitter: { hp: 42, speed: 2.8, radius: 0.48, dmg: 10, xp: 3, score: 30, color: "#c084fc" },
  boss: { hp: 640, speed: 2.2, radius: 1.35, dmg: 22, xp: 30, score: 1200, color: "#d946ef" },
};

export const SWARM_CAP = 160;
export const GEM_CAP = 360;
export const PROJ_CAP = 96;

/* ------------------------------------------------------------------ 章节 */

export interface ChapterDef {
  index: number;
  at: number;
  color: string;
}

export const CHAPTERS: ChapterDef[] = [
  { index: 1, at: 0, color: "#a3e635" },
  { index: 2, at: 45, color: "#22d3ee" },
  { index: 3, at: 110, color: "#f472b6" },
  { index: 4, at: 180, color: "#fb923c" },
];

export function chapterAt(t: number): ChapterDef {
  let cur = CHAPTERS[0];
  for (const c of CHAPTERS) if (t >= c.at) cur = c;
  return cur;
}

export function xpNeeded(level: number): number {
  return Math.round(10 + (level - 1) * 7 + Math.pow(level - 1, 1.35) * 2.1);
}

export function comboMult(combo: number): number {
  if (combo >= 100) return 5;
  if (combo >= 50) return 4;
  if (combo >= 25) return 3;
  if (combo >= 10) return 2;
  if (combo >= 5) return 1.5;
  return 1;
}

export function comboNext(combo: number): number {
  if (combo < 5) return 5;
  if (combo < 10) return 10;
  if (combo < 25) return 25;
  if (combo < 50) return 50;
  if (combo < 100) return 100;
  return 100;
}

/* 音效名（与 mowstar_audio.py 输出一致） */
export type SfxName =
  | "slice1"
  | "slice2"
  | "slice3"
  | "bolt"
  | "hit"
  | "kill1"
  | "kill2"
  | "kill3"
  | "explode"
  | "dash"
  | "hurt"
  | "ult"
  | "levelup"
  | "choose"
  | "gem"
  | "heal"
  | "pickup"
  | "bossroar"
  | "bossdie"
  | "victory"
  | "gameover"
  | "ui"
  | "boss_warn"
  | "enemy_shot"
  | "nova_ready"
  | "nova"
  | "meteor"
  | "combo";
