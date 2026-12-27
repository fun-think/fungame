import { asset } from "../asset";
import type { BulletKind, LevelDef, PlantDef, WaveDef, ZombieDef } from "./types";

/** 子弹模型（沿 +X 建模，最长边为 1） */
export const BULLET_MODELS: Record<BulletKind, string> = {
  bolt: asset("/models/bullets/bolt.glb"),
  laser: asset("/models/bullets/laser.glb"),
  shell: asset("/models/bullets/shell.glb"),
  rocket: asset("/models/bullets/rocket.glb"),
};

/** 场景道具模型（底边落在地面 y=0） */
export const PROP_MODELS = {
  mower: asset("/models/props/mower.glb"),
  cone: asset("/models/props/cone.glb"),
  bucket: asset("/models/props/bucket.glb"),
} as const;

/**
 * 割草机与炮塔的 GLB 导出时正面朝向本地 +X/+Z 斜向（约 50°），
 * 绕 Y 轴转这个角度后正对世界 +X，也就是僵尸来的方向。
 */
export const MODEL_FRONT_YAW = 0.88;

export const COLS = 9;
export const ROWS = 5;
export const CELL = 2.4;
export const LAWN_LEFT = -((COLS - 1) * CELL) / 2 - CELL / 2;
export const LAWN_RIGHT = ((COLS - 1) * CELL) / 2 + CELL / 2;
export const MOWER_X = LAWN_LEFT - 1.2;
export const SPAWN_X = LAWN_RIGHT + 3.2;
export const START_SUN = 175;

export const laneX = (col: number) => (col - (COLS - 1) / 2) * CELL;
export const laneZ = (row: number) => (row - (ROWS - 1) / 2) * CELL;

/** 植物/炮塔的碰撞半径：炮塔带炮管占一格大半，盆栽较小 */
export const plantRadius = (def?: PlantDef) => (def?.role === "turret" ? 1.3 : 0.55);
/** 僵尸的碰撞半径：随体型变大（用于僵尸之间、僵尸与植物的水平碰撞） */
export const zombieRadius = (height: number) => 0.32 + Math.min(height, 3.2) * 0.11;

export const PLANTS: Record<string, PlantDef> = {
  sunbloom: {
    id: "sunbloom",
    name: "阳光多肉",
    role: "producer",
    cost: 50,
    cooldown: 5,
    hp: 300,
    model: asset("/plants/succulent_plant_pot_small.gltf"),
    height: 0.85,
    color: "#f2c84b",
    sunRate: 6.5,
  },
  yucca: {
    id: "yucca",
    name: "丝兰花",
    role: "producer",
    cost: 100,
    cooldown: 6,
    hp: 420,
    model: asset("/plants/yucca_plant_small_potted.gltf"),
    height: 1.35,
    color: "#8ed94b",
    sunRate: 6,
  },
  ironleaf: {
    id: "ironleaf",
    name: "铁树",
    role: "producer",
    cost: 75,
    cooldown: 14,
    hp: 1600,
    model: asset("/plants/zzplant_plant_large_potted.gltf"),
    height: 1.8,
    color: "#4f8f3b",
    sunRate: 9,
  },
  cactus: {
    id: "cactus",
    name: "仙人掌",
    role: "producer",
    cost: 150,
    cooldown: 8,
    hp: 460,
    model: asset("/plants/cacti_plant_pot_large.gltf"),
    height: 1.3,
    color: "#e0a93a",
    sunRate: 5.5,
  },
  monstera: {
    id: "monstera",
    name: "龟背竹",
    role: "producer",
    cost: 175,
    cooldown: 9,
    hp: 420,
    model: asset("/plants/monstera_plant_medium_potted.gltf"),
    height: 1.55,
    color: "#79c94d",
    sunRate: 4.5,
  },
  sniper: {
    id: "sniper",
    name: "虎尾兰",
    role: "producer",
    cost: 200,
    cooldown: 14,
    hp: 400,
    model: asset("/plants/sansevieria_plant_small_potted.gltf"),
    height: 1.2,
    color: "#a6e35e",
    sunRate: 4,
  },
  pots: {
    id: "pots",
    name: "陶盆",
    role: "producer",
    cost: 50,
    cooldown: 10,
    hp: 800,
    model: asset("/plants/pots_stacked.gltf"),
    height: 1,
    color: "#b07a4a",
    sunRate: 8,
  },
  cacti_small: {
    id: "cacti_small",
    name: "小仙人掌",
    role: "producer",
    cost: 75,
    cooldown: 6,
    hp: 240,
    model: asset("/plants/cacti_plant_pot_small.gltf"),
    height: 0.85,
    color: "#e8c169",
    sunRate: 7.5,
  },
  zzplant_medium: {
    id: "zzplant_medium",
    name: "中型铁树",
    role: "producer",
    cost: 125,
    cooldown: 11,
    hp: 950,
    model: asset("/plants/zzplant_plant_medium_potted.gltf"),
    height: 1.45,
    color: "#5c9c46",
    sunRate: 8.5,
  },
};

