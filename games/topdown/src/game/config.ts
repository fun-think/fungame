/**
 * NEON HORDE — balance data. Pure data, no DOM / three imports so the
 * simulation can be unit-tested in node.
 */

export const ARENA_RADIUS = 30;
export const RUN_DURATION = 300;
export const PLAYER_RADIUS = 0.55;
export const PLAYER_BASE_SPEED = 6.4;
export const MAX_WEAPON_SLOTS = 4;

export type EnemyKind = "crawler" | "swarmer" | "brute" | "warden" | "boss";

export interface Archetype {
  kind: EnemyKind;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  mass: number;
  accent: string;
  /** extra y offset so baked-in model origins sit on the floor */
  yOff: number;
}

export const ENEMIES: Record<EnemyKind, Archetype> = {
  crawler: {
    kind: "crawler",
    name: "爬行者",
    hp: 14,
    speed: 3.6,
    damage: 4,
    radius: 0.55,
    xp: 2,
    mass: 1,
    accent: "#ff2f6e",
    yOff: 0,
  },
  swarmer: {
    kind: "swarmer",
    name: "蜂群机",
    hp: 8,
    speed: 5.4,
    damage: 3,
    radius: 0.44,
    xp: 1,
    mass: 0.6,
    accent: "#ffa520",
    yOff: 0,
  },
  brute: {
    kind: "brute",
    name: "重装兵",
    hp: 64,
    speed: 2.4,
    damage: 11,
    radius: 0.95,
    xp: 6,
    mass: 2.4,
    accent: "#b45cff",
    yOff: 0,
  },
  warden: {
    kind: "warden",
    name: "守望者",
    hp: 150,
    speed: 2.9,
    damage: 16,
    radius: 1.05,
    xp: 12,
    mass: 2.0,
    accent: "#ff54d8",
    yOff: 0,
  },
  boss: {
    kind: "boss",
    name: "吞噬者",
    hp: 1600,
    speed: 2.2,
    damage: 22,
    radius: 2.3,
    xp: 80,
    mass: 12,
    accent: "#ff3a1f",
    yOff: 0,
  },
};

export type WeaponKind = "blades" | "bolts" | "nova" | "chain";

export interface WeaponStats {
  count: number;
  radius: number;
  dmg: number;
  cd: number;
  spin: number;
  hitCd: number;
  speed: number;
  pierce: number;
  spread: number;
  jumps: number;
  range: number;
  knock: number;
}

export interface WeaponDef {
  kind: WeaponKind;
  name: string;
  icon: string;
  color: string;
  blurb: string;
  maxLevel: number;
  levels: WeaponStats[];
}

const w = (o: Partial<WeaponStats>): WeaponStats => ({
  count: 0,
  radius: 0,
  dmg: 0,
  cd: 0,
  spin: 0,
  hitCd: 0,
  speed: 0,
  pierce: 0,
  spread: 0,
  jumps: 0,
  range: 0,
  knock: 0,
  ...o,
});

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  blades: {
    kind: "blades",
    name: "轨道刃",
    icon: "◈",
    color: "#4ff8ff",
    blurb: "环绕身体的能量刃，持续切割接触的敌人。",
    maxLevel: 5,
    levels: [
      w({ count: 2, radius: 2.1, dmg: 15, spin: 3.0, hitCd: 0.45 }),
      w({ count: 2, radius: 2.3, dmg: 20, spin: 3.3, hitCd: 0.42 }),
      w({ count: 3, radius: 2.5, dmg: 27, spin: 3.6, hitCd: 0.4 }),
      w({ count: 4, radius: 2.8, dmg: 36, spin: 4.0, hitCd: 0.36 }),
      w({ count: 5, radius: 3.1, dmg: 50, spin: 4.5, hitCd: 0.32 }),
    ],
  },
  bolts: {
    kind: "bolts",
    name: "脉冲弩",
    icon: "➤",
    color: "#7df9a0",
    blurb: "自动锁定最近的敌人，射出穿透能量弹。",
    maxLevel: 5,
    levels: [
      w({ cd: 1.0, count: 1, dmg: 20, speed: 30, pierce: 1, spread: 0 }),
      w({ cd: 0.86, count: 2, dmg: 24, speed: 32, pierce: 1, spread: 0.16 }),
      w({ cd: 0.7, count: 3, dmg: 32, speed: 34, pierce: 2, spread: 0.26 }),
      w({ cd: 0.56, count: 4, dmg: 42, speed: 37, pierce: 2, spread: 0.34 }),
      w({ cd: 0.42, count: 5, dmg: 55, speed: 41, pierce: 3, spread: 0.42 }),
    ],
  },
  nova: {
    kind: "nova",
    name: "冲击新星",
    icon: "◎",
    color: "#ffd257",
    blurb: "周期性向四周释放冲击波，击退并重创近身敌人。",
    maxLevel: 5,
    levels: [
      w({ cd: 2.6, dmg: 24, radius: 4.6, knock: 4 }),
      w({ cd: 2.3, dmg: 33, radius: 5.4, knock: 5 }),
      w({ cd: 2.0, dmg: 46, radius: 6.2, knock: 6 }),
      w({ cd: 1.8, dmg: 62, radius: 7.2, knock: 7 }),
      w({ cd: 1.5, dmg: 86, radius: 8.6, knock: 9 }),
    ],
  },
  chain: {
    kind: "chain",
    name: "电弧链",
    icon: "⌁",
    color: "#b48cff",
    blurb: "闪电在敌人之间跳跃，一次电击多个目标。",
    maxLevel: 5,
    levels: [
      w({ cd: 2.2, dmg: 22, jumps: 3, range: 6.5 }),
      w({ cd: 2.0, dmg: 30, jumps: 4, range: 7 }),
      w({ cd: 1.8, dmg: 41, jumps: 5, range: 7.5 }),
      w({ cd: 1.6, dmg: 56, jumps: 6, range: 8 }),
      w({ cd: 1.3, dmg: 76, jumps: 8, range: 9 }),
    ],
  },
};

