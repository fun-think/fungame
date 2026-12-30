/** 玩法数值配置：玩家 / 3 把武器（稀有度 + 词缀）/ 8 种敌人（含 3 Boss）/ 三层 / 房间与波次 / 12 枚芯片 / 事件 / 难度 / 元进度。 */
import type { BossType, ChipId, EnemyType, EventId, Rarity, RoomType, WeaponAffixId, WeaponId } from "./types";

export const PLAYER = {
  maxHp: 100,
  radius: 0.38,
  height: 1.8,
  eye: 1.62,
  speed: 5.2,
  adsSpeed: 3.1,
  accel: 46,
  friction: 14,
  jumpVel: 6.2,
  gravity: 22,
  dashSpeed: 13.5,
  dashTime: 0.16,
  dashCd: 1.1,
  dashInvuln: 0.24,
  hitInvuln: 0.45,
  knockback: 4.2,
} as const;

export interface WeaponViewDef {
  /** 第一人称视图模型缩放 / 腰射位置 / 开镜位置 / 模型绕 Y 修正（让枪口指向 -Z） */
  scale: number;
  base: [number, number, number];
  ads: [number, number, number];
  yaw: number;
  /** 相机本地坐标下的枪口偏移 [前, 右, 上]（腰射 / 开镜） */
  muzzleHip: [number, number, number];
  muzzleAds: [number, number, number];
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  nameEn: string;
  glyph: string;
  blurb: string;
  damage: number;
  headMult: number;
  fireInterval: number;
  magSize: number;
  reserveStart: number;
  reserveMax: number;
  reloadTime: number;
  pellets: number;
  /** 穿透的额外敌人数量（0 = 不穿透） */
  pierce: number;
  spreadHip: number;
  spreadAds: number;
  bloomPerShot: number;
  bloomMax: number;
  bloomRecover: number;
  recoilPitch: number;
  recoilYaw: number;
  hipFov: number;
  adsFov: number;
  tpsFov: number;
  tpsAdsFov: number;
  range: number;
  tracerColor: number;
  view: WeaponViewDef;
}

export const WEAPON_ORDER: WeaponId[] = ["pulse_rifle", "scatter_shotgun", "rail_sniper"];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse_rifle: {
    id: "pulse_rifle",
    name: "脉冲步枪",
    nameEn: "Pulse Rifle",
    glyph: "⌁",
    blurb: "均衡连发 · 30 发弹匣 · 全距离稳定",
    damage: 24,
    headMult: 2,
    fireInterval: 0.1,
    magSize: 30,
    reserveStart: 120,
    reserveMax: 180,
    reloadTime: 1.45,
    pellets: 1,
    pierce: 0,
    spreadHip: 0.012,
    spreadAds: 0.0035,
    bloomPerShot: 0.0038,
    bloomMax: 0.016,
    bloomRecover: 0.045,
    recoilPitch: 0.0085,
    recoilYaw: 0.0035,
    hipFov: 74,
    adsFov: 46,
    tpsFov: 70,
    tpsAdsFov: 48,
    range: 80,
    tracerColor: 0x8ff6ff,
    view: { scale: 0.44, base: [0.17, -0.268, -0.6], ads: [0, -0.19, -0.5], yaw: Math.PI / 2, muzzleHip: [0.79, 0.17, -0.17], muzzleAds: [0.68, 0, -0.09] },
  },
  scatter_shotgun: {
    id: "scatter_shotgun",
    name: "散射霰弹枪",
    nameEn: "Scatter Shotgun",
    glyph: "✸",
    blurb: "8 颗弹丸 · 贴近爆发 · 6 发泵动",
    damage: 10,
    headMult: 1.5,
    fireInterval: 0.72,
    magSize: 6,
    reserveStart: 24,
    reserveMax: 42,
    reloadTime: 1.9,
    pellets: 8,
    pierce: 0,
    spreadHip: 0.075,
    spreadAds: 0.05,
    bloomPerShot: 0.004,
    bloomMax: 0.012,
    bloomRecover: 0.05,
    recoilPitch: 0.034,
    recoilYaw: 0.009,
    hipFov: 74,
    adsFov: 60,
    tpsFov: 70,
    tpsAdsFov: 56,
    range: 26,
    tracerColor: 0xffc46b,
    view: { scale: 0.38, base: [0.24, -0.26, -0.6], ads: [0.02, -0.185, -0.5], yaw: Math.PI, muzzleHip: [0.82, 0.24, -0.14], muzzleAds: [0.72, 0.02, -0.08] },
  },
  rail_sniper: {
    id: "rail_sniper",
    name: "磁轨狙击",
    nameEn: "Rail Sniper",
    glyph: "⊹",
    blurb: "高伤穿透 3 个目标 · 5 发弹匣 · 开镜视野极窄",
    damage: 88,
    headMult: 2,
    fireInterval: 0.85,
    magSize: 5,
    reserveStart: 15,
    reserveMax: 25,
    reloadTime: 2.2,
    pellets: 1,
    pierce: 2,
    spreadHip: 0.022,
    spreadAds: 0.0008,
    bloomPerShot: 0.012,
    bloomMax: 0.02,
    bloomRecover: 0.06,
    recoilPitch: 0.036,
    recoilYaw: 0.006,
    hipFov: 72,
    adsFov: 24,
    tpsFov: 68,
    tpsAdsFov: 32,
    range: 90,
    tracerColor: 0xc9a8ff,
    view: { scale: 0.36, base: [0.18, -0.235, -0.66], ads: [0, -0.185, -0.6], yaw: 0, muzzleHip: [0.89, 0.18, -0.12], muzzleAds: [0.85, 0, -0.08] },
  },
};

