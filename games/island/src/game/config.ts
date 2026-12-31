/** 荒岛英雄 · ISLAND HERO — 数值 / 世界布局 / 据点与道具定义。 */
import type { Difficulty, EnemyType, GunId, OutpostId, PerkId, PickupKind, SfxName, WeaponId } from "./types";

export const TICK = 1 / 60;
export const GRAVITY = 24;
export const WATER_LEVEL = 0;
export const WORLD_HALF = 180;

/** 玩家基础参数 */
export const PLAYER = {
  radius: 0.42,
  walkSpeed: 4.7,
  sprintSpeed: 7.2,
  crouchSpeed: 2.3,
  adsSpeedMul: 0.58,
  jumpSpeed: 7.3,
  eyeStand: 1.66,
  eyeCrouch: 1.02,
  heightStand: 1.78,
  heightCrouch: 1.12,
  maxHp: 100,
  medkitHeal: 45,
  startMedkits: 2,
  maxMedkits: 4,
  startFirebombs: 1,
  maxFirebombs: 3,
  firebombCapMax: 5,
  lookSens: 0.0022,
  tagRange: 62,
  tagDuration: 15,
  binocFov: 23,
  baseFov: 76,
  adsFovKick: 0,
  spawn: { x: 2, z: 104, yaw: 0 },
  reviveHp: 65,
  interactRange: 2.7,
  takedownRange: 2.25,
  meleeRange: 2.6,
  meleeDmg: 45,
  healCd: 0.85,
  /** 半蹲以上视为蹲伏 */
  crouchThreshold: 0.55,
} as const;

export interface WeaponDef {
  id: WeaponId;
  kind: "gun" | "throwable";
  dmg: number;
  headMul: number;
  pellets: number;
  auto: boolean;
  /** 射击间隔（秒） */
  interval: number;
  mag: number;
  reserveMax: number;
  reload: number;
  spreadHip: number;
  spreadAds: number;
  spreadMove: number;
  /** 每发俯仰后坐（度）与视觉枪口上跳 */
  recoil: number;
  kick: number;
  range: number;
  falloffStart: number;
  falloffEnd: number;
  falloffMin: number;
  /** 枪声惊动半径（米） */
  noise: number;
  adsFov: number;
  scope: boolean;
  sfx: SfxName;
  tracer: string;
  /** 第一人称视图位置：腰射 / 开镜 / 缩放；rot 为腰射姿态附加旋转（开镜时归零） */
  view: {
    hip: [number, number, number];
    ads: [number, number, number];
    scale: number;
    rot?: [number, number, number];
  };
}