export type PassiveKind =
  | "might"
  | "haste"
  | "boots"
  | "vitality"
  | "magnet"
  | "armor"
  | "growth"
  | "crit"
  | "regen";

export interface PassiveDef {
  kind: PassiveKind;
  name: string;
  icon: string;
  color: string;
  maxLevel: number;
  describe: (level: number) => string;
}

export const PASSIVES: Record<PassiveKind, PassiveDef> = {
  might: {
    kind: "might",
    name: "过载核心",
    icon: "✦",
    color: "#ff8a5c",
    maxLevel: 5,
    describe: (l) => `全部武器伤害 +${l * 12}%`,
  },
  haste: {
    kind: "haste",
    name: "超频回路",
    icon: "⟳",
    color: "#7df9a0",
    maxLevel: 5,
    describe: (l) => `攻击频率 +${l * 10}%`,
  },
  boots: {
    kind: "boots",
    name: "磁悬浮靴",
    icon: "⇢",
    color: "#6fd3ff",
    maxLevel: 5,
    describe: (l) => `移动速度 +${l * 7}%`,
  },
  vitality: {
    kind: "vitality",
    name: "装甲板",
    icon: "❖",
    color: "#ff5d7a",
    maxLevel: 5,
    describe: (l) => `生命上限 +${l * 22} 并立即回满`,
  },
  magnet: {
    kind: "magnet",
    name: "引力场",
    icon: "◉",
    color: "#4ff8ff",
    maxLevel: 5,
    describe: (l) => `拾取范围 +${l * 30}%`,
  },
  armor: {
    kind: "armor",
    name: "偏导护盾",
    icon: "⬡",
    color: "#a8bfd9",
    maxLevel: 5,
    describe: (l) => `受到伤害 -${l * 8}%`,
  },
  growth: {
    kind: "growth",
    name: "数据汲取",
    icon: "▲",
    color: "#b48cff",
    maxLevel: 5,
    describe: (l) => `经验获取 +${l * 12}%`,
  },
  crit: {
    kind: "crit",
    name: "致命校准",
    icon: "✧",
    color: "#ffd257",
    maxLevel: 5,
    describe: (l) => `暴击率 +${l * 5}%（暴击 2 倍伤害）`,
  },
  regen: {
    kind: "regen",
    name: "纳米修复",
    icon: "✚",
    color: "#8affc1",
    maxLevel: 5,
    describe: (l) => `每秒回复 ${(l * 0.4).toFixed(1)} 生命`,
  },
};

export const ALL_PASSIVES = Object.values(PASSIVES);

/** Enemy stat multiplier over run time. */
export function timeScale(t: number): number {
  const k = t / 100;
  return 1 + k + k * k * 0.4;
}

export function xpForLevel(level: number): number {
  return Math.round(4 + level * 3 + Math.pow(level, 1.15));
}

export interface DerivedStats {
  damageMul: number;
  fireRate: number;
  speed: number;
  maxHp: number;
  pickup: number;
  armor: number;
  xpMul: number;
  crit: number;
  regen: number;
}

export function deriveStats(
  weaponLevels: Partial<Record<WeaponKind, number>>,
  passiveLevels: Partial<Record<PassiveKind, number>>,
): DerivedStats {
  const p = (k: PassiveKind) => passiveLevels[k] ?? 0;
  return {
    damageMul: 1 + 0.12 * p("might"),
    fireRate: 1 + 0.1 * p("haste"),
    speed: PLAYER_BASE_SPEED * (1 + 0.07 * p("boots")),
    maxHp: 110 + 22 * p("vitality"),
    pickup: 2.4 * (1 + 0.3 * p("magnet")),
    armor: 1 - Math.min(0.55, 0.08 * p("armor")),
    xpMul: 1 + 0.12 * p("growth"),
    crit: 0.04 + 0.05 * p("crit"),
    regen: 0.4 * p("regen"),
    // weapon levels intentionally not needed here, kept for signature symmetry
    ...(weaponLevels ? {} : {}),
  };
}
