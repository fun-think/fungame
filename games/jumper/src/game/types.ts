export type Phase =
  | "ready"
  | "playing"
  | "charging"
  | "jumping"
  | "falling"
  | "gameover";

export type PlatformShape = "disc" | "box" | "octagon" | "gift" | "stack";

export type Side = "left" | "right";

export interface Vec2 {
  x: number;
  z: number;
}

export interface Platform {
  id: number;
  x: number;
  z: number;
  shape: PlatformShape;
  /** 落点判定半径；方形平台表示半边长。 */
  radius: number;
  color: string;
  topColor: string;
  accent: string;
  height: number;
  side: Side;
  ornament: number;
}

export interface Jump {
  from: Vec2;
  to: Vec2;
  dir: Vec2;
  power: number;
  distance: number;
  duration: number;
  height: number;
  landed: boolean;
  perfect: boolean;
  targetId: number;
  spin: number;
  startedAt: number;
}

export type GameEventType = "land" | "perfect" | "bump" | "miss" | "gameover";

export interface GameEvent {
  id: number;
  type: GameEventType;
  points: number;
  x: number;
  z: number;
  perfect: boolean;
}

export interface PlayerPos {
  x: number;
  z: number;
}
