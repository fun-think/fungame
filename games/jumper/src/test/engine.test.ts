import { describe, expect, it } from "vitest";
import {
  MAX_JUMP_DISTANCE,
  MIN_JUMP_DISTANCE,
  PERFECT_RADIUS,
  SIDE_DIRECTIONS,
} from "../game/constants";
import {
  containsPoint,
  createInitialPlatforms,
  jumpDistance,
  planJump,
  prunePlatforms,
  scoreLanding,
  spawnNextPlatform,
} from "../game/engine";
import type { Platform } from "../game/types";

const makePlatform = (overrides: Partial<Platform> = {}): Platform => ({
  id: 1,
  x: 0,
  z: 0,
  shape: "disc",
  radius: 1.6,
  color: "#8FC7B5",
  topColor: "#F7F0DF",
  accent: "#E7B05C",
  height: 0.5,
  side: "left",
  ornament: 0,
  ...overrides,
});

function lcg(seed = 1) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("jumpDistance", () => {
  it("maps 0..1 to the configured range", () => {
    expect(jumpDistance(0)).toBe(MIN_JUMP_DISTANCE);
    expect(jumpDistance(1)).toBe(MAX_JUMP_DISTANCE);
    expect(jumpDistance(0.5)).toBeCloseTo(
      (MIN_JUMP_DISTANCE + MAX_JUMP_DISTANCE) / 2,
      6,
    );
  });

  it("clamps power outside 0..1", () => {
    expect(jumpDistance(-2)).toBe(MIN_JUMP_DISTANCE);
    expect(jumpDistance(9)).toBe(MAX_JUMP_DISTANCE);
  });
});

describe("containsPoint", () => {
  it("uses a circular footprint for discs", () => {
    const disc = makePlatform();
    expect(containsPoint(disc, 1.4, 0)).toBe(true);
    expect(containsPoint(disc, 1.6, 0)).toBe(false);
    expect(containsPoint(disc, 1.1, 1.1)).toBe(false);
  });

  it("uses a square footprint for boxes and gifts", () => {
    const box = makePlatform({ shape: "box" });
    expect(containsPoint(box, 1.45, 1.45)).toBe(true);
    expect(containsPoint(box, 1.55, 0)).toBe(false);
    const gift = makePlatform({ shape: "gift" });
    expect(containsPoint(gift, -1.4, 1.4)).toBe(true);
  });

  it("insets the octagon footprint", () => {
    const octagon = makePlatform({ shape: "octagon" });
    expect(containsPoint(octagon, 1, 1)).toBe(false);
    expect(containsPoint(octagon, 0.9, 0)).toBe(true);
  });
});

describe("platform generation", () => {
  it("creates a valid opening pair", () => {
    const platforms = createInitialPlatforms(lcg(11));
    expect(platforms).toHaveLength(2);
    expect(platforms[0].x).toBe(0);
    expect(platforms[0].z).toBe(0);

    const gap = Math.hypot(platforms[1].x, platforms[1].z);
    expect(gap).toBeGreaterThan(3.4);
    expect(gap).toBeLessThan(4.9);
    expect(platforms[1].x < 0 || platforms[1].z < 0).toBe(true);
  });

  it("advances along one of the two isometric directions", () => {
    const current = makePlatform();
    const next = spawnNextPlatform([current], 0, lcg(7));
    const dx = next.x - current.x;
    const dz = next.z - current.z;
    const direction = SIDE_DIRECTIONS[next.side];
    const gap = Math.hypot(dx, dz);
    expect(dx).toBeCloseTo(direction.x * gap, 6);
    expect(dz).toBeCloseTo(direction.z * gap, 6);
    expect(next.z).toBeLessThanOrEqual(current.z);
    expect(next.x).toBeLessThanOrEqual(current.x);
    expect(next.color).not.toBe(current.color);
  });

  it("increases distance and shrinks targets with progress", () => {
    const early = makePlatform({ id: 1 });
    const latePlatforms = Array.from({ length: 13 }, (_, index) =>
      makePlatform({ id: index + 1, color: "#EE9D8C" }),
    );
    const earlyNext = spawnNextPlatform([early], 0, lcg(3));
    const lateNext = spawnNextPlatform(latePlatforms, 12, lcg(3));
    const earlyGap = Math.hypot(earlyNext.x, earlyNext.z);
    const lateGap = Math.hypot(lateNext.x, lateNext.z);
    expect(lateGap).toBeGreaterThan(earlyGap);
    expect(lateNext.radius).toBeLessThanOrEqual(earlyNext.radius);
  });
});

