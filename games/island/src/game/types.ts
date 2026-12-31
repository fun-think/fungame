/** 荒岛英雄 · ISLAND HERO — 核心类型定义（引擎 / 渲染 / UI 共用，纯 TS 无 DOM 依赖）。 */

export type Phase = "menu" | "playing" | "paused" | "over";
export type Difficulty = "easy" | "veteran" | "maniac";
export type RunResult = "victory" | "defeat";

export type WeaponId = "pistol" | "rifle" | "shotgun" | "sniper" | "molotov";
export type GunId = Exclude<WeaponId, "molotov">;
export type EnemyType = "militia" | "heavy" | "sniper" | "boss";
export type EnemyAI = "patrol" | "investigate" | "combat" | "search" | "alarm" | "dead";
export type OutpostId = "cove" | "sawmill" | "lighthouse" | "keep";
export type PerkId =
  | "marksman"
  | "steady"
  | "ghost"
  | "suppressor"
  | "scavenger"
  | "pyromaniac"
  | "medic"
  | "eagle"
  | "armor";
export type PickupKind = "ammo" | "med" | "chest";

export type SfxName =
  | "pistol_fire"
  | "rifle_fire"
  | "shotgun_fire"
  | "sniper_fire"
  | "enemy_shot"
  | "enemy_sniper"
  | "reload"
  | "empty"
  | "switch"
  | "molotov_throw"
  | "molotov_break"
  | "melee_hit"
  | "takedown"
  | "hit"
  | "headshot"
  | "kill"
  | "hurt"
  | "heartbeat"
  | "heal"
  | "pickup"
  | "chest"
  | "alarm"
  | "alarm_break"
  | "explosion"
  | "barrel_ping"
  | "splash"
  | "footstep_1"
  | "footstep_2"
  | "footstep_3"
  | "fire_loop"
  | "fire_ignite"
  | "flag_raise"
  | "outpost_liberated"
  | "levelup"
  | "choose"
  | "victory"
  | "defeat"
  | "ui"
  | "ui_back";

/** 每帧输入：move / fire / ads 等为按住状态；jump / reload / interact 等为边沿触发。 */
export interface StepInput {
  /** -1 左 .. 1 右 */
  moveX: number;
  /** -1 后 .. 1 前 */
  moveZ: number;
  fire: boolean;
  ads: boolean;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  reload: boolean;
  switchWeapon: boolean;
  /** 直接选择武器槽（0..4 对应 WEAPON_ORDER），null 表示无 */
  select: number | null;
  interact: boolean;
  melee: boolean;
  throwable: boolean;
  heal: boolean;
  binoc: boolean;
}

export const IDLE_STEP: StepInput = {
  moveX: 0,
  moveZ: 0,
  fire: false,
  ads: false,
  jump: false,
  crouch: false,
  sprint: false,
  reload: false,
  switchWeapon: false,
  select: null,
  interact: false,
  melee: false,
  throwable: false,
  heal: false,
  binoc: false,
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
  maxHp: number;
  onGround: boolean;
  /** 蹲伏插值 0..1 */
  crouchT: number;
  walkPhase: number;
  medkits: number;
  maxMedkits: number;
  firebombs: number;
  maxFirebombs: number;
  healCd: number;
  meleeCd: number;
  throwCd: number;
  binoc: boolean;
  lastDamageT: number;
  stepDist: number;
}

export interface WeaponState {
  id: WeaponId;
  owned: boolean;
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadT: number;
  cooldown: number;
}

export interface EnemyState {
  id: number;
  type: EnemyType;
  outpost: OutpostId;
  x: number;
  y: number;
  z: number;
  /** 固定高度（狙击塔上）时使用 */
  fixedY: boolean;
  yaw: number;
  /** 初始朝向（站岗扫描基准） */
  baseYaw: number;
  hp: number;
  maxHp: number;
  state: EnemyAI;
  stateT: number;
  awareness: number;
  active: boolean;
  /** 巡逻路线（<=1 表示原地站岗） */
  patrol: [number, number][];
  wpIndex: number;
  pauseT: number;
  lastKnownX: number;
  lastKnownZ: number;
  investigateX: number;
  investigateZ: number;
  lostT: number;
  lookT: number;
  searchT: number;
  /** 射击状态 */
  fireCd: number;
  burstLeft: number;
  burstT: number;
  aimT: number;
  strafeDir: number;
  strafeT: number;
  stagger: number;
  flash: number;
  shotFlash: number;
  /** 每次开火递增，供渲染层与帧率无关地触发 Shoot 动画 */
  shotSeq: number;
  tagT: number;
  dead: boolean;
  deadT: number;
  headshot: boolean;
  /** Boss 专属 */
  phase2: boolean;
  summonA: boolean;
  summonB: boolean;
  grenadeCd: number;
  attackCount: number;
  /** 是否能跑向警报箱 */
  alarmRunner: boolean;
  stuckT: number;
  sidestepT: number;
  sidestepX: number;
  sidestepZ: number;
}

export interface Collider {
  id: number;
  kind: "box" | "barrel" | "alarm" | "post";
  x: number;
  z: number;
  /** 底部高度 / 顶部高度（世界 y） */
  y0: number;
  y1: number;
  hx: number;
  hz: number;
  rot: number;
  /** 可破坏物（油桶 / 警报箱） */
  hp: number;
  maxHp: number;
  dead: boolean;
  outpost?: OutpostId;
  /** 木箱等非破坏性的外观类型 */
  shootable: boolean;
  hitT: number;
}