export const WEAPON_ORDER: WeaponId[] = ["pistol", "rifle", "shotgun", "sniper", "molotov"];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: "pistol",
    kind: "gun",
    dmg: 34,
    headMul: 2.4,
    pellets: 1,
    auto: false,
    interval: 0.19,
    mag: 12,
    reserveMax: 72,
    reload: 1.2,
    spreadHip: 1.5,
    spreadAds: 0.45,
    spreadMove: 2.2,
    recoil: 1.7,
    kick: 0.55,
    range: 55,
    falloffStart: 22,
    falloffEnd: 42,
    falloffMin: 0.6,
    noise: 34,
    adsFov: 55,
    scope: false,
    sfx: "pistol_fire",
    tracer: "#ffe08a",
    view: { hip: [0, 0, 0], ads: [-0.27, 0.05, -0.22], scale: 1 },
  },
  rifle: {
    id: "rifle",
    kind: "gun",
    dmg: 27,
    headMul: 2.0,
    pellets: 1,
    auto: true,
    interval: 0.095,
    mag: 30,
    reserveMax: 150,
    reload: 1.85,
    spreadHip: 2.1,
    spreadAds: 0.7,
    spreadMove: 3.0,
    recoil: 1.0,
    kick: 0.42,
    range: 95,
    falloffStart: 48,
    falloffEnd: 80,
    falloffMin: 0.55,
    noise: 60,
    adsFov: 48,
    scope: false,
    sfx: "rifle_fire",
    tracer: "#ffd27a",
    view: { hip: [0, 0, 0], ads: [-0.33, 0.09, -0.02], scale: 1 },
  },
  shotgun: {
    id: "shotgun",
    kind: "gun",
    dmg: 15,
    headMul: 1.5,
    pellets: 8,
    auto: false,
    interval: 0.72,
    mag: 6,
    reserveMax: 30,
    reload: 2.1,
    spreadHip: 5.2,
    spreadAds: 4.0,
    spreadMove: 5.5,
    recoil: 5.0,
    kick: 1.35,
    range: 28,
    falloffStart: 9,
    falloffEnd: 22,
    falloffMin: 0.28,
    noise: 48,
    adsFov: 62,
    scope: false,
    sfx: "shotgun_fire",
    tracer: "#ffc46b",
    view: { hip: [0, 0, 0], ads: [-0.25, 0.20, -0.16], scale: 1 },
  },
  sniper: {
    id: "sniper",
    kind: "gun",
    dmg: 125,
    headMul: 1.6,
    pellets: 1,
    auto: false,
    interval: 1.25,
    mag: 5,
    reserveMax: 25,
    reload: 2.3,
    spreadHip: 4.5,
    spreadAds: 0.03,
    spreadMove: 6.0,
    recoil: 5.5,
    kick: 1.5,
    range: 240,
    falloffStart: 200,
    falloffEnd: 260,
    falloffMin: 0.8,
    noise: 90,
    adsFov: 20,
    scope: true,
    sfx: "sniper_fire",
    tracer: "#fff0c2",
    view: { hip: [0, 0, 0], ads: [-0.32, 0.20, -0.20], scale: 1 },
  },
  molotov: {
    id: "molotov",
    kind: "throwable",
    dmg: 34,
    headMul: 1,
    pellets: 1,
    auto: false,
    interval: 0.8,
    mag: 1,
    reserveMax: 0,
    reload: 0.5,
    spreadHip: 0,
    spreadAds: 0,
    spreadMove: 0,
    recoil: 0,
    kick: 0.3,
    range: 0,
    falloffStart: 0,
    falloffEnd: 0,
    falloffMin: 0,
    noise: 14,
    adsFov: 74,
    scope: false,
    sfx: "molotov_throw",
    tracer: "#ff9b3d",
    view: { hip: [0, 0, 0], ads: [0, 0, 0], scale: 1 },
  },
};

/** 武器解锁：cove 解放给霰弹枪，lighthouse 给狙击枪，sawmill 提升燃烧瓶容量 */
export const WEAPON_UNLOCK: Partial<Record<OutpostId, GunId>> = {
  cove: "shotgun",
  lighthouse: "sniper",
};

export interface EnemyDef {
  hp: number;
  /** 身体高度（米） */
  height: number;
  bodyR: number;
  bodyY: number;
  headR: number;
  headY: number;
  patrolSpeed: number;
  runSpeed: number;
  sight: number;
  /** 视野角（度） */
  fov: number;
  dmg: number;
  pellets: number;
  burst: number;
  burstGap: number;
  fireGap: number;
  aimTime: number;
  /** 散布（度） */
  accuracy: number;
  range: number;
  score: number;
  headBonus: number;
  stealthScore: number;
  radius: number;
  sfx: SfxName;
  /** 模型缩放（相对 1.78m 基准） */
  scale: number;
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  militia: {
    hp: 60,
    height: 1.78,
    bodyR: 0.42,
    bodyY: 0.95,
    headR: 0.23,
    headY: 1.62,
    patrolSpeed: 1.7,
    runSpeed: 4.3,
    sight: 30,
    fov: 105,
    dmg: 8,
    pellets: 1,
    burst: 3,
    burstGap: 0.12,
    fireGap: 1.55,
    aimTime: 0.35,
    accuracy: 3.3,
    range: 55,
    score: 100,
    headBonus: 40,
    stealthScore: 150,
    radius: 0.42,
    sfx: "enemy_shot",
    scale: 1,
  },
  heavy: {
    hp: 170,
    height: 1.98,
    bodyR: 0.58,
    bodyY: 1.05,
    headR: 0.26,
    headY: 1.8,
    patrolSpeed: 1.35,
    runSpeed: 3.1,
    sight: 24,
    fov: 100,
    dmg: 10,
    pellets: 6,
    burst: 1,
    burstGap: 0.1,
    fireGap: 2.5,
    aimTime: 0.5,
    accuracy: 5.5,
    range: 24,
    score: 220,
    headBonus: 60,
    stealthScore: 300,
    radius: 0.52,
    sfx: "enemy_shot",
    scale: 1.06,
  },
  sniper: {
    hp: 55,
    height: 1.78,
    bodyR: 0.42,
    bodyY: 0.95,
    headR: 0.23,
    headY: 1.62,
    patrolSpeed: 0,
    runSpeed: 0,
    sight: 62,
    fov: 360,
    dmg: 32,
    pellets: 1,
    burst: 1,
    burstGap: 0.1,
    fireGap: 2.7,
    aimTime: 1.35,
    accuracy: 0.5,
    range: 110,
    score: 160,
    headBonus: 60,
    stealthScore: 220,
    radius: 0.42,
    sfx: "enemy_sniper",
    scale: 1,
  },
  boss: {
    hp: 780,
    height: 2.45,
    bodyR: 0.78,
    bodyY: 1.35,
    headR: 0.36,
    headY: 2.18,
    patrolSpeed: 0,
    runSpeed: 2.65,
    sight: 48,
    fov: 140,
    dmg: 8,
    pellets: 1,
    burst: 9,
    burstGap: 0.085,
    fireGap: 1.7,
    aimTime: 0.4,
    accuracy: 3.8,
    range: 60,
    score: 800,
    headBonus: 0,
    stealthScore: 800,
    radius: 0.72,
    sfx: "enemy_shot",
    scale: 1.32,
  },
};