export const TURRETS: Record<string, PlantDef> = {
  gatling: {
    id: "gatling",
    name: "加特林炮塔",
    role: "turret",
    cost: 125,
    cooldown: 8,
    hp: 700,
    model: asset("/models/turrets/gatling.glb"),
    height: 1.6,
    color: "#7fd0ff",
    damage: 18,
    fireRate: 0.4,
    projectileSpeed: 18,
    bulletKind: "bolt",
    bulletScale: 0.5,
  },
  tank: {
    id: "tank",
    name: "坦克",
    role: "turret",
    cost: 225,
    cooldown: 16,
    hp: 1500,
    model: asset("/models/turrets/tank.glb"),
    height: 1.2,
    color: "#ffc46b",
    damage: 110,
    fireRate: 2.6,
    projectileSpeed: 10,
    bulletKind: "shell",
    bulletScale: 0.75,
    splash: 1.7,
  },
  cannon: {
    id: "cannon",
    name: "加农炮",
    role: "turret",
    cost: 150,
    cooldown: 10,
    hp: 620,
    model: asset("/models/turrets/cannon.glb"),
    height: 1.45,
    color: "#ffb066",
    damage: 55,
    fireRate: 1.5,
    projectileSpeed: 13,
    bulletKind: "shell",
    bulletScale: 0.62,
    splash: 0.9,
  },
  laser: {
    id: "laser",
    name: "激光塔",
    role: "turret",
    cost: 175,
    cooldown: 12,
    hp: 520,
    model: asset("/models/turrets/laser.glb"),
    height: 1.75,
    color: "#9ae7ff",
    damage: 6,
    fireRate: 0.12,
    projectileSpeed: 20,
    bulletKind: "laser",
    bulletScale: 0.35,
  },
  rocket: {
    id: "rocket",
    name: "火箭塔",
    role: "turret",
    cost: 250,
    cooldown: 18,
    hp: 780,
    model: asset("/models/turrets/rocket.glb"),
    height: 1.6,
    color: "#ff8a6b",
    damage: 85,
    fireRate: 2.2,
    projectileSpeed: 9,
    bulletKind: "rocket",
    bulletScale: 0.7,
    splash: 2.4,
  },
  omni: {
    id: "omni",
    name: "全能塔",
    role: "turret",
    cost: 300,
    cooldown: 22,
    hp: 950,
    model: asset("/models/turrets/omni.glb"),
    height: 1.7,
    color: "#c9a6ff",
    damage: 30,
    fireRate: 0.55,
    allLanes: true,
  },
};

export const PLANT_ORDER = [
  "sunbloom",
  "yucca",
  "ironleaf",
  "cactus",
  "monstera",
  "sniper",
  "pots",
  "cacti_small",
  "zzplant_medium",
];
export const TURRET_ORDER = ["gatling", "tank", "cannon", "laser", "rocket", "omni"];
export const CARDS: Record<string, PlantDef> = { ...PLANTS, ...TURRETS };
export const CARD_ORDER = [...PLANT_ORDER, ...TURRET_ORDER];