export interface OutpostState {
  id: OutpostId;
  liberated: boolean;
  /** 守军已清空，可升旗 */
  flagReady: boolean;
  alarmTriggered: boolean;
  alarmDisabled: boolean;
  alerted: boolean;
  silent: boolean;
  /** 玩家已接近并触发过提示 */
  discovered: boolean;
  alarmX: number;
  alarmZ: number;
  alarmY: number;
  flagX: number;
  flagZ: number;
  flagY: number;
  raisedT: number;
  /** 已被击倒的守军统计由引擎 kill 统计维护 */
  pendingWave: { at: number; count: number } | null;
  alarmT: number;
}

export interface PickupState {
  id: number;
  kind: PickupKind;
  outpost: OutpostId;
  x: number;
  y: number;
  z: number;
  taken: boolean;
}

export interface Throwable {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
}

export interface GrenadeWarn {
  id: number;
  x: number;
  z: number;
  t: number;
  total: number;
}

export interface RunStats {
  kills: number;
  headshots: number;
  stealthKills: number;
  chests: number;
  outposts: number;
  silentOutposts: number;
  shots: number;
  hits: number;
  damageTaken: number;
  alarmCount: number;
}

export type FxEvent =
  | { type: "shot"; weapon: WeaponId; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number; dist: number; hit: "enemy" | "world" | "water" | "none"; hx: number; hy: number; hz: number; crit: boolean }
  | { type: "enemyShot"; ex: number; ey: number; ez: number; tx: number; ty: number; tz: number; hit: boolean; sniper: boolean }
  | { type: "impact"; kind: "dust" | "water" | "wood" | "metal" | "spark"; x: number; y: number; z: number }
  | { type: "explosion"; x: number; y: number; z: number; radius: number; fire: boolean }
  | { type: "fireIgnite"; x: number; z: number; radius: number }
  | { type: "molotov"; x: number; y: number; z: number; vx: number; vy: number; vz: number }
  | { type: "heal"; x: number; y: number; z: number }
  | { type: "pickup"; kind: PickupKind; x: number; y: number; z: number }
  | { type: "takedown"; x: number; y: number; z: number }
  | { type: "enemyDied"; id: number; kind: EnemyType; x: number; y: number; z: number; headshot: boolean; stealth: boolean; xp: number }
  | { type: "alarm"; x: number; y: number; z: number }
  | { type: "alarmBreak"; x: number; y: number; z: number }
  | { type: "flagRaise"; outpost: OutpostId; x: number; y: number; z: number }
  | { type: "outpostLiberated"; outpost: OutpostId; silent: boolean; x: number; y: number; z: number }
  | { type: "waveIncoming"; outpost: OutpostId; count: number; delay: number }
  | { type: "waveSpawn"; outpost: OutpostId; count: number; x: number; y: number; z: number }
  | { type: "grenadeWarn"; id: number; x: number; z: number }
  | { type: "grenadeBoom"; id: number; x: number; z: number }
  | { type: "bossPhase"; phase2: boolean }
  | { type: "outpostCleared"; outpost: OutpostId }
  | { type: "hitmarker"; crit: boolean; kill: boolean }
  | { type: "hurt"; amount: number; fromX: number; fromZ: number }
  | { type: "noise"; x: number; z: number; radius: number };

export interface EngineEvent {
  type: "sfx";
  name: SfxName;
  vol?: number;
  rate?: number;
}
export type EngineOut = FxEvent | EngineEvent;

/** 准星 / 命中反馈 */
export interface HitFeedback {
  id: number;
  crit: boolean;
  kill: boolean;
}

export interface Callout {
  id: number;
  titleKey: string;
  subKey?: string;
  vars?: Record<string, string | number>;
  tone: "gold" | "teal" | "red" | "white";
}

export interface FeedItem {
  id: number;
  key: string;
  vars?: Record<string, string | number>;
  tone: "gold" | "red" | "teal" | "white";
}

export interface Marker {
  id: string;
  kind: "tag" | "flag" | "alarm" | "boss" | "chest" | "sniper" | "reinf";
  /** 屏幕百分比坐标 */
  sx: number;
  sy: number;
  onScreen: boolean;
  dist: number;
  edgeDeg?: number;
  hp?: number;
  maxHp?: number;
  outpost?: OutpostId;
  ready?: boolean;
  type?: EnemyType;
}

export interface CompassItem {
  id: string;
  kind: "flag" | "alarm" | "boss" | "chest";
  /** 相对视角的方位角（弧度，0=正前，右为正） */
  rel: number;
  dist: number;
  ready?: boolean;
  outpost?: OutpostId;
}

export interface PromptInfo {
  kind: "flag" | "flagLocked" | "chest" | "ammo" | "med" | "takedown" | "alarm";
  labelKey: string;
}

export interface ResultSummary {
  victory: boolean;
  difficulty: Difficulty;
  score: number;
  xp: number;
  best: number;
  newBest: boolean;
  rank: "S" | "A" | "B" | "C";
  time: number;
  kills: number;
  headshots: number;
  stealthKills: number;
  outposts: number;
  silentOutposts: number;
  chests: number;
  level: number;
  shots: number;
  hits: number;
}

export interface OutpostBrief {
  id: OutpostId;
  liberated: boolean;
  flagReady: boolean;
  alarmTriggered: boolean;
  alarmDisabled: boolean;
  alerted: boolean;
  silent: boolean;
  alive: number;
  total: number;
  pendingReinforce: number;
}