// ------------------------------------------------------ 稀有度与武器词缀 ---

export const RARITY_ORDER: Rarity[] = ["common", "rare", "epic", "legendary"];

export interface RarityMeta {
  name: string;
  nameEn: string;
  color: string;
  /** 基础伤害倍率 */
  mult: number;
  affixCount: number;
}

export const RARITY_META: Record<Rarity, RarityMeta> = {
  common: { name: "普通", nameEn: "COMMON", color: "#9fb4c8", mult: 1, affixCount: 0 },
  rare: { name: "稀有", nameEn: "RARE", color: "#5ee7ff", mult: 1.08, affixCount: 1 },
  epic: { name: "史诗", nameEn: "EPIC", color: "#b78bff", mult: 1.16, affixCount: 2 },
  legendary: { name: "传说", nameEn: "LEGENDARY", color: "#ffb454", mult: 1.25, affixCount: 3 },
};

export const AFFIX_ORDER: WeaponAffixId[] = ["rapid", "hollow", "extended", "quickload", "piercing", "weakpoint", "volatile_round", "vampiric_round"];

export interface AffixDef {
  id: WeaponAffixId;
  name: string;
  nameEn: string;
  glyph: string;
  desc: string;
}

export const AFFIXES: Record<WeaponAffixId, AffixDef> = {
  rapid: { id: "rapid", name: "疾速", nameEn: "Rapid", glyph: "»", desc: "射速 +12%" },
  hollow: { id: "hollow", name: "高爆弹头", nameEn: "Hollow", glyph: "◆", desc: "伤害 +15%" },
  extended: { id: "extended", name: "扩容弹匣", nameEn: "Extended", glyph: "▤", desc: "弹匣 +25%" },
  quickload: { id: "quickload", name: "快装", nameEn: "Quickload", glyph: "↻", desc: "换弹 −20%" },
  piercing: { id: "piercing", name: "贯穿", nameEn: "Piercing", glyph: "⊹", desc: "穿透 +1" },
  weakpoint: { id: "weakpoint", name: "精瞄", nameEn: "Weakpoint", glyph: "◎", desc: "爆头伤害 +25%" },
  volatile_round: { id: "volatile_round", name: "爆裂弹", nameEn: "Volatile", glyph: "✸", desc: "击杀引发 2.2m / 25 伤害爆炸" },
  vampiric_round: { id: "vampiric_round", name: "汲血弹", nameEn: "Vampiric", glyph: "♥", desc: "击杀回复 4 生命" },
};

