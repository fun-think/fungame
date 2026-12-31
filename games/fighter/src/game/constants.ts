/** 焰雷对决 · 数值与静态配置（引擎、AI、UI 共用） */
import type { Difficulty, FighterId, InputFrame, MoveDef, MoveId } from "./types";

export const FPS = 60;
export const DT = 1 / FPS;
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const STAGE_LIMIT = 5.3;
export const PUSHBOX = 0.7;
export const GRAVITY = 26;
export const SUPER_FREEZE_FRAMES = 54;
export const SUPER_COST = 100;
export const SPECIAL_COST = 25;
export const METER_START = 32;
export const MAX_HP = 100;

export const INPUT_EMPTY: InputFrame = {
  left: false,
  right: false,
  up: false,
  down: false,
  guard: false,
  light: false,
  heavy: false,
  kick: false,
  special: false,
  uppercut: false,
  super: false,
};

export function emptyInput(): InputFrame {
  return { ...INPUT_EMPTY };
}

export interface FighterDef {
  id: FighterId;
  element: "fire" | "thunder";
  height: number;
  power: number;
  walkF: number;
  walkB: number;
  jumpV: number;
  jumpVX: number;
  dashDist: number;
  fireballSpeed: number;
  fireballColor: string;
  accent: string;
  accent2: string;
  glow: string;
  stats: { power: number; speed: number; qi: number; defense: number };
}

export const FIGHTERS: Record<FighterId, FighterDef> = {
  yan: {
    id: "yan",
    element: "fire",
    height: 1.84,
    power: 1.06,
    walkF: 2.95,
    walkB: 2.25,
    jumpV: 8.7,
    jumpVX: 2.65,
    dashDist: 1.75,
    fireballSpeed: 10.6,
    fireballColor: "#ff7a1a",
    accent: "#ff5a1f",
    accent2: "#ffb23e",
    glow: "#ff8a2b",
    stats: { power: 5, speed: 3, qi: 4, defense: 4 },
  },
  lei: {
    id: "lei",
    element: "thunder",
    height: 1.76,
    power: 0.97,
    walkF: 3.25,
    walkB: 2.5,
    jumpV: 9.2,
    jumpVX: 2.95,
    dashDist: 1.95,
    fireballSpeed: 11.9,
    fireballColor: "#38d9ff",
    accent: "#2ea8ff",
    accent2: "#ffe066",
    glow: "#4fe3ff",
    stats: { power: 3, speed: 5, qi: 5, defense: 3 },
  },
};

/** 难度附加分（难度文案见 i18n.ts 的 difficulty.*） */
export const DIFFICULTY_LABEL: Record<Difficulty, { bonus: number }> = {
  rookie: { bonus: 0 },
  fighter: { bonus: 600 },
  master: { bonus: 1500 },
};

export const DIFFICULTY_ORDER: Difficulty[] = ["rookie", "fighter", "master"];