export const ZOMBIES: Record<string, ZombieDef> = {
  crawler: {
    id: "crawler",
    name: "爬行怪",
    model: asset("/models/zombies/crawler.glb"),
    height: 0.75,
    hp: 90,
    speed: 1.05,
    damage: 10,
    attackRate: 0.8,
  },
  walker: {
    id: "walker",
    name: "游荡僵尸",
    model: asset("/models/zombies/walker.glb"),
    height: 1.85,
    hp: 220,
    speed: 0.46,
    damage: 20,
    attackRate: 1,
  },
  bruiser: {
    id: "bruiser",
    name: "蛮斗僵尸",
    model: asset("/models/zombies/bruiser.glb"),
    height: 1.9,
    hp: 300,
    speed: 0.42,
    damage: 22,
    attackRate: 1,
  },
  warlock: {
    id: "warlock",
    name: "巫师僵尸",
    model: asset("/models/zombies/warlock.glb"),
    height: 1.9,
    hp: 420,
    speed: 0.38,
    damage: 25,
    attackRate: 1,
  },
  runner: {
    id: "runner",
    name: "疾行僵尸",
    model: asset("/models/zombies/runner.glb"),
    height: 1.85,
    hp: 340,
    speed: 0.44,
    damage: 24,
    attackRate: 1,
  },
  engineer: {
    id: "engineer",
    name: "工兵僵尸",
    model: asset("/models/zombies/engineer.glb"),
    height: 1.85,
    hp: 380,
    speed: 0.4,
    damage: 20,
    attackRate: 1,
  },
  brute: {
    id: "brute",
    name: "巨力僵尸",
    model: asset("/models/zombies/brute.glb"),
    height: 2.35,
    hp: 1000,
    speed: 0.28,
    damage: 45,
    attackRate: 1,
  },
  armored: {
    id: "armored",
    name: "铁甲僵尸",
    model: asset("/models/zombies/armored.glb"),
    height: 2.5,
    hp: 1800,
    speed: 0.24,
    damage: 70,
    attackRate: 1,
  },
  titan: {
    id: "titan",
    name: "巨兽僵尸",
    model: asset("/models/zombies/titan.glb"),
    height: 3.1,
    hp: 2800,
    speed: 0.2,
    damage: 110,
    attackRate: 1,
  },
};

export const WAVES: WaveDef[] = [
  { duration: 20, zombies: ["walker", "walker", "walker"] },
  { duration: 22, zombies: ["crawler", "walker", "walker", "crawler", "walker", "bruiser"] },
  { duration: 24, zombies: ["walker", "bruiser", "walker", "bruiser", "crawler", "bruiser"] },
  { duration: 26, zombies: ["crawler", "warlock", "runner", "crawler", "warlock", "walker", "runner", "crawler"] },
  { duration: 28, zombies: ["walker", "engineer", "brute", "engineer", "walker", "crawler", "engineer", "walker"] },
  { duration: 30, zombies: ["crawler", "runner", "warlock", "crawler", "runner", "warlock", "crawler", "warlock", "runner", "crawler"] },
  {
    duration: 34,
    zombies: ["walker", "brute", "engineer", "armored", "engineer", "walker", "brute", "runner", "warlock", "walker"],
  },
  {
    duration: 44,
    zombies: ["crawler", "runner", "armored", "brute", "titan", "armored", "brute", "runner", "crawler", "runner"],
  },
];

/**
 * 关卡：和原版一样「先解锁少量卡，再逐关放开」。
 * cards 是累计解锁的卡池，HUD 再按 CARD_ORDER 过滤成固定顺序。
 */
export const LEVELS: LevelDef[] = [
  {
    name: "前院巡逻",
    difficulty: "简单",
    startSun: 150,
    cards: ["sunbloom", "pots", "gatling"],
    waves: WAVES.slice(0, 2),
  },
  {
    name: "加固防线",
    difficulty: "普通",
    startSun: 175,
    cards: ["sunbloom", "pots", "gatling", "ironleaf", "cacti_small", "cannon"],
    waves: WAVES.slice(2, 4),
  },
  {
    name: "全面进攻",
    difficulty: "困难",
    startSun: 200,
    cards: [
      "sunbloom",
      "pots",
      "gatling",
      "ironleaf",
      "cacti_small",
      "cannon",
      "yucca",
      "monstera",
      "laser",
      "zzplant_medium",
    ],
    waves: WAVES.slice(4, 6),
  },
  {
    name: "最终决战",
    difficulty: "噩梦",
    startSun: 250,
    cards: [...CARD_ORDER],
    waves: WAVES.slice(6, 8),
  },
];

export const SCENERY = {
  house: asset("/houses/house.gltf"),
  fence: asset("/houses/fence_straight.gltf"),
  mailbox: asset("/houses/mailbox.gltf"),
  doormat: asset("/houses/doormat.gltf"),
  boots: asset("/houses/boots.gltf"),
  package: asset("/houses/package.gltf"),
  tree1: asset("/tree_1.glb"),
  tree2: asset("/tree_2.glb"),
  rock1: asset("/rock_1.glb"),
  rock2: asset("/rock_2.glb"),
  rock3: asset("/rock_3.glb"),
  grass: asset("/grass_blades_1.glb"),
  grass2: asset("/grass_blades_2.glb"),
  grass3: asset("/grass_blades_3.glb"),
  grass4: asset("/grass_blades_4.glb"),
  balloon: asset("/balloon_red.glb"),
  // 纯装饰：散在院子里的几株植物
  cactusA: asset("/plants/cactus_A.gltf"),
  cactusC: asset("/plants/cactus_C.gltf"),
  zzplantSmall: asset("/plants/zzplant_plant_small_potted.gltf"),
} as const;