/** 各层掉落的稀有度权重（common, rare, epic, legendary），floor 从 1 开始。 */
export function rollRarity(floor: number, rng: () => number): Rarity {
  const weights: Record<number, [number, number, number, number]> = {
    1: [18, 42, 30, 10],
    2: [0, 22, 48, 30],
    3: [0, 0, 45, 55],
  };
  const w = weights[Math.min(3, Math.max(1, floor))] ?? weights[1];
  const total = w[0] + w[1] + w[2] + w[3];
  let r = rng() * total;
  for (let i = 0; i < 4; i++) {
    r -= w[i];
    if (r <= 0) return RARITY_ORDER[i];
  }
  return "epic";
}

export function rollAffixes(rarity: Rarity, rng: () => number): WeaponAffixId[] {
  const n = RARITY_META[rarity].affixCount;
  if (n <= 0) return [];
  const pool = [...AFFIX_ORDER];
  const out: WeaponAffixId[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    const j = Math.floor(rng() * pool.length) % pool.length;
    out.push(pool.splice(j, 1)[0]);
  }
  return out;
}

/** 重铸：至少稀有，在 稀有 / 史诗 / 传说 中按层数加权。 */
export function rerollRarity(floor: number, rng: () => number): Rarity {
  const w: Record<number, [number, number, number]> = {
    1: [50, 40, 10],
    2: [30, 45, 25],
    3: [10, 45, 45],
  };
  const t = w[Math.min(3, Math.max(1, floor))] ?? w[1];
  const r = rng() * (t[0] + t[1] + t[2]);
  if (r < t[0]) return "rare";
  if (r < t[0] + t[1]) return "epic";
  return "legendary";
}

// ------------------------------------------------------------------ 敌人 ---

export interface EnemyDef {
  type: EnemyType;
  name: string;
  nameEn: string;
  glyph: string;
  maxHp: number;
  speed: number;
  radius: number;
  height: number;
  bodyY: number;
  bodyR: number;
  headY: number;
  headR: number;
  score: number;
  credits: number;
  windup: number;
  strikeDist: number;
  recover: number;
  damage: number;
  projectileSpeed: number;
  prefMin: number;
  prefMax: number;
  aimTime: number;
  burst: number;
  burstInterval: number;
  cooldown: number;
  knockOnHit: number;
  /** 重装兵正面护盾值（0 = 无盾） */
  shieldHp: number;
  /** 飞行悬停高度（0 = 地面） */
  hoverY: number;
  /** 自爆 / 爆炸半径（0 = 无） */
  explodeRadius: number;
  /** Boss 标记 */
  boss: boolean;
}

type EnemySeed = Pick<EnemyDef, "type" | "name" | "nameEn" | "glyph" | "maxHp" | "speed" | "radius" | "height" | "bodyY" | "bodyR" | "headY" | "headR" | "score" | "credits"> &
  Partial<EnemyDef>;

const baseEnemy: Omit<EnemyDef, "type" | "name" | "nameEn" | "glyph" | "maxHp" | "speed" | "radius" | "height" | "bodyY" | "bodyR" | "headY" | "headR" | "score" | "credits"> = {
  windup: 0,
  strikeDist: 0,
  recover: 0,
  damage: 0,
  projectileSpeed: 0,
  prefMin: 0,
  prefMax: 0,
  aimTime: 0,
  burst: 0,
  burstInterval: 0,
  cooldown: 0,
  knockOnHit: 1.0,
  shieldHp: 0,
  hoverY: 0,
  explodeRadius: 0,
  boss: false,
};

