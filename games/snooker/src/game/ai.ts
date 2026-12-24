// AI 选球选袋：枚举（合法球 x 6 袋），过滤不可行，按切角与距离打分，最后按难度注入误差。

import { BALL_R, PHYS, POCKETS, type Group, type Vec2 } from "./config.ts";
import {
  type BallPose,
  ghostPosition,
  norm,
  segmentBlocked,
  sub,
  dot,
  len,
  scale,
} from "./geometry.ts";

export type Difficulty = "easy" | "normal" | "hard";

export interface AimShot {
  /** 瞄准点（母球要撞到的 ghost ball 中心） */
  aim: Vec2;
  /** 0..1 力度 */
  power: number;
  note: string;
}

/** 瞄准角误差（弧度）与力度相对抖动 */
const SIGMA: Record<Difficulty, number> = { easy: 0.035, normal: 0.016, hard: 0.005 };
const JITTER: Record<Difficulty, number> = { easy: 0.18, normal: 0.1, hard: 0.05 };

export function powerToSpeed(power: number): number {
  const p = Math.min(1, Math.max(0, power));
  return PHYS.minSpeed + p * (PHYS.maxSpeed - PHYS.minSpeed);
}

export function speedToPower(speed: number): number {
  const p = (speed - PHYS.minSpeed) / (PHYS.maxSpeed - PHYS.minSpeed);
  return Math.min(1, Math.max(0, p));
}

/** 力度估算：滑行总距离约 v / linearDamping，再留安全余量 */
function powerForDistance(distance: number): number {
  const speed = PHYS.ballLinearDamping * distance * 1.9;
  return speedToPower(speed);
}

function gaussian(rng: () => number): number {
  const u = Math.max(1e-6, rng());
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function rotate(v: Vec2, angle: number): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: v.x * c - v.z * s, z: v.x * s + v.z * c };
}

/** 本杆允许击打的球；本方打完只剩 8 号 */
export function legalTargets(
  balls: BallPose[],
  group: Group | null,
): number[] {
  const alive = balls.filter((b) => b.alive && b.id !== 0);
  if (!group) return alive.map((b) => b.id);
  const own = alive.filter((b) =>
    group === "solids" ? b.id >= 1 && b.id <= 7 : b.id >= 9 && b.id <= 15,
  );
  return own.length > 0 ? own.map((b) => b.id) : [8];
}

/** 母球分离方向是否指向附近的袋口（洗袋风险） */
function scratchRisk(contact: Vec2, cueDir: Vec2): number {
  if (len(cueDir) < 1e-6) return 0;
  for (const pocket of POCKETS) {
    // 沿分离方向取几段采样，检查是否贴近袋口
    for (let step = 0.2; step <= 0.9; step += 0.2) {
      const p = { x: contact.x + cueDir.x * step, z: contact.z + cueDir.z * step };
      if (Math.hypot(p.x - pocket.x, p.z - pocket.z) < 0.14) return 1;
    }
  }
  return 0;
}

interface Candidate {
  aim: Vec2;
  power: number;
  score: number;
  target: number;
}

/** 找出得分最高的一杆，没有可行方案返回 null */
export function bestShot(
  cue: Vec2,
  balls: BallPose[],
  targets: number[],
): Candidate | null {
  let best: Candidate | null = null;
  for (const id of targets) {
    const target = balls.find((b) => b.id === id && b.alive);
    if (!target) continue;
    const tp: Vec2 = { x: target.x, z: target.z };
    for (const pocket of POCKETS) {
      const ghost = ghostPosition(tp, pocket);
      const dirCue = norm(sub(ghost, cue));
      if (len(dirCue) < 1e-6) continue;
      const dirPocket = norm(sub(pocket, tp));
      const cut = dot(dirCue, dirPocket);
      // 切角过大（接近薄到反向）不进
      if (cut < 0.17) continue;
      if (segmentBlocked(cue, ghost, balls, [0, id]) !== null) continue;
      if (segmentBlocked(tp, pocket, balls, [0, id]) !== null) continue;
      const cueDir = norm(sub(dirCue, scale(dirPocket, dot(dirCue, dirPocket))));
      const d1 = len(sub(ghost, cue));
      const d2 = len(sub(pocket, tp));
      const score =
        2.4 * cut + 1.2 / (1 + d1) + 0.9 / (1 + d2) - 1.8 * scratchRisk(ghost, cueDir);
      if (!best || score > best.score) {
        best = {
          aim: ghost,
          power: powerForDistance(d1 + d2 / Math.max(cut, 0.35)),
          score,
          target: id,
        };
      }
    }
  }
  return best;
}

/** 无可行进攻时的防守杆：轻碰最近的可合法击打球 */
function safetyShot(
  cue: Vec2,
  balls: BallPose[],
  targets: number[],
): AimShot {
  let nearest: BallPose | null = null;
  let bestD = Infinity;
  for (const id of targets) {
    const b = balls.find((x) => x.id === id && x.alive);
    if (!b) continue;
    const d = len(sub({ x: b.x, z: b.z }, cue));
    if (d < bestD) {
      bestD = d;
      nearest = b;
    }
  }
  if (!nearest) {
    // 台面上没有可打的球（理论上不会发生），朝任意方向轻推避免空杆
    return { aim: { x: cue.x + 0.5, z: cue.z }, power: 0.25, note: "无球可打" };
  }
  const dir = norm(sub({ x: nearest.x, z: nearest.z }, cue));
  const ghost = sub({ x: nearest.x, z: nearest.z }, scale(dir, BALL_R * 2));
  return {
    aim: ghost,
    power: Math.min(0.45, powerForDistance(bestD * 1.2)),
    note: `防守轻碰 ${nearest.id} 号`,
  };
}

/** 选出一杆并叠加难度误差；rng 注入以便单测 */
export function chooseShot(
  cue: Vec2,
  balls: BallPose[],
  group: Group | null,
  difficulty: Difficulty,
  rng: () => number = Math.random,
): AimShot {
  const targets = legalTargets(balls, group);
  const best = bestShot(cue, balls, targets);
  const safety = safetyShot(cue, balls, targets);
  const shot = best ?? safety;
  const note = best ? `进攻 ${best.target} 号` : safety.note;
  const base = best ? best.power : safety.power;
  const raw = norm(sub(shot.aim, cue));
  const dir: Vec2 = len(raw) < 1e-6 ? { x: 1, z: 0 } : raw;
  const errored = rotate(dir, gaussian(rng) * SIGMA[difficulty]);
  const aim: Vec2 = { x: cue.x + errored.x, z: cue.z + errored.z };
  const power = Math.min(1, Math.max(0.1, base * (1 + gaussian(rng) * JITTER[difficulty])));
  return { aim, power, note };
}
