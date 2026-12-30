/** 锤锤地鼠核心常量（60 Hz 固定步进，单位：秒 / 米）。 */

export const TICK = 1 / 60;
export const ROUND_TIME = 60;
export const HEARTS = 3;

/** 九宫格地洞：3×3，格距 1.85 m，中心为原点，z+ 朝向镜头（前排）。 */
export const GRID = 3;
export const HOLES = 9;
export const SPACING = 1.85;

/** 木槌挥击：起手 → 命中 → 收锤，冷却；炸弹后的硬直。 */
export const SWING_IMPACT = 0.07;
export const SWING_TOTAL = 0.2;
export const SWING_CD = 0.3;
export const JAM_TIME = 0.9;

/** 地鼠出洞节奏（秒）。 */
export const FIRST_SPAWN = 0.75;
export const RISE_TIME = 0.16;
export const RETREAT_TIME = 0.14;
export const HIT_TIME = 0.34;
export const HELMET_RECOVER = 0.9;

/** 金地鼠奖励：命中 +3 秒。 */
export const GOLDEN_TIME = 3;

/** 星锤充能与狂热。 */
export const STAR_MAX = 12;
export const FRENZY_TIME = 6;
export const FRENZY_MULT = 2;

export const HITSTOP = { bonk: 0.055, clang: 0.095, golden: 0.07, bomb: 0.12 } as const;

export type MoleKind = "mole" | "golden" | "helmet" | "bomb";

export const SCORE = { mole: 100, helmetCrack: 50, helmet: 150, golden: 400 } as const;
export const STAR_GAIN = { mole: 1, helmetCrack: 1, helmet: 2, golden: 2 } as const;

/** 连击倍率：4 连 ×2、8 连 ×3、12 连 ×4。 */
export function comboMult(combo: number): number {
  return combo >= 12 ? 4 : combo >= 8 ? 3 : combo >= 4 ? 2 : 1;
}

export interface PhaseDef {
  id: string;
  name: string;
  nameEn: string;
  until: number;
  interval: [number, number];
  up: number;
  maxUp: number;
  weights: [MoleKind, number][];
}

/** 60 秒内的 4 个阶段：热身 → 地鼠出洞（双鼠 + 铁盔 + 炸弹）→ 越敲越凶 → 地鼠狂欢。 */
export const PHASES: PhaseDef[] = [
  { id: "1", name: "热身", nameEn: "WARM-UP", until: 15, interval: [0.95, 1.3], up: 1.75, maxUp: 1, weights: [["mole", 1]] },
  {
    id: "2",
    name: "地鼠出洞",
    nameEn: "THEY'RE HERE",
    until: 35,
    interval: [0.72, 1.04],
    up: 1.38,
    maxUp: 2,
    weights: [
      ["mole", 60],
      ["helmet", 14],
      ["bomb", 16],
      ["golden", 10],
    ],
  },
  {
    id: "3",
    name: "越敲越凶",
    nameEn: "FASTER",
    until: 50,
    interval: [0.54, 0.82],
    up: 1.12,
    maxUp: 3,
    weights: [
      ["mole", 54],
      ["helmet", 16],
      ["bomb", 18],
      ["golden", 12],
    ],
  },
  {
    id: "4",
    name: "地鼠狂欢",
    nameEn: "MOLE MAYHEM",
    until: 60,
    interval: [0.42, 0.66],
    up: 0.92,
    maxUp: 3,
    weights: [
      ["mole", 46],
      ["helmet", 16],
      ["bomb", 22],
      ["golden", 16],
    ],
  },
];

export function phaseAt(elapsed: number): number {
  for (let i = 0; i < PHASES.length; i++) if (elapsed < PHASES[i].until) return i;
  return PHASES.length - 1;
}

export function holeX(slot: number): number {
  return ((slot % GRID) - 1) * SPACING;
}

export function holeZ(slot: number): number {
  return (Math.floor(slot / GRID) - 1) * SPACING;
}

export function holePos(slot: number): { x: number; z: number } {
  return { x: holeX(slot), z: holeZ(slot) };
}
