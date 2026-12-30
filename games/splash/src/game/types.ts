import type { ObstacleKind, PickupKind } from "./constants";

export type GameStatus = "menu" | "playing" | "over";
export type Action = "left" | "right" | "jump";

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  lane: number;
  x: number;
  z: number;
  /** 已被撞过（同一障碍不重复扣血） */
  hit: boolean;
  seed: number;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  lane: number;
  x: number;
  y: number;
  z: number;
  taken: boolean;
  seed: number;
}

export interface PlayerState {
  lane: number;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  /** 受击后的无敌剩余时间（秒） */
  invuln: number;
  /** 视觉侧倾（-0.42..0.42，弧度） */
  lean: number;
}

export type GameEvent =
  | { type: "start" }
  | { type: "lane"; from: number; to: number; dir: -1 | 1 }
  | { type: "jump"; x: number }
  | { type: "land"; x: number; impact: number; heavy: boolean }
  | { type: "collect"; kind: PickupKind; x: number; y: number; z: number; combo: number; mult: number; points: number; healed: boolean; milestone: number }
  | { type: "hit"; kind: ObstacleKind; x: number; y: number; z: number; hearts: number; combo: number }
  | { type: "crash"; kind: ObstacleKind; x: number; y: number; z: number }
  | { type: "speedup"; tier: number; name: string }
  | { type: "combo-lost"; combo: number };

export interface HudSnapshot {
  score: number;
  distance: number;
  starfish: number;
  ducks: number;
  hearts: number;
  combo: number;
  mult: number;
  /** 连击窗口剩余比例 0..1（给 HUD 倒计时条用） */
  comboRatio: number;
  speedTier: number;
  maxCombo: number;
  speed: number;
}

export interface EngineSnapshot extends HudSnapshot {
  status: GameStatus;
  time: number;
  travel: number;
  pickupScore: number;
  comboLeft: number;
  invuln: number;
  player: PlayerState;
  obstacles: ObstacleEntity[];
  pickups: PickupEntity[];
  seed: number;
  rowIndex: number;
  lastPattern: string | undefined;
  /** 本局到达过的最高速度档 */
  maxSpeedTier: number;
}