export interface DifficultyDef {
  dmgMul: number;
  sightMul: number;
  hpMul: number;
  awarenessMul: number;
  scoreMul: number;
  medkits: number;
  firebombs: number;
}

export const DIFFICULTY_ORDER: Difficulty[] = ["easy", "veteran", "maniac"];

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  easy: { dmgMul: 0.6, sightMul: 0.8, hpMul: 0.85, awarenessMul: 0.75, scoreMul: 1, medkits: 3, firebombs: 2 },
  veteran: { dmgMul: 1, sightMul: 1, hpMul: 1, awarenessMul: 1, scoreMul: 1.25, medkits: 2, firebombs: 1 },
  maniac: { dmgMul: 1.45, sightMul: 1.15, hpMul: 1.2, awarenessMul: 1.3, scoreMul: 1.6, medkits: 1, firebombs: 1 },
};

export const PERK_ORDER: PerkId[] = [
  "marksman",
  "steady",
  "ghost",
  "suppressor",
  "scavenger",
  "pyromaniac",
  "medic",
  "eagle",
  "armor",
];

export const PERK_ICON: Record<PerkId, string> = {
  marksman: "◎",
  steady: "≡",
  ghost: "◌",
  suppressor: "⌇",
  scavenger: "▤",
  pyromaniac: "▲",
  medic: "✚",
  eagle: "◉",
  armor: "⬢",
};

/** 升到 level 级所需的累计经验（level 1 → 0；1→2 需要 300，之后每级 +200） */
export function xpTotalForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return 300 * n + 100 * n * (n - 1);
}

/** 根据累计经验计算当前等级 */
export function levelForXp(xp: number): number {
  let level = 1;
  while (level < 30 && xp >= xpTotalForLevel(level + 1)) level++;
  return level;
}


export const RANK_TABLE: { id: "S" | "A" | "B" | "C"; min: number }[] = [
  { id: "S", min: 12500 },
  { id: "A", min: 9500 },
  { id: "B", min: 6200 },
  { id: "C", min: 0 },
];

export function rankFor(score: number): "S" | "A" | "B" | "C" {
  for (const r of RANK_TABLE) if (score >= r.min) return r.id;
  return "C";
}

/* ------------------------------------------------------------------ */
/* 世界布局                                                             */
/* ------------------------------------------------------------------ */

export interface PadDef {
  x: number;
  z: number;
  /** 地形平整半径 */
  r: number;
  /** 泥土清理区半径（不长草、无植被） */
  clearR?: number;
}

export const PADS: Record<"spawn" | OutpostId, PadDef> = {
  spawn: { x: 2, z: 104, r: 9, clearR: 5 },
  cove: { x: 56, z: 42, r: 17, clearR: 13.5 },
  sawmill: { x: -60, z: 22, r: 17, clearR: 11.5 },
  lighthouse: { x: -24, z: -66, r: 15, clearR: 11.5 },
  keep: { x: 46, z: -50, r: 22, clearR: 14.5 },
};

export const PAD_LIST: PadDef[] = Object.values(PADS);

