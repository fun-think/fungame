export type GameStatus = "menu" | "playing" | "paused" | "won" | "lost";

export type PlantRole = "producer" | "turret";

export type ZombieState = "walk" | "attack" | "dead";

/** 程序化子弹造型 */
export type BulletKind = "bolt" | "laser" | "shell" | "rocket";

export interface Cell {
  row: number;
  col: number;
}

export interface PlantDef {
  id: string;
  name: string;
  role: PlantRole;
  cost: number;
  cooldown: number;
  hp: number;
  /** 生产类植物使用外部 CC0 盆栽模型；炮塔为程序化模型，不需要 model */
  model?: string;
  height: number;
  color: string;
  damage?: number;
  fireRate?: number;
  projectileSpeed?: number;
  sunRate?: number;
  bulletKind?: BulletKind;
  bulletScale?: number;
  splash?: number;
  /** 不发射子弹、直接命中任意一行里最靠前的僵尸（全能塔） */
  allLanes?: boolean;
}

export interface ZombieDef {
  id: string;
  name: string;
  height: number;
  hp: number;
  speed: number;
  damage: number;
  attackRate: number;
}

export interface WaveDef {
  duration: number;
  zombies: string[];
}

/** 一个关卡：起始阳光、可用卡池、波次。卡池只增不减，越往后解锁越多 */
export interface LevelDef {
  name: string;
  difficulty: string;
  startSun: number;
  cards: string[];
  waves: WaveDef[];
}

export interface PlantEntity {
  id: number;
  defId: string;
  row: number;
  col: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  fireTimer: number;
  produceTimer: number;
  recoil: number;
  sway: number;
}

export interface ZombieEntity {
  id: number;
  defId: string;
  row: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  state: ZombieState;
  targetId: number | null;
  attackTimer: number;
  deadTimer: number;
  flash: number;
}

export interface ProjectileEntity {
  id: number;
  row: number;
  x: number;
  y: number;
  z: number;
  damage: number;
  speed: number;
  bulletKind: BulletKind;
  scale: number;
  splash: number;
}

export interface SunEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  targetY: number;
  value: number;
  life: number;
}

export interface FlyingSun {
  id: number;
  value: number;
  x: number;
  y: number;
}

export interface MowerEntity {
  id: number;
  row: number;
  x: number;
  state: "idle" | "running";
}
