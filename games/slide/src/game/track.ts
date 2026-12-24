import { Box3, CatmullRomCurve3, Vector3 } from "three";
import { PHYSICS } from "./constants";

const WORLD_UP = new Vector3(0, 1, 0);

export interface Frame {
  p: Vector3;
  t: Vector3;
  r: Vector3;
  u: Vector3;
  s: number;
}

export interface Rack {
  index: number;
  frames: Frame[];
  /** Arc length between two frames. */
  step: number;
  length: number;
  halfWidth: number;
  seed: number;
  entry: Vector3;
  entryDir: Vector3;
  exit: Vector3;
  exitDir: Vector3;
  box: Box3;
  /** Total heading change over the rack, used for camera banking. */
  yawSweep: number;
  /** Lateral curvature per frame (rad/length), used for centrifugal drift + banking. */
  latCurv: number[];
}

export interface SampleOut {
  p: Vector3;
  t: Vector3;
  r: Vector3;
  u: Vector3;
}

export interface LandingHit {
  frameIndex: number;
  s: number;
  u: number;
  surfaceY: number;
}

/** Cross section of the flume: 0 at the centre, 1 at the rim. */
export function profileHeight(uNorm: number): number {
  return PHYSICS.rimHeight * uNorm * uNorm;
}

export function makeRack(
  index: number,
  points: Vector3[],
  halfWidth: number,
  seed: number,
): Rack {
  const curve = new CatmullRomCurve3(points, false, "centripetal", 0.5);
  const length = curve.getLength();
  const count = Math.max(10, Math.ceil(length / 0.6));
  const step = length / count;
  const frames: Frame[] = [];

  for (let i = 0; i <= count; i += 1) {
    const u = i / count;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u).normalize();
    const r = new Vector3().crossVectors(WORLD_UP, t);
    if (r.lengthSq() < 1e-6) r.set(1, 0, 0);
    r.normalize();
    const up = new Vector3().crossVectors(t, r).normalize();
    frames.push({ p, t, r, u: up, s: i * step });
  }

  const entry = frames[0].p.clone();
  const exit = frames[frames.length - 1].p.clone();
  const entryDir = frames[0].t.clone();
  const exitDir = frames[frames.length - 1].t.clone();
  const box = new Box3();
  for (const f of frames) {
    box.expandByPoint(f.p);
  }
  box.expandByScalar(halfWidth + 1.4);

  const startYaw = Math.atan2(entryDir.x, entryDir.z);
  const endYaw = Math.atan2(exitDir.x, exitDir.z);
  let yawSweep = endYaw - startYaw;
  while (yawSweep > Math.PI) yawSweep -= Math.PI * 2;
  while (yawSweep < -Math.PI) yawSweep += Math.PI * 2;

  const latCurv: number[] = [];
  for (let i = 0; i < frames.length; i += 1) {
    const a = frames[i];
    const b = frames[Math.min(i + 1, frames.length - 1)];
    latCurv.push(((b.t.x - a.t.x) * a.r.x + (b.t.z - a.t.z) * a.r.z) / step);
  }

  return {
    index,
    frames,
    step,
    length,
    halfWidth,
    seed,
    entry,
    entryDir,
    exit,
    exitDir,
    box,
    yawSweep,
    latCurv,
  };
}

export function frameAt(rack: Rack, s: number, out: SampleOut, smooth = true): SampleOut {
  const clamped = Math.min(Math.max(s, 0), rack.length);
  const f = clamped / rack.step;
  const i0 = Math.floor(f);
  const i1 = Math.min(i0 + 1, rack.frames.length - 1);
  const a = smooth ? f - i0 : 0;
  const f0 = rack.frames[i0];
  const f1 = rack.frames[i1];

  out.p.lerpVectors(f0.p, f1.p, a);
  out.t.lerpVectors(f0.t, f1.t, a).normalize();
  out.r.crossVectors(WORLD_UP, out.t);
  if (out.r.lengthSq() < 1e-6) out.r.set(1, 0, 0);
  out.r.normalize();
  out.u.crossVectors(out.t, out.r).normalize();
  return out;
}

/** Surface point at arc length s and normalised lateral coordinate uNorm in [-1, 1]. */
export function surfacePoint(
  rack: Rack,
  s: number,
  uNorm: number,
  out: Vector3,
  tmp?: SampleOut,
): Vector3 {
  const local = tmp ?? { p: new Vector3(), t: new Vector3(), r: new Vector3(), u: new Vector3() };
  frameAt(rack, s, local);
  out.copy(local.p);
  out.addScaledVector(local.r, uNorm * rack.halfWidth);
  out.addScaledVector(local.u, profileHeight(uNorm));
  return out;
}

export function surfaceNormal(
  rack: Rack,
  s: number,
  uNorm: number,
  out: Vector3,
  tmp?: SampleOut,
): Vector3 {
  const local = tmp ?? { p: new Vector3(), t: new Vector3(), r: new Vector3(), u: new Vector3() };
  frameAt(rack, s, local);
  // h'(x) with x = uNorm * halfWidth  ->  2 * rim * uNorm / halfWidth
  const dh = (2 * PHYSICS.rimHeight * uNorm) / rack.halfWidth;
  out.copy(local.u).addScaledVector(local.r, -dh).normalize();
  return out;
}

/**
 * Detects the frame where a descending trajectory crosses the flume surface.
 * Both the real simulation and the landing preview use this so they never disagree.
 */
export function findLanding(
  rack: Rack,
  prev: Vector3,
  pos: Vector3,
  stride = 1,
): LandingHit | null {
  if (pos.y > rack.box.max.y + 2 || pos.y < rack.box.min.y - 6) return null;
  const frames = rack.frames;
  const hw = rack.halfWidth;
  let best: LandingHit | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < frames.length; i += stride) {
    const f = frames[i];
    const u = (pos.x - f.p.x) * f.r.x + (pos.z - f.p.z) * f.r.z;
    if (Math.abs(u) > hw) continue;
    const surfaceY = f.p.y + profileHeight(u / hw);
    if (prev.y < surfaceY - 0.08) continue;
    if (pos.y > surfaceY + PHYSICS.landBand) continue;
    const dx = pos.x - f.p.x;
    const dz = pos.z - f.p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDist) {
      bestDist = d2;
      best = { frameIndex: i, s: i * rack.step, u, surfaceY };
    }
  }
  return best;
}

/** Closest point on the centreline (used for spacing checks while authoring the course). */
export function closestOnRack(rack: Rack, point: Vector3): { s: number; distance: number } {
  let bestS = 0;
  let bestD = Infinity;
  for (const f of rack.frames) {
    const d = f.p.distanceToSquared(point);
    if (d < bestD) {
      bestD = d;
      bestS = f.s;
    }
  }
  return { s: bestS, distance: Math.sqrt(bestD) };
}

export function rackPointAt(rack: Rack, s: number, out: Vector3): Vector3 {
  frameAt(rack, s, { p: out, t: new Vector3(), r: new Vector3(), u: new Vector3() });
  return out;
}