describe("planJump", () => {
  const start = { x: 0, z: 0 };

  it("lands perfectly when the distance matches the gap", () => {
    const target = makePlatform({ id: 2, x: 4, z: 0, radius: 1.6 });
    const power = (4 - MIN_JUMP_DISTANCE) / (MAX_JUMP_DISTANCE - MIN_JUMP_DISTANCE);
    const jump = planJump([makePlatform(), target], 0, start, power, 1000);

    expect(jump).not.toBeNull();
    expect(jump?.landed).toBe(true);
    expect(jump?.perfect).toBe(true);
    expect(jump?.to.x).toBeCloseTo(4, 5);
    expect(jump?.duration).toBeGreaterThan(0);
    expect(jump?.targetId).toBe(2);
  });

  it("marks a landing near the center as perfect", () => {
    const target = makePlatform({ id: 2, x: 4, z: 0, radius: 1.6 });
    const power =
      (4 + PERFECT_RADIUS * 0.8 - MIN_JUMP_DISTANCE) /
      (MAX_JUMP_DISTANCE - MIN_JUMP_DISTANCE);
    const jump = planJump([makePlatform(), target], 0, start, power, 0);
    expect(jump?.landed).toBe(true);
    expect(jump?.perfect).toBe(true);
  });

  it("fails an overshoot and a too-short jump", () => {
    const target = makePlatform({ id: 2, x: 4, z: 0, radius: 1.6 });
    const over = planJump([makePlatform(), target], 0, start, 1, 0);
    expect(over?.landed).toBe(false);
    expect(over?.perfect).toBe(false);

    const far = makePlatform({ id: 2, x: 6, z: 0, radius: 1.2 });
    const short = planJump([makePlatform(), far], 0, start, 0, 0);
    expect(short?.landed).toBe(false);
  });

  it("returns null when there is no next platform", () => {
    expect(planJump([makePlatform()], 0, start, 0.5, 0)).toBeNull();
  });
});

describe("scoreLanding", () => {
  it("doubles the bonus for consecutive perfects and resets on a normal land", () => {
    expect(scoreLanding(0, true)).toEqual({ combo: 1, points: 2 });
    expect(scoreLanding(1, true)).toEqual({ combo: 2, points: 4 });
    expect(scoreLanding(2, true)).toEqual({ combo: 3, points: 6 });
    expect(scoreLanding(5, true)).toEqual({ combo: 6, points: 12 });
    expect(scoreLanding(4, false)).toEqual({ combo: 0, points: 1 });
  });
});

describe("prunePlatforms", () => {
  it("drops the oldest platforms and keeps currentIndex aligned", () => {
    const platforms = Array.from({ length: 18 }, (_, index) =>
      makePlatform({ id: index + 1 }),
    );
    const result = prunePlatforms(platforms, 16);
    expect(result.platforms).toHaveLength(16);
    expect(result.platforms[0].id).toBe(3);
    expect(result.currentIndex).toBe(14);
    expect(result.platforms[result.currentIndex].id).toBe(17);
  });

  it("leaves short runs untouched", () => {
    const platforms = [makePlatform({ id: 1 }), makePlatform({ id: 2 })];
    const result = prunePlatforms(platforms, 1);
    expect(result.platforms).toBe(platforms);
    expect(result.currentIndex).toBe(1);
  });
});
