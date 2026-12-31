import { describe, expect, it } from "vitest";
import { OUTPOST_ORDER, OUTPOSTS, PLAYER } from "../game/config";
import { ALL_TALL_GRASS, isGrass, isLand, islandEdge, padClearDistance, pathDistance, tallGrassAt, terrainHeight, terrainSlope } from "../game/terrain";

describe("terrain", () => {
  it("spawn and all outposts sit on dry land", () => {
    expect(isLand(PLAYER.spawn.x, PLAYER.spawn.z)).toBe(true);
    for (const id of OUTPOST_ORDER) {
      const def = OUTPOSTS[id];
      expect(isLand(def.x, def.z)).toBe(true);
      expect(isLand(def.flag.x, def.flag.z)).toBe(true);
      expect(isLand(def.alarm.x, def.alarm.z)).toBe(true);
      expect(isLand(def.reinforce.x, def.reinforce.z)).toBe(true);
      for (const sp of def.enemies) expect(isLand(sp.x, sp.z)).toBe(true);
      for (const pk of def.pickups) expect(isLand(pk.x, pk.z)).toBe(true);
    }
  });

  it("ocean surrounds the island", () => {
    for (let a = 0; a < Math.PI * 2; a += 0.5) {
      const r = islandEdge(a) + 25;
      expect(terrainHeight(Math.cos(a) * r, Math.sin(a) * r)).toBeLessThan(0);
    }
    expect(terrainHeight(300, 300)).toBeLessThan(-1);
  });

  it("island center is high ground and finite everywhere", () => {
    expect(terrainHeight(0, 0)).toBeGreaterThan(3);
    for (let x = -180; x <= 180; x += 12) {
      for (let z = -180; z <= 180; z += 12) {
        const h = terrainHeight(x, z);
        expect(Number.isFinite(h)).toBe(true);
        expect(h).toBeGreaterThanOrEqual(-15);
        expect(h).toBeLessThan(45);
      }
    }
  });

  it("outpost pads are flattened", () => {
    for (const id of OUTPOST_ORDER) {
      const def = OUTPOSTS[id];
      const c = terrainHeight(def.x, def.z);
      expect(terrainSlope(def.x, def.z)).toBeLessThan(0.06);
      for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
        expect(Math.abs(terrainHeight(def.x + dx, def.z + dz) - c)).toBeLessThan(1.2);
      }
      expect(padClearDistance(def.x, def.z)).toBeLessThan(0);
    }
  });

  it("paths connect the spawn to every outpost", () => {
    for (const id of OUTPOST_ORDER) {
      const def = OUTPOSTS[id];
      expect(pathDistance(def.x, def.z)).toBeLessThan(12);
    }
    expect(pathDistance(PLAYER.spawn.x, PLAYER.spawn.z)).toBeLessThan(3);
  });

  it("tall grass zones conceal and general grass exists", () => {
    expect(ALL_TALL_GRASS.length).toBeGreaterThan(10);
    for (const g of ALL_TALL_GRASS) expect(tallGrassAt(g.x, g.z)).toBe(true);
    expect(tallGrassAt(0, 0)).toBe(false);
    expect(isGrass(56, 42)).toBe(false);
    expect(isGrass(500, 500)).toBe(false);
    let found = 0;
    for (let x = -120; x <= 120; x += 6) {
      for (let z = -120; z <= 120; z += 6) {
        if (isGrass(x, z)) found++;
      }
    }
    expect(found).toBeGreaterThan(200);
  });
});