function enemy(seed: EnemySeed): EnemyDef {
  return { ...baseEnemy, ...seed };
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  striker: enemy({
    type: "striker",
    name: "突袭者",
    nameEn: "Striker",
    glyph: "⚔",
    maxHp: 70,
    speed: 4.5,
    radius: 0.6,
    height: 2.0,
    bodyY: 0.95,
    bodyR: 0.62,
    headY: 1.72,
    headR: 0.28,
    score: 100,
    credits: 8,
    windup: 0.45,
    strikeDist: 2.5,
    recover: 0.55,
    damage: 15,
    knockOnHit: 1.4,
  }),
  gunner: enemy({
    type: "gunner",
    name: "炮手",
    nameEn: "Gunner",
    glyph: "➶",
    maxHp: 105,
    speed: 2.7,
    radius: 0.55,
    height: 2.1,
    bodyY: 1.05,
    bodyR: 0.58,
    headY: 1.82,
    headR: 0.27,
    score: 120,
    credits: 10,
    damage: 10,
    projectileSpeed: 17,
    prefMin: 6.5,
    prefMax: 11.5,
    aimTime: 0.55,
    burst: 3,
    burstInterval: 0.13,
    cooldown: 1.8,
    knockOnHit: 1.0,
  }),
  bulwark: enemy({
    type: "bulwark",
    name: "重装兵",
    nameEn: "Bulwark",
    glyph: "⛨",
    maxHp: 240,
    speed: 2.1,
    radius: 0.78,
    height: 2.4,
    bodyY: 1.15,
    bodyR: 0.8,
    headY: 2.02,
    headR: 0.32,
    score: 180,
    credits: 16,
    windup: 0.8,
    strikeDist: 3.2,
    recover: 0.9,
    damage: 25,
    knockOnHit: 0.45,
    shieldHp: 130,
  }),
  wisp: enemy({
    type: "wisp",
    name: "浮游炮",
    nameEn: "Wisp Drone",
    glyph: "◉",
    maxHp: 55,
    speed: 3.6,
    radius: 0.5,
    height: 1.0,
    bodyY: 0,
    bodyR: 0.46,
    headY: 0.2,
    headR: 0.22,
    score: 90,
    credits: 8,
    damage: 8,
    projectileSpeed: 13,
    prefMin: 5.5,
    prefMax: 8.5,
    aimTime: 0.35,
    burst: 1,
    burstInterval: 0,
    cooldown: 2.0,
    knockOnHit: 1.6,
    hoverY: 1.55,
  }),
  crawler: enemy({
    type: "crawler",
    name: "自爆虫",
    nameEn: "Crawler",
    glyph: "☢",
    maxHp: 45,
    speed: 5.6,
    radius: 0.45,
    height: 0.9,
    bodyY: 0.45,
    bodyR: 0.5,
    headY: 0.78,
    headR: 0.2,
    score: 80,
    credits: 7,
    windup: 0.55,
    strikeDist: 2.4,
    recover: 0,
    damage: 22,
    knockOnHit: 1.2,
    explodeRadius: 3.2,
  }),
  sentinel: enemy({
    type: "sentinel",
    name: "哨兵",
    nameEn: "Sentinel",
    glyph: "☠",
    maxHp: 1500,
    speed: 1.5,
    radius: 1.6,
    height: 4.2,
    bodyY: 2.0,
    bodyR: 1.65,
    headY: 3.45,
    headR: 0.68,
    score: 500,
    credits: 50,
    windup: 0.9,
    recover: 0.7,
    damage: 26,
    projectileSpeed: 16,
    prefMin: 6,
    prefMax: 9,
    aimTime: 0.7,
    burst: 14,
    burstInterval: 0.13,
    cooldown: 1.3,
    knockOnHit: 0,
    boss: true,
  }),
  reaper: enemy({
    type: "reaper",
    name: "收割者",
    nameEn: "Reaper",
    glyph: "☭",
    maxHp: 1600,
    speed: 3.2,
    radius: 0.9,
    height: 3.4,
    bodyY: 1.55,
    bodyR: 0.98,
    headY: 2.72,
    headR: 0.44,
    score: 700,
    credits: 60,
    windup: 0.75,
    strikeDist: 0,
    recover: 0.55,
    damage: 24,
    prefMin: 0,
    prefMax: 3.4,
    aimTime: 0.55,
    cooldown: 1.0,
    knockOnHit: 0,
    boss: true,
  }),
  core: enemy({
    type: "core",
    name: "裂隙主脑",
    nameEn: "Rift Core",
    glyph: "❂",
    maxHp: 1900,
    speed: 0.9,
    radius: 1.5,
    height: 4.0,
    bodyY: 1.8,
    bodyR: 1.75,
    headY: 2.9,
    headR: 0.85,
    score: 900,
    credits: 80,
    windup: 0.8,
    strikeDist: 0,
    recover: 0.6,
    damage: 12,
    projectileSpeed: 10.5,
    prefMin: 0,
    prefMax: 9,
    aimTime: 0.7,
    burst: 2,
    burstInterval: 0.35,
    cooldown: 1.2,
    knockOnHit: 0,
    boss: true,
  }),
};

