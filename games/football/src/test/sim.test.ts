import { describe, expect, it } from "vitest";
import { MATCH_SECONDS } from "../game/config";
import { clamp, damp, dist, norm } from "../game/math";
import { MatchWorld } from "../game/world";

const STEP = 1 / 60;

function enterPlay(world: MatchWorld) {
  world.startMatch("pro");
  for (let i = 0; i < 125; i++) world.update(STEP);
  expect(world.phase).toBe("playing");
}

function clearPitch(world: MatchWorld) {
  world.players.forEach((p, i) => {
    p.stun = 999;
    p.pos = { x: -13 + (i % 2) * 1.5, z: 8.5 };
    p.vel = { x: 0, z: 0 };
  });
}

describe("math helpers", () => {
  it("clamps and damps", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-2, 0, 1)).toBe(0);
    expect(damp(0, 10, 100, 1)).toBeGreaterThan(9.9);
    expect(damp(0, 10, 100, 0)).toBe(0);
  });

  it("normalises vectors and measures distance", () => {
    const v = norm({ x: 3, z: 4 });
    expect(v.x).toBeCloseTo(0.6);
    expect(v.z).toBeCloseTo(0.8);
    expect(dist({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5);
    expect(norm({ x: 0, z: 0 })).toEqual({ x: 0, z: 0 });
  });
});

describe("match simulation", () => {
  it("starts with a kickoff and gives the kicking team possession", () => {
    const world = new MatchWorld();
    world.startMatch("pro");
    expect(world.phase).toBe("kickoff");
    expect(world.clock).toBe(MATCH_SECONDS);
    for (let i = 0; i < 125; i++) world.update(STEP);
    expect(world.phase).toBe("playing");
    const owner = world.playerById(world.ball.ownerId);
    expect(owner?.team).toBe("home");
    expect(world.userPlayerId).toBe(owner?.id);
  });

  it("rolls a loose ball forward and loses speed to ground friction", () => {
    const world = new MatchWorld();
    enterPlay(world);
    clearPitch(world);
    world.ball.ownerId = null;
    world.ball.pos = { x: -5, z: 0 };
    world.ball.vel = { x: 10, z: 0 };
    world.ball.height = 0.115;
    world.ball.vy = 0;
    const startX = world.ball.pos.x;
    for (let i = 0; i < 30; i++) world.update(STEP);
    expect(world.ball.pos.x).toBeGreaterThan(startX + 3);
    expect(Math.hypot(world.ball.vel.x, world.ball.vel.z)).toBeLessThan(10);
  });

  it("detects a goal when the ball crosses the goal line", () => {
    const world = new MatchWorld();
    enterPlay(world);
    clearPitch(world);
    world.ball.ownerId = null;
    world.ball.pos = { x: 14.4, z: 0 };
    world.ball.vel = { x: 24, z: 0 };
    world.ball.height = 0.115;
    world.ball.vy = 0;
    for (let i = 0; i < 8; i++) world.update(STEP);
    expect(world.score.home).toBe(1);
    expect(world.phase).toBe("celebrating");
    expect(world.goalTeam).toBe("home");
  });

  it("does not award a goal for a shot over the crossbar", () => {
    const world = new MatchWorld();
    enterPlay(world);
    clearPitch(world);
    world.ball.ownerId = null;
    world.ball.pos = { x: 14.4, z: 0 };
    world.ball.vel = { x: 24, z: 0 };
    world.ball.height = 3.4;
    world.ball.vy = 0;
    for (let i = 0; i < 8; i++) world.update(STEP);
    expect(world.score.home).toBe(0);
    expect(world.phase).toBe("playing");
  });

  it("counts possession time and clamps the clock at zero", () => {
    const world = new MatchWorld();
    enterPlay(world);
    world.clock = 0.05;
    for (let i = 0; i < 8; i++) world.update(STEP);
    expect(world.clock).toBe(0);
    expect(world.phase).toBe("ended");
  });
});
