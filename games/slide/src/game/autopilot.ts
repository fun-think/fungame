import { Vector3 } from "three";
import { designExitState, stepAir, type ControlInput, type PlayerState } from "./physics";
import type { Rack } from "./track";
import { clamp } from "./util";

export interface AutopilotResult {
  landed: boolean;
  landedRack: number;
  airTime: number;
  closest: number;
}

function aimPoint(target: Rack): Vector3 {
  const i = Math.min(10, target.frames.length - 1);
  return target.frames[i].p;
}

/** A simple pursuit controller: enough to prove every gap in the course is clearable. */
export function autopilotInput(player: PlayerState, racks: Rack[]): ControlInput {
  const target = racks[player.rack + 1];
  if (!target) return { steer: 0, pitch: 0, jump: false, tuck: false };
  const aim = aimPoint(target);
  const desired = Math.atan2(aim.x - player.pos.x, aim.z - player.pos.z);
  const current = Math.atan2(player.vel.x, player.vel.z);
  let diff = desired - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const height = player.pos.y - aim.y;
  const pitch = height > 30 ? 0.85 : height < -4 ? -0.5 : 0;
  return { steer: clamp(diff * 2.6, -1, 1), pitch: clamp(pitch, -1, 1), jump: false, tuck: false };
}

/** The input the `?auto` demo mode feeds into the real runtime. */
export function demoInput(player: PlayerState, racks: Rack[]): ControlInput {
  if (player.mode === "rack") {
    return { steer: clamp(-player.u * 0.5, -0.6, 0.6), pitch: 0, jump: false, tuck: false };
  }
  return autopilotInput(player, racks);
}

/** Fly from a rack's exit and try to land on the next rack. */
export function flyGap(prev: Rack, next: Rack, startSpeed: number, maxSeconds = 6): AutopilotResult {
  const racks = [prev, next];
  const player: PlayerState = {
    mode: "air",
    rack: 0,
    s: prev.length,
    u: 0,
    lateralVel: 0,
    speed: startSpeed,
    pos: prev.exit.clone(),
    prevPos: prev.exit.clone(),
    vel: prev.exitDir.clone().multiplyScalar(startSpeed),
    airTime: 0,
    airStartY: prev.exit.y,
    bank: 0,
    impact: 0,
    tumble: 0,
    tumbleAxis: new Vector3(0, 0, 1),
    leftAtEnd: true,
    landGrace: 0,
  };

  const dt = 1 / 60;
  const steps = Math.ceil(maxSeconds / dt);
  let closest = Infinity;
  const events: Parameters<typeof stepAir>[4] = [];

  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(player, racks);
    stepAir(player, racks, input, dt, events);
    closest = Math.min(closest, player.pos.distanceTo(aimPoint(next)));
    if (player.mode === "rack") {
      return {
        landed: player.rack === next.index,
        landedRack: player.rack,
        airTime: (i + 1) * dt,
        closest,
      };
    }
    if (player.mode === "falling" || player.mode === "done") {
      return { landed: false, landedRack: -1, airTime: (i + 1) * dt, closest };
    }
  }
  return { landed: false, landedRack: -1, airTime: maxSeconds, closest };
}

/** Plays the whole course with the autopilot. Used by tests and by the course authoring pass. */
export function simulateCourse(racks: Rack[]): {
  cleared: number;
  finished: boolean;
  landings: AutopilotResult[];
} {
  const landings: AutopilotResult[] = [];
  for (let i = 0; i < racks.length - 1; i += 1) {
    const exit = designExitState(racks[i]);
    const result = flyGap(racks[i], racks[i + 1], exit.speed);
    landings.push(result);
    if (!result.landed) return { cleared: i, finished: false, landings };
  }
  return { cleared: racks.length - 1, finished: true, landings };
}
