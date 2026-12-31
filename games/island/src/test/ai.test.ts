import { describe, expect, it } from "vitest";
import { awarenessRate, canSeePlayer, effectiveSightRange, isBehindEnemy, yawTo, type PerceptionInput } from "../game/ai";

function base(over: Partial<PerceptionInput> = {}): PerceptionInput {
  return {
    enemyX: 0,
    enemyZ: 0,
    enemyYaw: 0,
    playerX: 0,
    playerZ: -10,
    dist: 10,
    crouchT: 0,
    playerInGrass: false,
    playerSprinting: false,
    sight: 30,
    fovDeg: 100,
    losBlocked: false,
    sightMul: 1,
    alerted: false,
    ...over,
  };
}

describe("ai perception", () => {
  it("sees a target in front within range when line of sight is clear", () => {
    expect(canSeePlayer(base())).toBe(true);
    // 背后看不到
    expect(canSeePlayer(base({ playerZ: 10, dist: 10 }))).toBe(false);
    // 超出视距
    expect(canSeePlayer(base({ playerZ: -40, dist: 40 }))).toBe(false);
    // 被遮挡
    expect(canSeePlayer(base({ losBlocked: true }))).toBe(false);
    // 360° 视野（狙击手）
    expect(canSeePlayer(base({ playerZ: 10, fovDeg: 360 }))).toBe(true);
  });

  it("crouching and tall grass shorten the effective sight range", () => {
    const standing = effectiveSightRange(base());
    const crouched = effectiveSightRange(base({ crouchT: 1 }));
    expect(crouched).toBeLessThan(standing);
    const hidden = effectiveSightRange(base({ crouchT: 1, playerInGrass: true }));
    expect(hidden).toBeLessThanOrEqual(6);
    // 蹲在草里 5m 内仍会被发现，8m 外安全
    expect(canSeePlayer(base({ crouchT: 1, playerInGrass: true, playerZ: -5, dist: 5 }))).toBe(true);
    expect(canSeePlayer(base({ crouchT: 1, playerInGrass: true, playerZ: -8, dist: 8 }))).toBe(false);
  });

  it("awareness rises faster up close and slower when crouched", () => {
    const near = awarenessRate(5, 30, 0, 1);
    const far = awarenessRate(25, 30, 0, 1);
    expect(near).toBeGreaterThan(far);
    expect(awarenessRate(5, 30, 1, 1)).toBeLessThan(near);
    expect(awarenessRate(5, 30, 0, 0.75)).toBeLessThan(near);
  });

  it("takedown requires standing behind the enemy", () => {
    // 敌人朝北 (-z)，玩家在南 (+z) 即背后
    expect(isBehindEnemy(0, 0, 0, 0, 1.5)).toBe(true);
    expect(isBehindEnemy(0, 0, 0, 0, -1.5)).toBe(false);
    expect(isBehindEnemy(0, 0, 0, 1.5, 0)).toBe(false);
    // yawTo：朝北 (−z) 为 0，朝东 (+x) 为 −π/2
    expect(yawTo(0, -1)).toBeCloseTo(0, 6);
    expect(yawTo(1, 0)).toBeCloseTo(-Math.PI / 2, 6);
  });
});
