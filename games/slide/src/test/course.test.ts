import { describe, expect, it } from "vitest";
import { simulateCourse } from "../game/autopilot";
import { COURSE } from "../game/constants";
import { buildCourse } from "../game/course";
import { designExitState, stepAir, type PlayerState } from "../game/physics";
import { findLanding, makeRack, surfacePoint } from "../game/track";
import { Vector3 } from "three";

describe("course generation", () => {
  const course = buildCourse();

  it("builds the configured number of racks with sensible widths", () => {
    expect(course.racks).toHaveLength(COURSE.rackCount);
    for (const rack of course.racks) {
      expect(rack.length).toBeGreaterThan(90);
      expect(rack.halfWidth).toBeGreaterThan(2);
      expect(rack.frames.length).toBeGreaterThan(20);
    }
  });

  it("descends overall", () => {
    expect(course.totalDrop).toBeLessThan(-300);
    const first = course.racks[0].exit.y;
    const last = course.racks[course.racks.length - 1].exit.y;
    expect(last).toBeLessThan(first - 300);
  });

  it("keeps racks apart", () => {
    for (let i = 0; i < course.racks.length; i += 1) {
      for (let j = i + 2; j < course.racks.length; j += 1) {
        const a = course.racks[i];
        const b = course.racks[j];
        let min = Infinity;
        for (let k = 0; k < a.frames.length; k += 12) {
          for (let m = 0; m < b.frames.length; m += 12) {
            min = Math.min(min, a.frames[k].p.distanceTo(b.frames[m].p));
          }
        }
        expect(min).toBeGreaterThan(6);
      }
    }
  });

  it("is fully clearable by the pursuit autopilot", () => {
    const result = simulateCourse(course.racks);
    expect(result.finished).toBe(true);
    expect(result.cleared).toBe(course.racks.length - 1);
  });
});

describe("landing detection", () => {
  it("detects a rider dropping onto the middle of a rack", () => {
    const points = [
      new Vector3(0, 100, 0),
      new Vector3(0, 92, 12),
      new Vector3(0, 84, 24),
      new Vector3(0, 76, 36),
      new Vector3(0, 68, 48),
      new Vector3(0, 63, 60),
    ];
    const rack = makeRack(0, points, 2.5, 1);
    const s = 20;
    const surface = surfacePoint(rack, s, 0.3, new Vector3());
    const prev = surface.clone().add(new Vector3(0, 1.4, 0));
    const hit = findLanding(rack, prev, surface);
    expect(hit).not.toBeNull();
    expect(Math.abs((hit?.u ?? 0) - 0.75)).toBeLessThan(0.4);
  });

  it("ignores a rider passing above the rim", () => {
    const points = [
      new Vector3(0, 100, 0),
      new Vector3(0, 92, 12),
      new Vector3(0, 84, 24),
      new Vector3(0, 76, 36),
      new Vector3(0, 68, 48),
      new Vector3(0, 63, 60),
    ];
    const rack = makeRack(0, points, 2.5, 1);
    const s = 20;
    const surface = surfacePoint(rack, s, 0, new Vector3());
    const high = surface.clone().add(new Vector3(4, 0.2, 0));
    const hit = findLanding(rack, high.clone().add(new Vector3(0, 1, 0)), high);
    expect(hit).toBeNull();
  });
});

describe("flight model", () => {
  it("launches off a rack exit and keeps falling", () => {
    const course = buildCourse(1234);
    const exit = designExitState(course.racks[0]);
    expect(exit.speed).toBeGreaterThan(20);
    const player: PlayerState = {
      mode: "air",
      rack: 0,
      s: course.racks[0].length,
      u: 0,
      lateralVel: 0,
      speed: exit.speed,
      pos: exit.pos.clone(),
      prevPos: exit.pos.clone(),
      vel: exit.dir.clone().multiplyScalar(exit.speed),
      airTime: 0,
      airStartY: exit.pos.y,
      bank: 0,
      impact: 0,
      tumble: 0,
      tumbleAxis: new Vector3(0, 0, 1),
      leftAtEnd: true,
      landGrace: 0,
    };
    const events: Parameters<typeof stepAir>[4] = [];
    for (let i = 0; i < 40; i += 1) {
      stepAir(player, course.racks, { steer: 0, pitch: 0, jump: false, tuck: false }, 1 / 60, events);
    }
    expect(player.pos.y).toBeLessThan(exit.pos.y);
    expect(player.vel.y).toBeLessThan(0);
    expect(player.mode === "air" || player.mode === "rack").toBe(true);
  });
});
