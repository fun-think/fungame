/** 焰雷对决 · 核心数据类型 */

export type Side = 0 | 1;
export type FighterId = "yan" | "lei";
export type Difficulty = "rookie" | "fighter" | "master";
export type GameMode = "cpu" | "2p";

export type MoveId =
  | "jab"
  | "lowJab"
  | "kick"
  | "heavy"
  | "launcher"
  | "sweep"
  | "airKick"
  | "fireball"
  | "uppercut"
  | "super";

export type HitLevel = "low" | "mid" | "overhead";

export interface MoveDef {
  id: MoveId;
  name: string;
  nameEn: string;
  startup: number; // frames before active
  active: number; // active frames
  recovery: number; // recovery frames after active
  damage: number;
  hitstun: number;
  blockstun: number;
  range: number; // max forward center distance (m)
  hitLow: number; // band relative to attacker feet (in heights H)
  hitHigh: number;
  pushX: number; // knockback impulse (m/s-ish)
  launchY?: number; // upward velocity m/s
  knockdown?: boolean;
  level: HitLevel;
  meterGain: number;
  meterCost: number;
  hitstop: number;
  light?: boolean;
  air?: boolean;
  cancelable?: boolean; // can cancel into special / super on contact
  bonus?: Partial<Record<FighterId, number>>;
}

export type FState =
  | "idle"
  | "walk"
  | "dash"
  | "crouch"
  | "guard"
  | "jump"
  | "attack"
  | "super"
  | "hitstun"
  | "blockstun"
  | "knockdown"
  | "getup"
  | "ko"
  | "win"
  | "lose";

export interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  guard: boolean;
  light: boolean;
  heavy: boolean;
  kick: boolean;
  special: boolean;
  uppercut: boolean;
  super: boolean;
}

export type BufferAction = "light" | "heavy" | "kick" | "special" | "uppercut" | "super";

export interface FighterState {
  side: Side;
  id: FighterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  meter: number;
  state: FState;
  stateFrame: number;
  move: MoveDef | null;
  moveFrame: number;
  moveHitDone: boolean;
  moveConnected: "none" | "hit" | "block";
  crouching: boolean; // visual / hurtbox flag while crouch or crouch-guard / low attacks
  blocking: boolean; // currently holding guard
  crouchGuard: boolean; // 当前处于蹲防
  hitstun: number;
  blockstun: number;
  invuln: number;
  airborne: boolean;
  airAttackUsed: boolean;
  hitstop: number;
  hitFlash: number;
  comboHits: number;
  comboDamage: number;
  comboTimer: number;
  maxCombo: number;
  damageDealt: number;
  roundsWon: number;
  dashDir: 1 | -1;
  dashFrame: number;
  lastTapDir: number;
  lastTapFrame: number;
  prevLeft: boolean;
  prevRight: boolean;
  prevUp: boolean;
  bufferAction: BufferAction | null;
  bufferFrame: number;
  superFrame: number;
  superStep: "freeze" | "rush" | "flurry" | "finish" | "recover" | "done";
  superHitIndex: number;
  superLocked: boolean;
  superBlocked: boolean;
  superConnected: boolean;
  landLag: number;
  koLanded: boolean;
  winPose: boolean;
}

export interface Projectile {
  id: number;
  owner: Side;
  kind: "fire" | "thunder";
  x: number;
  y: number;
  vx: number;
  radius: number;
  damage: number;
  hitstun: number;
  blockstun: number;
  chip: number;
  hitstop: number;
  age: number;
  alive: boolean;
}

export type MatchPhase = "idle" | "intro" | "fight" | "ko" | "roundOver" | "matchOver";

export interface MatchConfig {
  mode: GameMode;
  difficulty: Difficulty;
  playerId: FighterId;
  opponentId: FighterId;
}

export interface MatchResult {
  winner: Side;
  playerWon: boolean;
  score: number;
  roundsWon: [number, number];
  roundsPlayed: number;
  timeUsed: number;
  maxCombo: number;
  damageDealt: number;
  hpLeft: number;
  perfect: boolean;
  difficulty: Difficulty;
  mode: GameMode;
  playerId: FighterId;
  opponentId: FighterId;
}

export type GameEvent =
  | { type: "round-announce"; round: number }
  | { type: "fight"; round: number }
  | { type: "whoosh"; side: Side; move: MoveId }
  | { type: "hit"; attacker: Side; victim: Side; move: MoveId; damage: number; blocked: boolean; x: number; y: number; heavy: boolean; launch: boolean; ko: boolean; facing: 1 | -1 }
  | { type: "projectile-spawn"; side: Side; x: number; y: number; kind: "fire" | "thunder"; facing: 1 | -1 }
  | { type: "projectile-clash"; x: number; y: number }
  | { type: "projectile-end"; x: number; y: number; kind: "fire" | "thunder" }
  | { type: "super-start"; side: Side; facing: 1 | -1 }
  | { type: "super-hit"; side: Side; index: number; x: number; y: number; heavy: boolean }
  | { type: "super-end"; side: Side; connected: boolean }
  | { type: "jump"; side: Side }
  | { type: "land"; side: Side; hard: boolean }
  | { type: "dash"; side: Side; dir: 1 | -1 }
  | { type: "guard"; side: Side }
  | { type: "ko"; winner: Side | null; x: number; y: number; reason: "ko" | "time" }
  | { type: "round-end"; winner: Side | null; round: number; reason: "ko" | "time"; perfect: boolean }
  | { type: "match-end"; result: MatchResult };

export interface EngineEventsSink {
  push(ev: GameEvent): void;
}
