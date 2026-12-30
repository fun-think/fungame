/** 核心类型定义（引擎 / 渲染 / UI 共用）。 */
export type Phase = "menu" | "playing" | "paused" | "over";
export type CameraMode = "fps" | "tps";
export type RunResult = "victory" | "defeat";
export type RoomType = "combat" | "elite" | "supply" | "shop" | "event" | "rest" | "boss";
export type RoomPhase = "intro" | "fighting" | "break" | "reward" | "event" | "cleared" | "floorClear";
export type WeaponId = "pulse_rifle" | "scatter_shotgun" | "rail_sniper";
export type EnemyType = "striker" | "gunner" | "bulwark" | "wisp" | "crawler" | "sentinel" | "reaper" | "core";
export type BossType = "sentinel" | "reaper" | "core";
export type Rarity = "common" | "rare" | "epic" | "legendary";
export type WeaponAffixId = "rapid" | "hollow" | "extended" | "quickload" | "piercing" | "weakpoint" | "volatile_round" | "vampiric_round";
export type EventId = "gambler" | "recycler" | "medbay" | "rift_bet";
export type PedestalKind = "weapon" | "chip" | "heal";
export type ChipId =
  | "hollow_point"
  | "weak_spots"
  | "trigger"
  | "extended_mag"
  | "fast_hands"
  | "adrenaline"
  | "phase_dash"
  | "nanoweave"
  | "vampiric"
  | "volatile"
  | "glass_cannon"
  | "light_step";

/** 每帧输入（由 input.ts 组装；jump / dash / reload / switchWeapon / interact 为边沿触发）。 */
export interface StepInput {
  /** -1 左 .. 1 右 */
  moveX: number;
  /** -1 后 .. 1 前 */
  moveZ: number;
  fire: boolean;
  ads: boolean;
  jump: boolean;
  dash: boolean;
  reload: boolean;
  switchWeapon: boolean;
  interact: boolean;
}

export const IDLE_STEP: StepInput = {
  moveX: 0,
  moveZ: 0,
  fire: false,
  ads: false,
  jump: false,
  dash: false,
  reload: false,
  switchWeapon: false,
  interact: false,
};

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  onGround: boolean;
  dashT: number;
  dashCd: number;
  dashDx: number;
  dashDz: number;
  invuln: number;
  walkPhase: number;
}

export interface WeaponState {
  id: WeaponId;
  rarity: Rarity;
  affixes: WeaponAffixId[];
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadT: number;
  cooldown: number;
}

export type EnemyAIState = "chase" | "windup" | "recover" | "move" | "aim" | "burst" | "cast";

export interface EnemyState {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  state: EnemyAIState;
  stateT: number;
  /** 进入当前 AI 状态后经过的秒数（渲染动画用） */
  stateAge: number;
  attackCd: number;
  strafeDir: number;
  strafeT: number;
  burstLeft: number;
  burstT: number;
  flash: number;
  stagger: number;
  spawnT: number;
  dead: boolean;
  deadT: number;
  /** 精英词缀：更大、更硬、分数 ×3 */
  elite: boolean;
  /** 重装兵护盾值 */
  shield: number;
  shieldBroken: boolean;
  /** Boss：攻击序号 / 二阶段 */
  attackIdx: number;
  phase2: boolean;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  dmg: number;
  life: number;
  /** 追踪导弹 */
  homing: boolean;
  turnRate: number;
  radius: number;
  color: number;
}

export interface Tracer {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  t: number;
  life: number;
  enemy: boolean;
  color: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  gravity: number;
}

export interface DoorState {
  id: number;
  type: RoomType;
  x: number;
  z: number;
  /** 面向房间中心的朝向（渲染传送门用） */
  rotY: number;
}

export interface PedestalState {
  id: number;
  kind: PedestalKind;
  /** kind = weapon 时的武器原型 */
  weapon: WeaponId;
  rarity: Rarity;
  affixes: WeaponAffixId[];
  /** kind = chip 时的芯片 */
  chip?: ChipId;
  /** 0 = 免费（补给房）；>0 = 商店售价（合金） */
  price: number;
  x: number;
  z: number;
  taken: boolean;
}

export type EngineEvent =
  | { type: "shot" }
  | { type: "empty" }
  | { type: "reloadStart" }
  | { type: "reloadEnd" }
  | { type: "hit"; crit: boolean }
  | { type: "kill"; crit: boolean }
  | { type: "hurt"; hp: number }
  | { type: "dash" }
  | { type: "spawn"; enemy: EnemyType }
  | { type: "enemyShoot" }
  | { type: "waveStart"; wave: number; waves: number }
  | { type: "waveClear"; wave: number }
  | { type: "roomEnter"; room: RoomType; index: number; total: number }
  | { type: "roomClear"; room: RoomType }
  | { type: "chipChoice"; options: ChipId[] }
  | { type: "chipChosen"; chip: ChipId }
  | { type: "weaponPickup"; weapon: WeaponId }
  | { type: "weaponSwitch"; weapon: WeaponId }
  | { type: "heal"; amount: number }
  | { type: "explode" }
  | { type: "shieldHit" }
  | { type: "shieldBreak" }
  | { type: "bossSpawn"; boss: BossType }
  | { type: "bossPhase" }
  | { type: "floorClear"; floor: number }
  | { type: "nextFloor"; floor: number }
  | { type: "buy"; kind: PedestalKind }
  | { type: "deny" }
  | { type: "eventOpen"; id: EventId }
  | { type: "eventResolved"; id: EventId; option: number }
  | { type: "revive" }
  | { type: "victory" }
  | { type: "defeat" };

export interface Collider {
  id: string;
  kind: "wall" | "pillar" | "crate" | "prop";
  x: number;
  z: number;
  hx: number;
  hz: number;
  y0: number;
  y1: number;
  blocksSight: boolean;
}

export interface Box3 {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}