export const MOVES: Record<MoveId, MoveDef> = {
  jab: {
    id: "jab", startup: 4, active: 3, recovery: 9,
    damage: 4, hitstun: 15, blockstun: 8, range: 1.0, hitLow: 0.78, hitHigh: 1.62,
    pushX: 2.2, level: "mid", meterGain: 5, meterCost: 0, hitstop: 4, light: true, cancelable: true,
  },
  lowJab: {
    id: "lowJab", startup: 4, active: 3, recovery: 9,
    damage: 3, hitstun: 13, blockstun: 8, range: 0.92, hitLow: 0, hitHigh: 0.74,
    pushX: 1.6, level: "low", meterGain: 4, meterCost: 0, hitstop: 3, light: true, cancelable: true,
  },
  kick: {
    id: "kick", startup: 8, active: 4, recovery: 16,
    damage: 8, hitstun: 19, blockstun: 10, range: 1.17, hitLow: 0.35, hitHigh: 1.72,
    pushX: 4.2, level: "mid", meterGain: 7, meterCost: 0, hitstop: 6, cancelable: true, bonus: { lei: 1 },
  },
  heavy: {
    id: "heavy", startup: 10, active: 4, recovery: 20,
    damage: 11, hitstun: 23, blockstun: 13, range: 1.03, hitLow: 0.62, hitHigh: 1.68,
    pushX: 5.2, level: "mid", meterGain: 9, meterCost: 0, hitstop: 8, cancelable: true, bonus: { yan: 1 },
  },
  launcher: {
    id: "launcher", startup: 8, active: 5, recovery: 23,
    damage: 9, hitstun: 28, blockstun: 12, range: 0.97, hitLow: 0, hitHigh: 2.05,
    pushX: 1.4, launchY: 8.2, level: "mid", meterGain: 8, meterCost: 0, hitstop: 8, cancelable: true,
  },
  sweep: {
    id: "sweep", startup: 9, active: 4, recovery: 22,
    damage: 7, hitstun: 18, blockstun: 11, range: 1.1, hitLow: 0, hitHigh: 0.6,
    pushX: 4.0, knockdown: true, level: "low", meterGain: 7, meterCost: 0, hitstop: 7,
  },
  airKick: {
    id: "airKick", startup: 5, active: 9, recovery: 6,
    damage: 8, hitstun: 18, blockstun: 11, range: 0.96, hitLow: -0.2, hitHigh: 1.75,
    pushX: 3.4, level: "overhead", meterGain: 7, meterCost: 0, hitstop: 6, air: true,
  },
  fireball: {
    id: "fireball", startup: 13, active: 0, recovery: 26,
    damage: 10, hitstun: 21, blockstun: 15, range: 0, hitLow: 0, hitHigh: 0,
    pushX: 3.6, level: "mid", meterGain: 4, meterCost: SPECIAL_COST, hitstop: 7, bonus: { yan: 1 },
  },
  uppercut: {
    id: "uppercut", startup: 5, active: 7, recovery: 22,
    damage: 13, hitstun: 30, blockstun: 16, range: 1.04, hitLow: 0, hitHigh: 2.8,
    pushX: 3.4, launchY: 9.2, knockdown: true, level: "mid", meterGain: 4, meterCost: SPECIAL_COST, hitstop: 10,
  },
  super: {
    id: "super", startup: 10, active: 0, recovery: 30,
    damage: 38, hitstun: 34, blockstun: 18, range: 2.2, hitLow: 0.2, hitHigh: 1.9,
    pushX: 6.5, knockdown: true, level: "mid", meterGain: 0, meterCost: SUPER_COST, hitstop: 12,
  },
};

export const SUPER_HITS = 7;
export const SUPER_INTERMEDIATE_DMG = 4;
export const SUPER_FINISHER_DMG = 14;
export const SUPER_CHIP = 6;

/** 连段递减：第 n 次命中（从 1 开始）的伤害倍率 */
export function comboScale(hitsBefore: number): number {
  return Math.max(0.55, 1 - 0.15 * hitsBefore);
}

export interface AiPreset {
  /** 看到对手出招后做出防御/应对反应的概率 */
  react: number;
  /** 选择防御（而非硬吃/对拼）的概率 */
  block: number;
  /** 主动压进的倾向 */
  aggression: number;
  /** 命中后接续连段/必杀的概率 */
  combo: number;
  /** 远距离发波的概率权重 */
  special: number;
  /** 对空升龙的反应概率 */
  antiAir: number;
  /** 决策间隔（帧） */
  think: number;
  /** 两次主动进攻之间的间隔（帧） */
  gapMin: number;
  gapMax: number;
  /** 满气时释放超必杀的倾向 */
  superUse: number;
  /** 决定防御后愿意保持防御的帧数（高手会一直举盾到对手收招） */
  guardHold: number;
  /** 对手收招硬直时的惩罚概率 */
  punish: number;
  /** 面对举盾对手时的变招（下段 / 等待）倾向 */
  mixup: number;
}

export const AI_PRESETS: Record<Difficulty, AiPreset> = {
  rookie: { react: 0.2, block: 0.38, aggression: 0.42, combo: 0.1, special: 0.17, antiAir: 0.1, think: 24, gapMin: 44, gapMax: 84, superUse: 0.35, guardHold: 10, punish: 0.16, mixup: 0.15 },
  fighter: { react: 0.58, block: 0.68, aggression: 0.62, combo: 0.46, special: 0.32, antiAir: 0.38, think: 11, gapMin: 22, gapMax: 42, superUse: 0.75, guardHold: 20, punish: 0.64, mixup: 0.36 },
  master: { react: 0.96, block: 0.95, aggression: 0.88, combo: 0.94, special: 0.48, antiAir: 0.85, think: 5, gapMin: 7, gapMax: 16, superUse: 0.99, guardHold: 32, punish: 0.98, mixup: 0.72 },
};
