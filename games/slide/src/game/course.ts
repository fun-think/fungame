import { Vector3 } from "three";
import { flyGap } from "./autopilot";
import { COURSE } from "./constants";
import { designExitState, makeDir, simulateFlight } from "./physics";
import { makeRack, type Rack } from "./track";
import { clamp, lerp, Rng, smoothstep } from "./util";

export interface Course {
  racks: Rack[];
  seed: number;
  totalDrop: number;
  startGate: Vector3;
  startDir: Vector3;
}

interface CarveOptions {
  length: number;
  bend: number;
  wobble: number;
  phase: number;
  pitch: number;
  spiral: number;
}

/** Integrates a centreline that always heads downhill and finishes on an upward launch lip. */
function carvePoints(entry: Vector3, dir: Vector3, opts: CarveOptions): Vector3[] {
  const ds = 4.2;
  const count = Math.max(8, Math.round(opts.length / ds));
  const points: Vector3[] = [entry.clone()];
  const p = entry.clone();
  let yaw = Math.atan2(dir.x, dir.z);
  let pitch = clamp(Math.asin(clamp(dir.y, -1, 1)), -0.62, -0.36);
  const basePitch = pitch;

  for (let i = 1; i <= count; i += 1) {
    const t = i / count;
    const lip = smoothstep(0.86, 1, t);
    const targetPitch = lerp(
      basePitch + Math.sin(t * Math.PI * 1.7 + opts.phase) * 0.11,
      -0.18,
      lip,
    );
    pitch = lerp(pitch, targetPitch, 0.5);
    const wave = Math.sin(t * Math.PI * 2 * opts.wobble + opts.phase);
    const wave2 = Math.sin(t * Math.PI * 4.4 + opts.phase * 1.7) * 0.35;
    const yawRate = (opts.bend * wave + opts.spiral * 0.55 + opts.bend * wave2 * 0.4) * (1 - lip * 0.55);
    yaw += yawRate * ds * 0.045;
    const stepDir = makeDir(yaw, pitch);
    p.addScaledVector(stepDir, ds);
    points.push(p.clone());
  }
  return points;
}

function spacingOk(rack: Rack, others: Rack[], minGap: number): boolean {
  const probes = [0, 0.15, 0.35, 0.55, 0.75, 0.95];
  for (const other of others) {
    for (const t of probes) {
      const a = rack.frames[Math.min(rack.frames.length - 1, Math.round(t * (rack.frames.length - 1)))].p;
      for (let i = 0; i < other.frames.length; i += 8) {
        if (a.distanceToSquared(other.frames[i].p) < minGap * minGap) return false;
      }
    }
  }
  return true;
}

/** Moves the rider's heading toward a target and reports a steering input. */
export function pursuitSteer(pos: Vector3, vel: Vector3, target: Vector3): number {
  const desired = Math.atan2(target.x - pos.x, target.z - pos.z);
  const current = Math.atan2(vel.x, vel.z);
  let diff = desired - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return clamp(diff * 2.2, -1, 1);
}

export function buildCourse(seed = COURSE.seed): Course {
  const rng = new Rng(seed);
  const racks: Rack[] = [];
  const total = COURSE.rackCount;

  const startDir = makeDir(rng.range(-0.12, 0.12), -0.5);
  const startGate = new Vector3(0, COURSE.startAltitude, 0);
  const firstWidth = COURSE.firstHalfWidth;
  const first = makeRack(
    0,
    carvePoints(startGate, startDir, {
      length: rng.range(128, 150),
      bend: rng.range(0.75, 1.15),
      wobble: rng.range(0.6, 1.1),
      phase: rng.range(0, Math.PI * 2),
      pitch: -0.5,
      spiral: 0.55,
    }),
    firstWidth,
    rng.int(1, 1e6),
  );
  racks.push(first);

  for (let i = 1; i < total; i += 1) {
    const prev = racks[i - 1];
    const exit = designExitState(prev);
    const difficulty = i / (total - 1);
    const flightTime = rng.range(1.45, 1.75) + difficulty * 0.55;
    const spiralDir = i < total * 0.62 ? -1 : 1;
    const steerBias = spiralDir * rng.range(0.3, 0.55);
    const flight = simulateFlight(
      exit.pos,
      exit.dir.clone().multiplyScalar(exit.speed),
      steerBias,
      flightTime,
    );

    const heading = Math.atan2(flight.vel.x, flight.vel.z);
    const right = new Vector3(Math.cos(heading), 0, -Math.sin(heading));
    const halfWidth = lerp(COURSE.firstHalfWidth, COURSE.lastHalfWidth, difficulty) + rng.range(-0.12, 0.12);
    const baseOffset = rng.range(5, 13) + difficulty * 16;

    let placed: Rack | null = null;
    const offsets = [baseOffset, baseOffset * 0.62, 0, -baseOffset * 0.55, -baseOffset].map(
      (o) => o * (rng.chance(0.5) ? 1 : -1),
    );

    for (const offset of offsets) {
      const entry = flight.pos.clone().addScaledVector(right, offset);
      const entryDir = makeDir(heading, -0.52);
      const rack = makeRack(
        i,
        carvePoints(entry, entryDir, {
          length: rng.range(112, 145) + difficulty * 18,
          bend: rng.range(0.7, 1.35),
          wobble: rng.range(0.55, 1.15),
          phase: rng.range(0, Math.PI * 2),
          pitch: -0.52,
          spiral: spiralDir * rng.range(0.35, 0.8),
        }),
        halfWidth,
        rng.int(1, 1e6),
      );
      if (!spacingOk(rack, racks, 20)) continue;
      // Only accept a placement the pursuit autopilot can actually fly through,
      // which guarantees every gap in the course is clearable.
      if (!flyGap(prev, rack, exit.speed).landed) continue;
      placed = rack;
      break;
    }

    if (!placed) {
      const entry = flight.pos.clone();
      placed = makeRack(
        i,
        carvePoints(entry, makeDir(heading, -0.52), {
          length: 125,
          bend: 1,
          wobble: 0.8,
          phase: rng.range(0, Math.PI * 2),
          pitch: -0.52,
          spiral: spiralDir * 0.5,
        }),
        halfWidth,
        rng.int(1, 1e6),
      );
    }
    racks.push(placed);
  }

  return {
    racks,
    seed,
    totalDrop: racks[racks.length - 1].exit.y - startGate.y,
    startGate,
    startDir,
  };
}