// ------------------------------------------------------------------ 楼层 ---

export interface FloorDef {
  floor: number;
  name: string;
  nameEn: string;
  accent: string;
  accent2: string;
  boss: BossType;
  bgm: string;
  floorTex: string;
  wallTex: string;
  desc: string;
}

export const FLOORS: FloorDef[] = [
  { floor: 1, name: "霓虹回廊", nameEn: "NEON CONCOURSE", accent: "#5ee7ff", accent2: "#3fb8ff", boss: "sentinel", bgm: "bgm_floor1.mp3", floorTex: "tex_f1_floor.jpg", wallTex: "tex_f1_wall.jpg", desc: "失控的工业机库，哨兵在此驻守" },
  { floor: 2, name: "熔炉区", nameEn: "EMBER FOUNDRY", accent: "#ffb454", accent2: "#ff8a3a", boss: "reaper", bgm: "bgm_floor2.mp3", floorTex: "tex_f2_floor.jpg", wallTex: "tex_f2_wall.jpg", desc: "炽热的铸造厂，收割者在暗影中闪现" },
  { floor: 3, name: "虚枢核心", nameEn: "VOID CORE", accent: "#b78bff", accent2: "#ff5f8f", boss: "core", bgm: "bgm_floor3.mp3", floorTex: "tex_f3_floor.jpg", wallTex: "tex_f3_wall.jpg", desc: "古代反应堆中枢，裂隙主脑正在苏醒" },
];

export function floorDef(floor: number): FloorDef {
  return FLOORS[Math.min(FLOORS.length, Math.max(1, floor)) - 1] ?? FLOORS[0];
}

export function bossTypeForFloor(floor: number): BossType {
  return floorDef(floor).boss;
}

// ------------------------------------------------------------------ 房间 ---

export const ROOM_TOTAL = 6;

/** 清空第 i 个房间后可选的下一间（每层相同，最后一个为层末 Boss）。 */
export const ROOM_CHOICES: RoomType[][] = [
  ["combat", "elite"],
  ["supply", "shop"],
  ["combat", "event"],
  ["rest", "elite"],
  ["boss"],
];

export interface RoomMeta {
  name: string;
  nameEn: string;
  glyph: string;
  tone: "cyan" | "amber" | "violet" | "green" | "red";
  desc: string;
}

export const ROOM_META: Record<RoomType, RoomMeta> = {
  combat: { name: "战斗", nameEn: "COMBAT", glyph: "⚔", tone: "cyan", desc: "清空两波机群，挑选一枚芯片" },
  elite: { name: "精英", nameEn: "ELITE", glyph: "☠", tone: "amber", desc: "带精英词缀的强敌，奖励更丰厚" },
  supply: { name: "补给", nameEn: "SUPPLY", glyph: "⬢", tone: "violet", desc: "从武器台免费挑选一把带稀有度与词缀的武器" },
  shop: { name: "商店", nameEn: "SHOP", glyph: "◈", tone: "amber", desc: "用合金购买武器、芯片或修复" },
  event: { name: "事件", nameEn: "EVENT", glyph: "?", tone: "violet", desc: "未知终端 · 做出你的选择" },
  rest: { name: "休整", nameEn: "REST", glyph: "✚", tone: "green", desc: "回复 35 点生命" },
  boss: { name: "首领", nameEn: "BOSS", glyph: "★", tone: "red", desc: "击败本层首领，前往下一层" },
};

export interface WaveDef {
  strikers?: number;
  gunners?: number;
  bulwarks?: number;
  wisps?: number;
  crawlers?: number;
  sentinel?: number;
  reaper?: number;
  core?: number;
  elite?: EnemyType;
}