/** 山丘（高斯叠加）：灯塔山、要塞山、中央山脊、西侧坡、东侧缓丘 */
export const HILLS: { x: number; z: number; amp: number; sigma: number }[] = [
  { x: -24, z: -68, amp: 12.5, sigma: 25 },
  { x: 46, z: -52, amp: 10.5, sigma: 23 },
  { x: 0, z: -18, amp: 7, sigma: 40 },
  { x: -70, z: -20, amp: 4, sigma: 30 },
  { x: 70, z: 0, amp: 3, sigma: 28 },
];

export const PATH_LINES: [number, number][][] = [
  [
    [2, 104],
    [2, 86],
    [30, 66],
    [56, 50],
  ],
  [
    [2, 86],
    [-30, 62],
    [-52, 36],
    [-60, 26],
  ],
  [
    [2, 86],
    [0, 40],
    [-10, -20],
    [-22, -48],
    [-24, -62],
  ],
  [
    [0, 40],
    [28, 4],
    [44, -26],
    [46, -44],
  ],
  [
    [-10, -20],
    [-20, -40],
  ],
];

export const WIND = { x: 0.82, z: 0.57 };

export interface PropSpec {
  kind: "hut" | "tower" | "lighthouse" | "wall" | "crate" | "barrel" | "fence" | "tent" | "campfire" | "torch" | "dock" | "gate";
  x: number;
  z: number;
  rot?: number;
  /** 小屋宽 / 深；墙 / 栅栏长度 */
  w?: number;
  d?: number;
  /** 塔高 / 小屋高 / 墙高 */
  h?: number;
  len?: number;
}

export interface EnemySpawn {
  type: EnemyType;
  x: number;
  z: number;
  yaw: number;
  patrol?: [number, number][];
  /** 站在瞭望塔上：值为塔高（离地） */
  towerH?: number;
}

export interface OutpostDef {
  id: OutpostId;
  x: number;
  z: number;
  radius: number;
  flag: { x: number; z: number };
  alarm: { x: number; z: number };
  reinforce: { x: number; z: number };
  towerH: number;
  reward?: GunId | "firebombs";
  enemies: EnemySpawn[];
  props: PropSpec[];
  pickups: { kind: PickupKind; x: number; z: number }[];
  tallGrass: { x: number; z: number; r: number }[];
  boss?: boolean;
}

export const OUTPOST_ORDER: OutpostId[] = ["cove", "sawmill", "lighthouse", "keep"];

