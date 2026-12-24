export type TeamId = "home" | "away";
export type MatchPhase =
  | "menu"
  | "kickoff"
  | "playing"
  | "paused"
  | "celebrating"
  | "ended";

export type Difficulty = "casual" | "pro" | "legend";
export type PlayerRole = "gk" | "df" | "mf" | "fw";

export interface Vec2 {
  x: number;
  z: number;
}

export interface Player {
  id: string;
  team: TeamId;
  role: PlayerRole;
  number: number;
  /** base formation slot in the team's own attacking frame */
  base: Vec2;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  stamina: number;
  radius: number;
  /** current locomotion speed, used by the animator */
  speed: number;
  /** countdown for the one-off kick animation */
  kickAnim: number;
  kickCooldown: number;
  tackleTimer: number;
  tackleCooldown: number;
  stun: number;
  dive: number;
  diveTimer: number;
  isUser: boolean;
  /** AI decision cadence */
  thinkTimer: number;
  /** player-level move target, recomputed by the AI */
  target: Vec2;
  /** goalkeeper distribution timer */
  holdTimer: number;
  /** whether the current target was computed while in possession */
  attacking: boolean;
}

export interface Ball {
  pos: Vec2;
  height: number;
  vel: Vec2;
  vy: number;
  ownerId: string | null;
  lastKickerId: string | null;
  lastKickerTeam: TeamId | null;
  lastKickTime: number;
  /** rolling visual rotation is handled in the renderer */
  roll: Vec2;
}

export interface MatchEvent {
  kind:
    | "kick"
    | "pass"
    | "goal"
    | "save"
    | "tackle"
    | "wall"
    | "post"
    | "whistle"
    | "pickup";
  pos: Vec2;
  power?: number;
  team?: TeamId;
}

export interface FxEvent {
  kind: "kick" | "goal" | "save" | "tackle" | "wall" | "post" | "confetti";
  pos: Vec2;
  height?: number;
  power?: number;
  team?: TeamId;
}

export interface MiniDot {
  x: number;
  z: number;
  team: TeamId;
  role: PlayerRole;
  user: boolean;
}

export interface MatchSnapshot {
  phase: MatchPhase;
  scoreHome: number;
  scoreAway: number;
  clock: number;
  userPlayerId: string | null;
  userNumber: number;
  userRole: PlayerRole | null;
  possession: TeamId | null;
  stamina: number;
  power: number;
  charging: boolean;
  goalTeam: TeamId | null;
  shotsHome: number;
  shotsAway: number;
  possessionHome: number;
  possessionAway: number;
  countdown: number;
  minimap: { players: MiniDot[]; ball: { x: number; z: number } };
}

export interface DifficultyConfig {
  label: string;
  blurb: string;
  speed: number;
  reaction: number;
  shootRange: number;
  shootWill: number;
  passSkill: number;
  tackleSkill: number;
  gkSkill: number;
  spread: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyConfig> = {
  casual: {
    label: "休闲",
    blurb: "慢节奏 · 宽松防守",
    speed: 0.9,
    reaction: 0.34,
    shootRange: 6.8,
    shootWill: 0.42,
    passSkill: 0.68,
    tackleSkill: 0.4,
    gkSkill: 0.62,
    spread: 0.13,
  },
  pro: {
    label: "标准",
    blurb: "真实对抗 · 推荐",
    speed: 1,
    reaction: 0.2,
    shootRange: 7.9,
    shootWill: 0.6,
    passSkill: 0.82,
    tackleSkill: 0.62,
    gkSkill: 0.82,
    spread: 0.075,
  },
  legend: {
    label: "职业",
    blurb: "高压逼抢 · 精准射术",
    speed: 1.08,
    reaction: 0.11,
    shootRange: 9.2,
    shootWill: 0.9,
    passSkill: 0.93,
    tackleSkill: 0.8,
    gkSkill: 0.94,
    spread: 0.04,
  },
};
