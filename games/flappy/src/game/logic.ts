import { CFG } from "./constants";
import { range, type Rng } from "./rng";

/** 游戏阶段：待机（悬浮）→ 游戏中 → 已死亡 */
export type Phase = "ready" | "playing" | "dead";

/** 一根水管的状态（x 为柱体中心，gapY 为间隙中心，gapH 为间隙高度） */
export interface PipeState {
  x: number;
  gapY: number;
  gapH: number;
  scored: boolean;
}

export type Medal = "none" | "bronze" | "silver" | "gold" | "platinum";

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 分数越高滚动越快（有上限）。 */
export function speedFor(score: number): number {
  return Math.min(CFG.speedMax, CFG.speed0 + CFG.speedPerScore * Math.max(0, score));
}

/** 分数越高间隙越窄（有下限）。 */
export function gapFor(score: number): number {
  return Math.max(CFG.gapMin, CFG.gap0 - CFG.gapPerScore * Math.max(0, score));
}

/** 间隙中心的合法取值范围 [lo, hi]，保证上下水管都露在视野内且不与地面/天花板相交。 */
export function gapBounds(gapH: number): readonly [number, number] {
  const lo = CFG.floorClear + gapH / 2;
  const hi = Math.max(lo, CFG.ceilingY - CFG.ceilingPad - gapH / 2);
  return [lo, hi] as const;
}

/**
 * 生成一根新水管。
 * 给出 prevGapY 时，间隙中心会被限制在上一根的 ±CFG.maxGapJump 之内
 * （再与合法范围求交），保证「下一根一定飞得到」。
 */
export function makePipe(x: number, score: number, rng: Rng, prevGapY?: number): PipeState {
  const gapH = gapFor(score);
  const [lo, hi] = gapBounds(gapH);
  const from = prevGapY === undefined ? lo : Math.max(lo, prevGapY - CFG.maxGapJump);
  const to = prevGapY === undefined ? hi : Math.min(hi, prevGapY + CFG.maxGapJump);
  return { x, gapY: range(rng, from, Math.max(from, to)), gapH, scored: false };
}

/**
 * 半隐式欧拉积分一步自由落体。
 * 返回 [新高度, 新竖直速度]。终端速度由 maxFall 截断。
 */
export function stepBird(
  y: number,
  vy: number,
  dt: number,
  gravity: number = CFG.gravity,
  maxFall: number = CFG.maxFall,
): readonly [number, number] {
  const v = Math.max(maxFall, vy + gravity * dt);
  return [y + v * dt, v] as const;
}

/** 判定半径（含容差）。 */
export function effectiveRadius(): number {
  return CFG.birdR * CFG.forgiveness;
}

/** 小鸟球体是否与水管（上段或下段）相交。 */
export function hitsPipe(birdX: number, birdY: number, r: number, p: PipeState): boolean {
  if (Math.abs(p.x - birdX) > CFG.pipeR + r) return false;
  const bottomTop = p.gapY - p.gapH / 2;
  const topBottom = p.gapY + p.gapH / 2;
  return birdY - r < bottomTop || birdY + r > topBottom;
}

/** 小鸟是否已擦到地面。 */
export function onGround(birdY: number, r: number): boolean {
  return birdY - r <= CFG.groundY;
}

/** 水管从小鸟右侧跨过小鸟的瞬间（用于计分，避免同帧多次计分）。 */
export function crossed(birdX: number, prevX: number, x: number): boolean {
  return prevX > birdX && x <= birdX;
}

/** 通关奖章门槛。 */
export function medalFor(score: number): Medal {
  if (score >= 50) return "platinum";
  if (score >= 30) return "gold";
  if (score >= 20) return "silver";
  if (score >= 10) return "bronze";
  return "none";
}
