import { Vector3 } from "three";
import { GRAVITY, PHYSICS } from "./constants";
import {
  findLanding,
  frameAt,
  profileHeight,
  surfaceNormal,
  surfacePoint,
  type Rack,
  type SampleOut,
} from "./track";
import { clamp } from "./util";

export type PlayerMode = "rack" | "air" | "falling" | "done";

export interface PlayerState {
  mode: PlayerMode;
  /** Index of the rack currently ridden, or the last rack left when airborne. */
  rack: number;
  s: number;
  u: number;
  lateralVel: number;
  speed: number;
  pos: Vector3;
  prevPos: Vector3;
  vel: Vector3;
  airTime: number;
  airStartY: number;
  bank: number;
  impact: number;
  tumble: number;
  tumbleAxis: Vector3;
  /** True when the rider left over the launch lip, so the rack they left can no longer catch them. */
  leftAtEnd: boolean;
  /** Short window after a hop where the flume cannot re-catch the raft. */
  landGrace: number;
}

export interface ControlInput {
  steer: number;
  pitch: number;
  jump: boolean;
  tuck: boolean;
}

export type PhysicsEvent =
  | { type: "jump"; boost: boolean; speed: number }
  | { type: "launch"; boost: boolean; speed: number }
  | {
      type: "land";
      rack: number;
      u: number;
      impact: number;
      airTime: number;
      fromAir: boolean;
      normal: Vector3;
    }
  | { type: "rail" }
  | { type: "fall" }
  | { type: "finish" };

export interface LandingPrediction {
  hit: boolean;
  point: Vector3;
  rack: number;
  u: number;
  time: number;
  s: number;
}

const scratch: SampleOut = {
  p: new Vector3(),
  t: new Vector3(),
  r: new Vector3(),
  u: new Vector3(),
};
const tmpPos = new Vector3();
const tmpNormal = new Vector3();
const tmpPrev = new Vector3();
const tmpVel = new Vector3();

export function createPlayer(rack: Rack): PlayerState {
  const player: PlayerState = {
    mode: "rack",
    rack: rack.index,
    s: 0,
    u: 0,
    lateralVel: 0,
    speed: 8,
    pos: new Vector3(),
    prevPos: new Vector3(),
    vel: new Vector3(),
    airTime: 0,
    airStartY: 0,
    bank: 0,
    impact: 0,
    tumble: 0,
    tumbleAxis: new Vector3(1, 0, 0),
    leftAtEnd: false,
    landGrace: 0,
  };
  placeOnRack(player, rack, 0.6, 0);
  player.prevPos.copy(player.pos);
  return player;
}

function placeOnRack(player: PlayerState, rack: Rack, s: number, u: number): void {
  const hw = rack.halfWidth;
  const uNorm = clamp(u / hw, -0.985, 0.985);
  surfacePoint(rack, s, uNorm, tmpPos);
  surfaceNormal(rack, s, uNorm, tmpNormal);
  player.pos.copy(tmpPos).addScaledVector(tmpNormal, PHYSICS.ballRadius * 0.98);
}

/** Integrate the free-flight model one step. Shared by gameplay, course design and preview. */
export function integrateAir(
  pos: Vector3,
  vel: Vector3,
  steer: number,
  pitch: number,
  dt: number,
): void {
  const hs = Math.hypot(vel.x, vel.z);
  const speed = Math.max(vel.length(), 0.001);
  let yaw = Math.atan2(vel.x, vel.z);
  let flightPitch = Math.atan2(vel.y, Math.max(hs, 0.0001));

  yaw += steer * PHYSICS.airTurnRate * dt;
  // pitch input +1 (W) pushes the nose down; -1 (S) flares
  flightPitch -= pitch * PHYSICS.airPitchRate * dt;
  flightPitch = clamp(flightPitch, -1.32, -0.03);

  const horizontal = Math.cos(flightPitch) * speed;
  vel.set(Math.sin(yaw) * horizontal, Math.sin(flightPitch) * speed, Math.cos(yaw) * horizontal);
  vel.y -= GRAVITY * dt;
  const nextSpeed = vel.length();
  const drag = Math.max(0, 1 - PHYSICS.airDrag * nextSpeed * dt);
  vel.multiplyScalar(drag);
  pos.addScaledVector(vel, dt);
}

/**
 * Advance the rider while they are sitting in the flume.
 * Returns true when the rider has left the rack (end of the flume).
 */
