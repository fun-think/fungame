/** 星环飞车 · COSMIC KART GP — 核心数据类型（纯逻辑层，不依赖 React / Three 渲染）。 */

export type CcClass = 50 | 100 | 150;
export type Mode = "gp" | "single";
export type Phase = "menu" | "playing" | "paused" | "over";
export type RaceScreen = "countdown" | "racing" | "raceResult" | "cupResult";

export type CupId = "lime" | "flame" | "star" | "rainbow";

export type AnimalKind = "fox" | "panda" | "penguin" | "frog" | "unicorn" | "dino" | "cat" | "robot";

export interface CharacterDef {
  id: string;
  name: string;
  en: string;
  title: string;
  animal: AnimalKind;
  /** 车身主色、辅色、角色主色、装饰色 */
  body: string;
  trim: string;
  fur: string;
  accent: string;
  /** 展示用 1..5 星属性 */
  stars: { speed: number; accel: number; handling: number; drift: number; weight: number };
  /** 物理修正（围绕 1.0） */
  mods: { speed: number; accel: number; handling: number; drift: number; weight: number };
  blurb: string;
}

export type ThemeId =
  | "meadow"
  | "beach"
  | "candy"
  | "flower"
  | "volcano"
  | "desert"
  | "ice"
  | "neon"
  | "sky"
  | "ocean"
  | "factory"
  | "space"
  | "starway"
  | "aurora"
  | "sakura"
  | "rainbow";

export type PropKind =
  | "tree"
  | "pine"
  | "palm"
  | "mushroom"
  | "flower"
  | "windmill"
  | "rock"
  | "candy"
  | "lollipop"
  | "donut"
  | "hut"
  | "pyramid"
  | "obelisk"
  | "cactus"
  | "volcano"
  | "crystal"
  | "building"
  | "neonSign"
  | "cloud"
  | "island"
  | "coral"
  | "gears"
  | "pipe"
  | "planet"
  | "satellite"
  | "starPillar"
  | "torii"
  | "lantern"
  | "rainbowArch"
  | "lighthouse"
  | "gate"
  | "pipeline"
  | "ruin"
  | "bubbleTree"
  | "asteroid";

export type ParticleKind = "petal" | "snow" | "ember" | "firefly" | "star" | "bubble" | "spark" | "leaf";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fog: string;
  sun: string;
  sunDir: [number, number, number];
  ambient: string;
  hemisphereSky: string;
  hemisphereGround: string;
  ground: string;
  groundAlt: string;
  road: string;
  roadDark: string;
  curbA: string;
  curbB: string;
  wallA: string;
  wallB: string;
  shoulder: string;
  accent: string;
  accent2: string;
  props: PropKind[];
  particles: ParticleKind;
  night: boolean;
  /** 赛道表面光泽 / 反光强度 */
  roadShine: number;
  /** 水面 / 熔岩 / 云海颜色 */
  water?: string;
  /** 彩虹渐变路面 */
  rainbow?: boolean;
}

export interface TrackShape {
  points?: number;
  radius?: number;
  sx?: number;
  sz?: number;
  rot?: number;
  a2?: number;
  p2?: number;
  a3?: number;
  p3?: number;
  a4?: number;
  p4?: number;
  a5?: number;
  p5?: number;
  a6?: number;
  p6?: number;
  elev?: number;
  elevPhase?: number;
  elev2?: number;
  elev2Phase?: number;
  elev3?: number;
  elev3Phase?: number;
}

export interface TrackFeatures {
  /** 道具箱横排（赛道进度 0..1） */
  boxes: number[];
  /** 金币弧线：进度、长度（0..1）、横向基准（-1..1）、波浪幅度 */
  coins: { at: number; len: number; lane: number; wave: number; count: number }[];
  /** 加速带：进度、横向位置（-1..1 的赛道半宽比例）、长度（米） */
  boosts: { at: number; lane: number; len: number }[];
  /** 跳台：进度、是否接滑翔翼 */
  ramps: { at: number; glider: boolean }[];
  /** 反重力区间 [start, end]（0..1） */
  anti: [number, number][];
}

export interface TrackDef {
  id: string;
  name: string;
  en: string;
  cup: CupId;
  theme: ThemeId;
  shape: TrackShape;
  halfWidth: number;
  laps: number;
  features: TrackFeatures;
  blurb: string;
  /** 难度 1..3（影响 AI 技巧与速度系数） */
  difficulty: 1 | 2 | 3;
}

export interface CupDef {
  id: CupId;
  name: string;
  en: string;
  tagline: string;
  color: string;
  color2: string;
  image: string;
  tracks: string[];
  bgm: string;
  icon: string;
}

export interface CupStanding {
  id: string;
  pts: number;
  racePts: number[];
  bestPlace: number;
}

export interface RaceResultRow {
  id: string;
  name: string;
  isPlayer: boolean;
  place: number;
  points: number;
  score: number;
  finishTime: number;
  bestLap: number;
  topSpeed: number;
  drifts: number;
  tricks: number;
  hits: number;
  finished: boolean;
}

export interface RaceResultInfo {
  trackId: string;
  trackName: string;
  cc: CcClass;
  mode: Mode;
  rows: RaceResultRow[];
  playerPlace: number;
  playerPoints: number;
  playerScore: number;
  playerBestLap: number;
  playerTime: number;
  playerNewBestLap: boolean;
  standings: CupStanding[];
  raceIndex: number;
  raceCount: number;
  isFinal: boolean;
  seed: number;
}

export interface FinalResultInfo {
  mode: Mode;
  cupId: CupId;
  cupName: string;
  cc: CcClass;
  place: number;
  totalScore: number;
  rows: CupStanding[];
  playerChar: string;
  topSpeed: number;
  totalDrifts: number;
  totalTricks: number;
  totalHits: number;
  totalCoins: number;
  bestLap: number;
  newRecord: boolean;
  prevBest: number;
}

export interface Records {
  bestScore: number;
  bestGP: number;
  wins: number;
  races: number;
  bestLapByTrack: Record<string, number>;
  cupBest: Partial<Record<string, number>>;
  /** 玩家最近一次选择的角色 / 引擎级别 */
  characterId: string;
  cc: CcClass;
  autoAccel: boolean;
}

export interface HudRacer {
  id: string;
  name: string;
  isPlayer: boolean;
  place: number;
  dist: number;
  s: number;
  x: number;
  lap: number;
  finished: boolean;
  color: string;
  anti: boolean;
}

export interface HudSnapshot {
  raceTime: number;
  countdown: number;
  lap: number;
  totalLaps: number;
  place: number;
  totalRacers: number;
  speedKmh: number;
  coins: number;
  item: string | null;
  itemCount: number;
  roulette: number;
  driftCharge: number;
  driftTier: number;
  drifting: boolean;
  boostTime: number;
  starTime: number;
  airborne: boolean;
  gliding: boolean;
  anti: boolean;
  shockTime: number;
  spinTime: number;
  wrongWay: number;
  lastLapTime: number | null;
  bestLap: number | null;
  finalLap: boolean;
  targeting: boolean;
  racers: HudRacer[];
  playerS: number;
  playerX: number;
}