/** 按房间类型、房间序号与楼层生成波次（纯函数，可测）。 */
export function wavesForRoom(type: RoomType, index: number, floor = 1): WaveDef[] {
  if (type === "boss") {
    const boss = bossTypeForFloor(floor);
    return [boss === "sentinel" ? { sentinel: 1 } : boss === "reaper" ? { reaper: 1 } : { core: 1 }];
  }
  if (type === "elite") {
    if (floor <= 1) {
      return index <= 1
        ? [
            { strikers: 2, gunners: 1, elite: "striker" },
            { strikers: 1, gunners: 1, wisps: 1, elite: "gunner" },
          ]
        : [
            { strikers: 2, gunners: 2, crawlers: 1, elite: "gunner" },
            { bulwarks: 1, gunners: 1, wisps: 2, elite: "striker" },
          ];
    }
    if (floor === 2) {
      return [
        { strikers: 2, crawlers: 2, gunners: 1, elite: "striker" },
        { bulwarks: 1, wisps: 2, gunners: 1, elite: "bulwark" },
      ];
    }
    return [
      { bulwarks: 1, crawlers: 2, wisps: 2, elite: "bulwark" },
      { strikers: 2, gunners: 2, bulwarks: 1, elite: "gunner" },
    ];
  }
  if (type === "combat") {
    if (floor <= 1) {
      if (index === 0) return [{ strikers: 3, gunners: 1 }, { strikers: 2, gunners: 2, crawlers: 1 }];
      if (index <= 2) return [{ strikers: 3, gunners: 2, wisps: 1 }, { strikers: 2, gunners: 2, crawlers: 2 }];
      return [{ strikers: 2, gunners: 2, bulwarks: 1 }, { strikers: 3, gunners: 1, wisps: 1, crawlers: 2 }];
    }
    if (floor === 2) {
      if (index <= 1) return [{ strikers: 2, crawlers: 2, gunners: 1 }, { gunners: 2, wisps: 2, crawlers: 1 }];
      return [{ bulwarks: 1, crawlers: 2, gunners: 2 }, { strikers: 3, wisps: 2, crawlers: 2 }];
    }
    if (index <= 1) return [{ bulwarks: 1, wisps: 2, gunners: 1 }, { strikers: 2, crawlers: 2, wisps: 2 }];
    return [{ bulwarks: 2, gunners: 2, crawlers: 1 }, { strikers: 2, gunners: 2, wisps: 2, bulwarks: 1 }];
  }
  return [];
}

// ------------------------------------------------------------------ 芯片 ---

export type ChipTone = "cyan" | "amber" | "violet" | "green" | "red" | "orange";

export interface ChipDef {
  id: ChipId;
  name: string;
  nameEn: string;
  glyph: string;
  tone: ChipTone;
  desc: string;
}

export const CHIP_ORDER: ChipId[] = [
  "hollow_point",
  "weak_spots",
  "trigger",
  "extended_mag",
  "fast_hands",
  "adrenaline",
  "phase_dash",
  "nanoweave",
  "vampiric",
  "volatile",
  "glass_cannon",
  "light_step",
];