export function stepRack(
  player: PlayerState,
  rack: Rack,
  input: ControlInput,
  dt: number,
  events: PhysicsEvent[],
  finishOnExit = false,
): boolean {
  player.prevPos.copy(player.pos);
  let f = frameAt(rack, player.s, scratch);
  const slope = -f.t.y;
  const tuck = input.tuck ? 0.88 : 1;
  const accel =
    GRAVITY * slope * 0.98 - PHYSICS.slideFriction * tuck - PHYSICS.slideDrag * player.speed * player.speed;
  player.speed = clamp(player.speed + accel * dt, 2.5, 62);
  player.s += player.speed * dt;

  const frameIndex = clamp(Math.round(player.s / rack.step), 0, rack.latCurv.length - 1);
  const latCurv = rack.latCurv[frameIndex];
  player.lateralVel += input.steer * PHYSICS.steerAccel * dt;
  player.lateralVel += latCurv * player.speed * player.speed * PHYSICS.curveDrift * dt;
  player.lateralVel *= Math.exp(-PHYSICS.steerDamping * dt);
  player.u += player.lateralVel * dt;

  const limit = rack.halfWidth - PHYSICS.ballRadius;
  if (Math.abs(player.u) > limit) {
    player.u = Math.sign(player.u) * limit;
    if (Math.abs(player.lateralVel) > 1.5) {
      player.lateralVel *= -0.24;
      player.speed *= 0.972;
      events.push({ type: "rail" });
    } else {
      player.lateralVel = 0;
    }
  }

  player.bank = clamp(player.lateralVel * 0.055 + latCurv * player.speed * player.speed * 0.01, -0.5, 0.5);

  f = frameAt(rack, player.s, scratch);
  placeOnRack(player, rack, player.s, player.u);
  player.vel.copy(f.t).multiplyScalar(player.speed);
  player.impact = 0;

  if (player.s >= rack.length) {
    player.s = rack.length;
    if (finishOnExit) {
      player.mode = "done";
      events.push({ type: "finish" });
      return true;
    }
    const boost = input.jump;
    const normal = surfaceNormal(rack, rack.length, clamp(player.u / rack.halfWidth, -1, 1), tmpNormal);
    player.vel.copy(f.t).multiplyScalar(player.speed);
    player.vel.addScaledVector(normal, boost ? PHYSICS.lipBoost : 0);
    player.mode = "air";
    player.airTime = 0;
    player.airStartY = player.pos.y;
    player.leftAtEnd = true;
    events.push({ type: "launch", boost, speed: player.speed });
    return true;
  }

  if (input.jump) {
    const normal = surfaceNormal(rack, player.s, clamp(player.u / rack.halfWidth, -1, 1), tmpNormal);
    player.vel.copy(f.t).multiplyScalar(player.speed);
    player.vel.addScaledVector(normal, PHYSICS.jumpPop);
    // On a steep flume the tangent already points sharply down, so a normal-only
    // impulse would never lift the raft. Guarantee a real hop.
    player.vel.y = Math.max(player.vel.y, PHYSICS.jumpPop * 0.75);
    player.mode = "air";
    player.airTime = 0;
    player.airStartY = player.pos.y;
    player.leftAtEnd = false;
    player.landGrace = 0.32;
    events.push({ type: "jump", boost: false, speed: player.speed });
    return true;
  }

  return false;
}