export const OUTPOSTS: Record<OutpostId, OutpostDef> = {
  cove: {
    id: "cove",
    x: 56,
    z: 42,
    radius: 30,
    flag: { x: 57, z: 42 },
    alarm: { x: 52, z: 38 },
    reinforce: { x: 73, z: 51 },
    towerH: 4.2,
    reward: "shotgun",
    enemies: [
      { type: "militia", x: 47, z: 41, yaw: 0.6, patrol: [[47, 41], [57, 34], [65, 39], [56, 48]] },
      { type: "militia", x: 62, z: 47, yaw: 0.2, patrol: [[62, 47], [68, 40], [60, 33]] },
      { type: "militia", x: 54, z: 33, yaw: 1.6, patrol: [[54, 33], [64, 34], [50, 36]] },
      { type: "militia", x: 66, z: 39, yaw: 2.4 },
      { type: "militia", x: 52, z: 49, yaw: -1.1, patrol: [[52, 49], [58, 53]] },
      { type: "heavy", x: 59, z: 42, yaw: 1.2, patrol: [[59, 42], [50, 44], [64, 47]] },
    ],
    props: [
      { kind: "hut", x: 48, z: 36, rot: 0.05, w: 4.2, d: 3.4 },
      { kind: "hut", x: 63, z: 37, rot: -0.35, w: 4.6, d: 3.6 },
      { kind: "hut", x: 61, z: 49, rot: 0.2, w: 3.8, d: 3.2 },
      { kind: "tower", x: 68, z: 43, rot: 0.6, h: 4.2 },
      { kind: "crate", x: 52, z: 40.4, rot: 0.3 },
      { kind: "crate", x: 53.3, z: 40.9, rot: -0.2 },
      { kind: "crate", x: 59.5, z: 42.8, rot: 0.5 },
      { kind: "barrel", x: 50, z: 44.2 },
      { kind: "barrel", x: 51.2, z: 45.1 },
      { kind: "barrel", x: 64.2, z: 44.6 },
      { kind: "barrel", x: 44.6, z: 39.2 },
      { kind: "fence", x: 45, z: 32, rot: 0.15, len: 7 },
      { kind: "fence", x: 66, z: 52, rot: -0.4, len: 6 },
      { kind: "tent", x: 54, z: 34.2, rot: 0.2 },
      { kind: "campfire", x: 58, z: 39.6 },
      { kind: "torch", x: 54.5, z: 38.5 },
      { kind: "torch", x: 60.5, z: 45.5 },
    ],
    pickups: [
      { kind: "chest", x: 45.8, z: 34.2 },
      { kind: "chest", x: 67.4, z: 46.6 },
      { kind: "ammo", x: 58.4, z: 43.6 },
      { kind: "med", x: 63.4, z: 50.4 },
    ],
    tallGrass: [
      { x: 42, z: 44.5, r: 7 },
      { x: 69, z: 35, r: 6 },
      { x: 62, z: 57, r: 7 },
      { x: 48, z: 55, r: 6 },
    ],
  },
  sawmill: {
    id: "sawmill",
    x: -60,
    z: 22,
    radius: 30,
    flag: { x: -60, z: 23 },
    alarm: { x: -64, z: 21 },
    reinforce: { x: -46, z: 33 },
    towerH: 4.2,
    reward: "firebombs",
    enemies: [
      { type: "militia", x: -56, z: 21, yaw: 1.2, patrol: [[-56, 21], [-48, 24], [-52, 30], [-61, 30]] },
      { type: "militia", x: -64, z: 24, yaw: -1.4, patrol: [[-64, 24], [-70, 18], [-62, 15], [-54, 20]] },
      { type: "militia", x: -52, z: 19, yaw: -2.0, patrol: [[-52, 19], [-58, 14], [-66, 15]] },
      { type: "militia", x: -57, z: 29, yaw: 0.3, patrol: [[-57, 29], [-63, 32]] },
      { type: "militia", x: -68, z: 20, yaw: 1.2 },
      { type: "militia", x: -50, z: 27, yaw: 2.4, patrol: [[-50, 27], [-46, 22]] },
      { type: "heavy", x: -60, z: 20, yaw: 0.2, patrol: [[-60, 20], [-53, 24], [-65, 27]] },
      { type: "sniper", x: -68, z: 26, yaw: 0.8, towerH: 4.2 },
    ],
    props: [
      { kind: "hut", x: -66, z: 17, rot: 0.1, w: 5.0, d: 3.6 },
      { kind: "hut", x: -53, z: 18, rot: -0.3, w: 3.8, d: 3.2 },
      { kind: "hut", x: -63, z: 28.5, rot: 0.15, w: 4.4, d: 3.4 },
      { kind: "tower", x: -68, z: 26, rot: 0.4, h: 4.2 },
      { kind: "crate", x: -58, z: 24.2, rot: 0.2 },
      { kind: "crate", x: -57, z: 25.4, rot: -0.3 },
      { kind: "crate", x: -66, z: 22.6, rot: 0.6 },
      { kind: "crate", x: -55.5, z: 20.6, rot: 0.1 },
      { kind: "barrel", x: -61, z: 25.2 },
      { kind: "barrel", x: -62.2, z: 26.1 },
      { kind: "barrel", x: -52, z: 23.2 },
      { kind: "barrel", x: -66.6, z: 20.2 },
      { kind: "fence", x: -50, z: 28, rot: 1.2, len: 6 },
      { kind: "fence", x: -70, z: 20, rot: 0.9, len: 6 },
      { kind: "tent", x: -57, z: 31.5, rot: 0.4 },
      { kind: "campfire", x: -59, z: 27.2 },
      { kind: "torch", x: -55.5, z: 22.5 },
      { kind: "torch", x: -64.5, z: 24.5 },
    ],
    pickups: [
      { kind: "chest", x: -67.6, z: 18.6 },
      { kind: "chest", x: -60.6, z: 30.6 },
      { kind: "ammo", x: -57.4, z: 22.6 },
      { kind: "med", x: -51, z: 22.2 },
    ],
    tallGrass: [
      { x: -48, z: 24, r: 6 },
      { x: -70, z: 30, r: 7 },
      { x: -55, z: 11, r: 6 },
    ],
  },
  lighthouse: {
    id: "lighthouse",
    x: -24,
    z: -66,
    radius: 30,
    flag: { x: -24, z: -66 },
    alarm: { x: -21, z: -64 },
    reinforce: { x: -16, z: -56 },
    towerH: 4.2,
    reward: "sniper",
    enemies: [
      { type: "militia", x: -20, z: -64, yaw: 1.4, patrol: [[-20, -64], [-12, -66], [-16, -72], [-24, -74]] },
      { type: "militia", x: -27, z: -66, yaw: -1.8, patrol: [[-27, -66], [-34, -68], [-30, -58], [-22, -60]] },
      { type: "militia", x: -18, z: -70, yaw: 0.2, patrol: [[-18, -70], [-26, -72], [-20, -62]] },
      { type: "militia", x: -30, z: -60, yaw: 2.8, patrol: [[-30, -60], [-24, -58], [-16, -62]] },
      { type: "militia", x: -27, z: -72, yaw: 2.0 },
      { type: "militia", x: -13, z: -68, yaw: -2.2, patrol: [[-13, -68], [-17, -74], [-24, -76]] },
      { type: "militia", x: -22, z: -58, yaw: 0.9, patrol: [[-22, -58], [-30, -56]] },
      { type: "heavy", x: -25, z: -63, yaw: 1.0, patrol: [[-25, -63], [-31, -68], [-18, -66]] },
      { type: "heavy", x: -19, z: -67, yaw: -0.6, patrol: [[-19, -67], [-26, -70]] },
      { type: "sniper", x: -31, z: -61, yaw: 0.6, towerH: 4.2 },
    ],
    props: [
      { kind: "lighthouse", x: -29, z: -71, rot: 0, h: 13 },
      { kind: "hut", x: -19, z: -62, rot: 0.4, w: 4.0, d: 3.2 },
      { kind: "tower", x: -31, z: -61, rot: -0.3, h: 4.2 },
      { kind: "crate", x: -24, z: -62.4, rot: 0.2 },
      { kind: "crate", x: -23, z: -63.5, rot: -0.4 },
      { kind: "crate", x: -17, z: -68.4, rot: 0.3 },
      { kind: "barrel", x: -27, z: -64.2 },
      { kind: "barrel", x: -28.1, z: -65.1 },
      { kind: "barrel", x: -20, z: -68.8 },
      { kind: "barrel", x: -16.4, z: -64.4 },
      { kind: "fence", x: -14, z: -60.4, rot: 0.8, len: 6 },
      { kind: "fence", x: -34, z: -66.5, rot: 1.1, len: 6 },
      { kind: "tent", x: -21, z: -70.6, rot: -0.2 },
      { kind: "campfire", x: -25.2, z: -68.2 },
      { kind: "torch", x: -22, z: -65 },
      { kind: "torch", x: -27, z: -67 },
    ],
    pickups: [
      { kind: "chest", x: -31.6, z: -72.8 },
      { kind: "chest", x: -17.4, z: -59.8 },
      { kind: "ammo", x: -25.2, z: -65.4 },
      { kind: "med", x: -20.6, z: -69.6 },
    ],
    tallGrass: [
      { x: -12, z: -66, r: 5 },
      { x: -36, z: -74, r: 5 },
      { x: -24, z: -52, r: 5 },
    ],
  },
  keep: {
    id: "keep",
    x: 46,
    z: -50,
    radius: 34,
    flag: { x: 46, z: -50 },
    alarm: { x: 36, z: -38 },
    reinforce: { x: 46, z: -29 },
    towerH: 4.2,
    boss: true,
    enemies: [
      { type: "militia", x: 41, z: -42, yaw: 2.2, patrol: [[41, -42], [52, -42], [52, -48], [40, -48]] },
      { type: "militia", x: 53, z: -46, yaw: -1.6, patrol: [[53, -46], [38, -46]] },
      { type: "militia", x: 39, z: -52, yaw: 0.4, patrol: [[39, -52], [53, -52]] },
      { type: "militia", x: 50, z: -59, yaw: 3.0, patrol: [[50, -59], [42, -59]] },
      { type: "heavy", x: 43, z: -44, yaw: 1.9, patrol: [[43, -44], [50, -44]] },
      { type: "heavy", x: 52, z: -56, yaw: -0.4, patrol: [[52, -56], [41, -57]] },
      { type: "boss", x: 46, z: -55, yaw: 0 },
    ],
    props: [
      // 栅栏围墙（南侧留 5.6m 大门）
      { kind: "wall", x: 37.4, z: -36, rot: 0, len: 8.8, h: 3.2 },
      { kind: "wall", x: 54.6, z: -36, rot: 0, len: 8.8, h: 3.2 },
      { kind: "wall", x: 59, z: -50, rot: Math.PI / 2, len: 28, h: 3.2 },
      { kind: "wall", x: 33, z: -50, rot: Math.PI / 2, len: 28, h: 3.2 },
      { kind: "wall", x: 46, z: -64, rot: 0, len: 26.8, h: 3.2 },
      { kind: "gate", x: 46, z: -36, rot: 0 },
      { kind: "hut", x: 46, z: -59, rot: 0, w: 8.2, d: 4.6, h: 3.6 },
      { kind: "hut", x: 37.2, z: -42, rot: 0.3, w: 3.6, d: 3.0 },
      { kind: "hut", x: 54.8, z: -42, rot: -0.3, w: 3.6, d: 3.0 },
      { kind: "crate", x: 41, z: -48, rot: 0.2 },
      { kind: "crate", x: 51, z: -54, rot: -0.3 },
      { kind: "crate", x: 38, z: -56, rot: 0.5 },
      { kind: "barrel", x: 43.5, z: -52 },
      { kind: "barrel", x: 44.6, z: -51.2 },
      { kind: "barrel", x: 49.5, z: -55 },
      { kind: "barrel", x: 48.4, z: -56 },
      { kind: "barrel", x: 36.2, z: -50 },
      { kind: "barrel", x: 55.8, z: -48 },
      { kind: "barrel", x: 42.8, z: -37.8 },
      { kind: "barrel", x: 49.2, z: -37.8 },
      { kind: "torch", x: 43.4, z: -35.4 },
      { kind: "torch", x: 48.6, z: -35.4 },
      { kind: "torch", x: 35.5, z: -62 },
      { kind: "torch", x: 56.5, z: -62 },
      { kind: "campfire", x: 46, z: -48.2 },
    ],
    pickups: [
      { kind: "chest", x: 35.4, z: -61.6 },
      { kind: "chest", x: 57, z: -61 },
      { kind: "ammo", x: 46, z: -61.2 },
      { kind: "med", x: 34.2, z: -38.6 },
    ],
    tallGrass: [
      { x: 51, z: -31.5, r: 6 },
      { x: 39, z: -31.5, r: 6 },
      { x: 63, z: -50, r: 5 },
    ],
  },
};