export const CHIPS: Record<ChipId, ChipDef> = {
  hollow_point: { id: "hollow_point", name: "强化弹头", nameEn: "Hollow Point", glyph: "◆", tone: "cyan", desc: "所有武器伤害 +20%" },
  weak_spots: { id: "weak_spots", name: "弱点分析", nameEn: "Weak Spots", glyph: "◎", tone: "amber", desc: "爆头伤害 +35%" },
  trigger: { id: "trigger", name: "快速扳机", nameEn: "Hair Trigger", glyph: "»", tone: "cyan", desc: "射速 +15%" },
  extended_mag: { id: "extended_mag", name: "扩容弹匣", nameEn: "Extended Mag", glyph: "▤", tone: "cyan", desc: "弹匣容量 +30%" },
  fast_hands: { id: "fast_hands", name: "快速换弹", nameEn: "Fast Hands", glyph: "↻", tone: "cyan", desc: "换弹时间 −25%" },
  adrenaline: { id: "adrenaline", name: "肾上腺素", nameEn: "Adrenaline", glyph: "⚡", tone: "amber", desc: "冲刺冷却 −30%" },
  phase_dash: { id: "phase_dash", name: "相位冲刺", nameEn: "Phase Dash", glyph: "➤", tone: "violet", desc: "冲刺无敌帧 +0.12 秒" },
  nanoweave: { id: "nanoweave", name: "纳米装甲", nameEn: "Nanoweave", glyph: "✚", tone: "green", desc: "最大生命 +25，并立即回复 25 生命" },
  vampiric: { id: "vampiric", name: "击杀回血", nameEn: "Vampiric", glyph: "♥", tone: "red", desc: "每次击杀回复 6 点生命" },
  volatile: { id: "volatile", name: "爆裂核心", nameEn: "Volatile Core", glyph: "✸", tone: "orange", desc: "击杀敌人时引发爆炸（半径 2.6m，35 伤害）" },
  glass_cannon: { id: "glass_cannon", name: "玻璃大炮", nameEn: "Glass Cannon", glyph: "☠", tone: "red", desc: "所有武器伤害 +40%，最大生命 −20" },
  light_step: { id: "light_step", name: "轻装", nameEn: "Light Step", glyph: "⇢", tone: "green", desc: "移动速度 +12%" },
};

export interface Mods {
  damage: number;
  head: number;
  fireRate: number;
  mag: number;
  reload: number;
  dashCd: number;
  dashInvuln: number;
  move: number;
  lifesteal: number;
  volatile: boolean;
  maxHp: number;
}

function count(chips: readonly ChipId[], id: ChipId): number {
  let n = 0;
  for (const c of chips) if (c === id) n += 1;
  return n;
}

/** 芯片叠加合计（纯函数）。 */
export function computeMods(chips: readonly ChipId[]): Mods {
  const hollow = count(chips, "hollow_point");
  const weak = count(chips, "weak_spots");
  const trigger = count(chips, "trigger");
  const mag = count(chips, "extended_mag");
  const hands = count(chips, "fast_hands");
  const adrenal = count(chips, "adrenaline");
  const phase = count(chips, "phase_dash");
  const nano = count(chips, "nanoweave");
  const vamp = count(chips, "vampiric");
  const glass = count(chips, "glass_cannon");
  const step = count(chips, "light_step");
  return {
    damage: 1 + 0.2 * hollow + 0.4 * glass,
    head: 1 + 0.35 * weak,
    fireRate: 1 + 0.15 * trigger,
    mag: 1 + 0.3 * mag,
    reload: Math.max(0.4, 1 - 0.25 * hands),
    dashCd: Math.max(0.4, 1 - 0.3 * adrenal),
    dashInvuln: 0.12 * phase,
    move: 1 + 0.12 * step,
    lifesteal: 6 * vamp,
    volatile: count(chips, "volatile") > 0,
    maxHp: Math.max(40, PLAYER.maxHp + 25 * nano - 20 * glass),
  };
}

// ------------------------------------------------------------------ 事件 ---

export interface EventOption {
  label: string;
  desc: string;
}

export interface EventDef {
  id: EventId;
  title: string;
  titleEn: string;
  glyph: string;
  tone: ChipTone;
  body: string;
  options: EventOption[];
}

export const EVENT_ORDER: EventId[] = ["gambler", "recycler", "medbay", "rift_bet"];