/** Advance the rider while airborne. Mutates the player and pushes events. */
export function stepAir(
  player: PlayerState,
  racks: Rack[],
  input: ControlInput,
  dt: number,
  events: PhysicsEvent[],
): void {
  player.prevPos.copy(player.pos);
  player.airTime += dt;
  player.landGrace = Math.max(0, player.landGrace - dt);
  integrateAir(player.pos, player.vel, input.steer, input.pitch, dt);
  player.bank += (input.steer * 0.42 - player.bank) * Math.min(1, dt * 4);
  player.impact = 0;

  if (player.mode === "air") {
    if (player.landGrace > 0) return;
    const candidates = player.leftAtEnd ? [player.rack + 1] : [player.rack, player.rack + 1];
    for (const idx of candidates) {
      const target = racks[idx];
      if (!target) continue;
      const hit = findLanding(target, player.prevPos, player.pos);
      if (!hit) continue;
      const uNorm = clamp(hit.u / target.halfWidth, -0.985, 0.985);
      const u = clamp(hit.u, -(target.halfWidth - PHYSICS.ballRadius), target.halfWidth - PHYSICS.ballRadius);
      const frame = frameAt(target, hit.s, scratch);
      surfaceNormal(target, hit.s, uNorm, tmpNormal);
      const speed = clamp(player.vel.dot(frame.t) * 0.95, 7, 58);
      const impact = clamp(-tmpVel.copy(player.vel).normalize().dot(tmpNormal) * player.vel.length(), 0, 90);
      player.impact = impact;
      player.mode = "rack";
      player.leftAtEnd = false;
      player.landGrace = 0;
      player.rack = target.index;
      player.s = Math.min(hit.s, target.length - 0.5);
      player.u = u;
      player.lateralVel = player.vel.dot(frame.r) * 0.35;
      player.speed = Math.max(speed, 8);
      placeOnRack(player, target, player.s, player.u);
      player.vel.copy(frame.t).multiplyScalar(player.speed);
      events.push({
        type: "land",
        rack: target.index,
        u,
        impact,
        airTime: player.airTime,
        fromAir: true,
        normal: tmpNormal.clone(),
      });
      player.airTime = 0;
      return;
    }

    const next = racks[player.rack + 1];
    const floor = next ? next.exit.y - 120 : player.airStartY - 260;
    if (player.pos.y < floor) {
      player.mode = "falling";
      player.tumble = 0;
      player.tumbleAxis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      events.push({ type: "fall" });
    }
    return;
  }

  if (player.mode === "falling") {
    player.tumble += dt;
    if (player.tumble > 1.9) {
      player.mode = "done";
    }
  }
}

/** Forward-simulates the current flight to show where the rider would touch down. */
export function predictLanding(
  player: PlayerState,
  racks: Rack[],
  steer: number,
  pitch: number,
): LandingPrediction {
  const result: LandingPrediction = {
    hit: false,
    point: new Vector3().copy(player.pos),
    rack: player.rack + 1,
    u: 0,
    time: 0,
    s: 0,
  };
  if (player.mode !== "air") return result;

  const pos = tmpPos.copy(player.pos);
  const vel = tmpVel.copy(player.vel);
  const prev = tmpPrev.copy(pos);
  const dt = 1 / 30;
  const target = racks[player.rack + 1];
  const source = racks[player.rack];

  for (let i = 0; i < 110; i += 1) {
    prev.copy(pos);
    integrateAir(pos, vel, steer, pitch, dt);
    result.time += dt;

    if (!player.leftAtEnd && player.airTime + result.time < 0.55 && source) {
      const hit = findLanding(source, prev, pos, 2);
      if (hit) {
        result.hit = true;
        result.rack = source.index;
        result.u = hit.u;
        result.s = hit.s;
        result.point.copy(pos);
        return result;
      }
    }
    if (target) {
      const hit = findLanding(target, prev, pos, 2);
      if (hit) {
        result.hit = true;
        result.rack = target.index;
        result.u = hit.u;
        result.s = hit.s;
        result.point.copy(pos);
        return result;
      }
      if (pos.y < target.box.min.y - 8) break;
    } else if (pos.y < player.airStartY - 320) {
      break;
    }
  }

  result.point.copy(pos);
  return result;
}

/** Simple ballistic helper used to author the course (no collisions). */
export function simulateFlight(
  start: Vector3,
  velocity: Vector3,
  steer: number,
  seconds: number,
): { pos: Vector3; vel: Vector3 } {
  const pos = start.clone();
  const vel = velocity.clone();
  const dt = 1 / 60;
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i += 1) integrateAir(pos, vel, steer, 0, dt);
  return { pos, vel };
}

/** Speed the rider would carry through a rack, used to author the next jump. */
export function designExitState(rack: Rack): { pos: Vector3; dir: Vector3; speed: number } {
  let v = 20;
  let s = 0;
  const dt = 1 / 60;
  let guard = 0;
  while (s < rack.length && guard < 20000) {
    guard += 1;
    const f = frameAt(rack, s, scratch);
    const slope = -f.t.y;
    v = clamp(v + (GRAVITY * slope * 0.98 - PHYSICS.slideFriction - PHYSICS.slideDrag * v * v) * dt, 2.5, 62);
    s += v * dt;
  }
  return { pos: rack.exit.clone(), dir: rack.exitDir.clone(), speed: v };
}

export function headingOf(v: Vector3): number {
  return Math.atan2(v.x, v.z);
}

export function makeDir(yaw: number, pitch: number): Vector3 {
  const c = Math.cos(pitch);
  return new Vector3(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c);
}

export { profileHeight, frameAt, surfacePoint, surfaceNormal };
