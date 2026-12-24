import { describe, expect, it } from "vitest";
import {
  PLAYER_COLLISION_HEIGHT,
  PLAYER_COLLISION_RADIUS,
  isOverPlatformTop,
  isWithinPlatformBody,
  sideHit,
} from "../game/collision";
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
  height: 0.6,
  side: "left",
  ornament: 0,
  ...overrides,
});

describe("isOverPlatformTop", () => {
  it("accepts a point inside the disc top", () => {
    const platform = makePlatform();
    expect(isOverPlatformTop(platform, 0, 0)).toBe(true);
    expect(isOverPlatformTop(platform, 1.5, 0)).toBe(true);
    expect(isOverPlatformTop(platform, 1.56, 0)).toBe(false);
  });

  it("uses a square footprint for boxes", () => {
    const box = makePlatform({ shape: "box", radius: 1.5 });
    expect(isOverPlatformTop(box, 1.4, 1.4)).toBe(true);
    expect(isOverPlatformTop(box, 1.45, 1.45)).toBe(false);
  });
});

describe("isWithinPlatformBody", () => {
  it("includes the side range but not just above or below it", () => {
    const platform = makePlatform({ height: 0.6 });
    expect(isWithinPlatformBody(0.03, platform)).toBe(false);
    expect(isWithinPlatformBody(-0.3, platform)).toBe(true);
    expect(
      isWithinPlatformBody(-0.6 - PLAYER_COLLISION_HEIGHT - 0.1, platform),
    ).toBe(false);
  });
});

describe("sideHit", () => {
  it("pushes a disc body out along the radius", () => {
    const platform = makePlatform();
    const hit = sideHit(platform, 1.8, 0);
    expect(hit).not.toBeNull();
    expect(hit?.nx).toBeCloseTo(1, 6);
    expect(hit?.nz).toBeCloseTo(0, 6);
    expect(hit?.penetration).toBeCloseTo(
      1.6 + PLAYER_COLLISION_RADIUS - 1.8,
      6,
    );

    expect(sideHit(platform, 2.2, 0)).toBeNull();
  });

  it("pushes a box body out through the nearest face", () => {
    const box = makePlatform({ shape: "box", radius: 1.5 });
    const hit = sideHit(box, 1.8, 0);
    expect(hit?.nx).toBeCloseTo(1, 6);
    expect(hit?.nz).toBeCloseTo(0, 6);
    expect(hit?.penetration).toBeCloseTo(
      1.5 + PLAYER_COLLISION_RADIUS - 1.8,
      6,
    );
    expect(sideHit(box, 2.1, 2.1)).toBeNull();
  });

  it("resolves exactly at the platform center with a fallback direction", () => {
    const platform = makePlatform();
    const hit = sideHit(platform, 0, 0, PLAYER_COLLISION_RADIUS, 0, 1);
    expect(hit?.nx).toBeCloseTo(0, 6);
    expect(hit?.nz).toBeCloseTo(1, 6);
    expect(hit?.penetration).toBeCloseTo(
      platform.radius + PLAYER_COLLISION_RADIUS,
      6,
    );
  });

  it("leaves no penetration after applying the push-out", () => {
    const platform = makePlatform();
    const hit = sideHit(platform, 1.8, 0);
    expect(hit).not.toBeNull();
    if (!hit) return;
    const x = 1.8 + hit.nx * (hit.penetration + 0.015);
    const z = hit.nz * (hit.penetration + 0.015);
    expect(sideHit(platform, x, z)).toBeNull();
  });
});