export const EVENTS: Record<EventId, EventDef> = {
  gambler: {
    id: "gambler",
    title: "赌徒终端",
    titleEn: "GAMBLER'S TERMINAL",
    glyph: "?",
    tone: "violet",
    body: "一台仍在闪烁的旧时代终端，屏幕上滚动着一行字：「用一点血，换一点运气。」",
    options: [
      { label: "献血 25 生命", desc: "随机获得 1 枚芯片（生命不足时不会死亡）" },
      { label: "拒绝并离开", desc: "什么也不会发生" },
    ],
  },
  recycler: {
    id: "recycler",
    title: "武器回收站",
    titleEn: "RECYCLER",
    glyph: "♻",
    tone: "amber",
    body: "成堆的枪管与弹匣中，一台机械臂示意可以帮你重铸手中的武器。",
    options: [
      { label: "重铸当前武器", desc: "随机获得稀有 / 史诗 / 传说品质并重洗词缀" },
      { label: "拆解换取 45 合金", desc: "获得 45 合金" },
    ],
  },
  medbay: {
    id: "medbay",
    title: "纳米修复舱",
    titleEn: "NANITE MEDBAY",
    glyph: "✚",
    tone: "green",
    body: "一台尚能运转的修复舱，纳米凝胶在舱内缓缓旋转。",
    options: [
      { label: "修复伤势", desc: "回复 30 生命" },
      { label: "强化体格", desc: "本局最大生命 +10，并回复 10 生命" },
    ],
  },
  rift_bet: {
    id: "rift_bet",
    title: "裂隙赌注",
    titleEn: "RIFT BARGAIN",
    glyph: "◈",
    tone: "orange",
    body: "裂隙低语着诱惑：力量与代价往往成对出现。",
    options: [
      { label: "接受增幅", desc: "随机获得 1 枚芯片；下一间敌人生命 +25%" },
      { label: "领取 70 合金", desc: "获得 70 合金" },
    ],
  },
};

// ------------------------------------------------------- 难度与元进度 ---

export interface DifficultyDef {
  level: number;
  name: string;
  nameEn: string;
  hp: number;
  dmg: number;
  score: number;
}

export const DIFFICULTIES: DifficultyDef[] = [
  { level: 1, name: "标准", nameEn: "STANDARD", hp: 1, dmg: 1, score: 1 },
  { level: 2, name: "进阶", nameEn: "VETERAN", hp: 1.25, dmg: 1.2, score: 1.3 },
  { level: 3, name: "炼狱", nameEn: "INFERNO", hp: 1.5, dmg: 1.4, score: 1.7 },
];

export function difficultyDef(level: number): DifficultyDef {
  return DIFFICULTIES[Math.min(DIFFICULTIES.length, Math.max(1, level)) - 1] ?? DIFFICULTIES[0];
}

export type MetaUpgradeId = "vitality" | "firepower" | "salvage";

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  nameEn: string;
  glyph: string;
  desc: string;
  costs: [number, number, number];
  tone: ChipTone;
}

export const META_UPGRADES: MetaUpgradeDef[] = [
  { id: "vitality", name: "生命强化", nameEn: "VITALITY", glyph: "✚", desc: "每级最大生命 +10", costs: [30, 60, 100], tone: "green" },
  { id: "firepower", name: "火力校准", nameEn: "FIREPOWER", glyph: "◆", desc: "每级全部伤害 +5%", costs: [40, 80, 120], tone: "cyan" },
  { id: "salvage", name: "回收协议", nameEn: "SALVAGE", glyph: "◈", desc: "每级开局合金 +15", costs: [25, 50, 90], tone: "amber" },
];

export const RULES = {
  waveIntro: 1.6,
  bossIntro: 2.0,
  waveBreak: 1.0,
  spawnInterval: 0.55,
  firstSpawnDelay: 0.15,
  healPerWave: 6,
  waveClearBonus: 80,
  waveClearCredits: 6,
  combatClearBonus: 150,
  eliteClearBonus: 300,
  roomClearCredits: 12,
  critKillBonus: 50,
  eliteHpMult: 2.4,
  eliteSpeedMult: 1.12,
  eliteScoreMult: 3,
  eliteScale: 1.22,
  restHeal: 35,
  floorHeal: 25,
  floorClearBonus: 400,
  spawnMinDist: 7,
  spawnSafeTime: 0.25,
  bulletRadius: 0.13,
  particleMax: 260,
  doorRadius: 1.15,
  interactRadius: 1.9,
  volatileRadius: 2.6,
  volatileDamage: 35,
  crawlerKillRadius: 2.8,
  crawlerKillEnemyDamage: 30,
  crawlerKillPlayerDamage: 12,
  crawlerSelfEnemyDamage: 30,
  bossSummonCount: 3,
  shopHealPrice: 30,
  shopHealAmount: 35,
  shopChipPrice: 45,
  shopWeaponPrice: 60,
  reviveHpRatio: 0.5,
  reviveInvuln: 3,
  reviveShockDamage: 80,
} as const;
