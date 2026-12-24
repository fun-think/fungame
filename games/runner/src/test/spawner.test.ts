import { describe, expect, it } from "vitest";
import { makeRow } from "../game/spawner.ts";

// 固定种子的伪随机，保证用例可复现
function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("makeRow", () => {
  it("始终保留至少一条可通行车道", () => {
    const random = seededRandom(42);
    for (let i = 0; i < 500; i += 1) {
      const row = makeRow(-i * 17, random, i / 500);
      const blocked = new Set(row.obstacles.map((obstacle) => obstacle.lane));
      expect(row.obstacles.length).toBeLessThanOrEqual(2);
      expect(blocked.size).toBeLessThanOrEqual(2);
    }
  });

  it("同一行不会重复阻塞同一条车道", () => {
    const random = seededRandom(99);
    for (let i = 0; i < 300; i += 1) {
      const row = makeRow(0, random, 1);
      const lanes = row.obstacles.map((obstacle) => obstacle.lane);
      expect(new Set(lanes).size).toBe(lanes.length);
    }
  });

  it("金币都落在合法车道且高度为正", () => {
    const random = seededRandom(7);
    for (let i = 0; i < 300; i += 1) {
      const row = makeRow(-i * 17, random, 0.8);
      for (const coin of row.coins) {
        expect(coin.lane).toBeGreaterThanOrEqual(0);
        expect(coin.lane).toBeLessThanOrEqual(2);
        expect(coin.y).toBeGreaterThan(0);
      }
    }
  });

  it("金币只出现在空车道或需要跳跃的路障上方", () => {
    const random = seededRandom(2026);
    for (let i = 0; i < 300; i += 1) {
      const row = makeRow(0, random, 0.6);
      const obstacleByLane = new Map(row.obstacles.map((obstacle) => [obstacle.lane, obstacle.kind]));
      for (const coin of row.coins) {
        const kind = obstacleByLane.get(coin.lane);
        if (!kind) continue;
        expect(kind).toBe("barrier");
        expect(coin.y).toBeGreaterThan(1);
      }
    }
  });
});