/** 额外的大草丛（沿路潜行） */
export const EXTRA_TALL_GRASS: { x: number; z: number; r: number }[] = [
  { x: -8, z: 62, r: 6 },
  { x: 20, z: 54, r: 6 },
  { x: -24, z: 40, r: 6 },
  { x: 16, z: 14, r: 6 },
  { x: -20, z: -30, r: 6 },
  { x: 22, z: -18, r: 6 },
  { x: 6, z: -2, r: 5 },
];

/** 初始弹药 / 道具 */
export const START_AMMO: Record<WeaponId, { ammo: number; reserve: number }> = {
  pistol: { ammo: 12, reserve: 48 },
  rifle: { ammo: 30, reserve: 90 },
  shotgun: { ammo: 6, reserve: 12 },
  sniper: { ammo: 5, reserve: 10 },
  molotov: { ammo: 0, reserve: 0 },
};

/** 击杀 / 事件经验 */
export const XP = {
  chest: 120,
  outpost: 500,
  silentBonus: 500,
  headshotBonus: 40,
  bossKill: 800,
} as const;

export const FIRE = {
  cell: 2.4,
  n: 150,
  minX: -180,
  minZ: -180,
  burnTime: 5.5,
  spreadMin: 0.5,
  spreadMax: 0.85,
  maxActive: 420,
  dps: 26,
  molotovRadius: 3.4,
  molotovDmg: 34,
  explosionRadius: 8,
  explosionDmg: 130,
  explosionFireRadius: 2.6,
} as const;

/** 各据点的警报箱位置（要塞有两个） */
export const ALARM_BOXES: { outpost: OutpostId; x: number; z: number }[] = [
  ...OUTPOST_ORDER.map((id) => ({ outpost: id, x: OUTPOSTS[id].alarm.x, z: OUTPOSTS[id].alarm.z })),
  { outpost: "keep", x: 56, z: -38 },
];
