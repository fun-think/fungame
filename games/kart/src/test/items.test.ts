import { describe, expect, it } from "vitest";
import { ITEMS, ITEM_ORDER, itemForRoulette, rollItem, weightsForPlace } from "../game/items";
import { CHAR_BY_ID, CHARACTERS, CC_CLASSES, CUPS, PLACE_POINTS, PLACE_SCORE, TRACKS, TRACK_BY_ID, formatTime, ordinal } from "../game/data";

function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

describe("道具与数据表", () => {
  it("9 种道具定义完整", () => {
    expect(ITEM_ORDER.length).toBe(9);
    for (const id of ITEM_ORDER) {
      const item = ITEMS[id];
      expect(item.id).toBe(id);
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.desc.length).toBeGreaterThan(4);
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("领跑者不会抽到闪电 / 陨石等反超专属道具，后段车手更容易拿到三连涡轮与反超道具", () => {
    const rng = seeded(12345);
    const leader = weightsForPlace(1, 8);
    expect(leader.bolt ?? 0).toBe(0);
    expect(leader.meteor ?? 0).toBe(0);
    expect(leader.homing ?? 0).toBe(0);
    const N = 4000;
    const counts = (place: number) => {
      const c: Record<string, number> = {};
      for (let i = 0; i < N; i++) {
        const id = rollItem(place, 8, rng);
        c[id] = (c[id] ?? 0) + 1;
      }
      return c;
    };
    const cLeader = counts(1);
    const cBack = counts(8);
    const cMid = counts(4);
    expect(cLeader.bolt ?? 0).toBe(0);
    expect(cLeader.meteor ?? 0).toBe(0);
    expect(cLeader.slick ?? 0).toBeGreaterThan(cBack.slick ?? 0);
    expect(cLeader.horn ?? 0).toBeGreaterThan(0);
    expect(cBack.triple ?? 0).toBeGreaterThan(cLeader.triple ?? 0);
    expect(cBack.star ?? 0).toBeGreaterThan(cLeader.star ?? 0);
    expect(cBack.meteor ?? 0).toBeGreaterThan(cLeader.meteor ?? 0);
    expect((cMid.bolt ?? 0) + (cMid.meteor ?? 0)).toBeGreaterThan(0);
    expect(Object.keys(cBack).length).toBe(9);
  });

  it("轮盘预览只返回合法道具", () => {
    const rng = seeded(77);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = itemForRoulette(rng);
      expect(ITEM_ORDER).toContain(id);
      seen.add(id);
    }
    expect(seen.size).toBe(9);
  });

  it("杯赛、赛道、车手、引擎数据自洽", () => {
    expect(TRACKS.length).toBe(16);
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(16);
    const seenTracks: string[] = [];
    for (const cup of CUPS) {
      expect(cup.tracks.length).toBe(4);
      for (const id of cup.tracks) {
        expect(TRACK_BY_ID[id]).toBeDefined();
        expect(TRACK_BY_ID[id].cup).toBe(cup.id);
        seenTracks.push(id);
      }
    }
    expect(new Set(seenTracks).size).toBe(16);
    expect(CHARACTERS.length).toBe(8);
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(8);
    for (const c of CHARACTERS) {
      expect(CHAR_BY_ID[c.id]).toBe(c);
      for (const key of ["speed", "accel", "handling", "drift", "weight"] as const) {
        expect(c.stars[key]).toBeGreaterThanOrEqual(1);
        expect(c.stars[key]).toBeLessThanOrEqual(5);
        expect(c.mods[key]).toBeGreaterThan(0.7);
        expect(c.mods[key]).toBeLessThan(1.5);
      }
    }
    expect(CC_CLASSES.map((c) => c.cc)).toEqual([50, 100, 150]);
    expect(CC_CLASSES[0].maxSpeed).toBeLessThan(CC_CLASSES[1].maxSpeed);
    expect(CC_CLASSES[1].maxSpeed).toBeLessThan(CC_CLASSES[2].maxSpeed);
    expect(CC_CLASSES[0].scoreMul).toBe(1);
    expect(CC_CLASSES[2].scoreMul).toBeGreaterThan(CC_CLASSES[1].scoreMul);
    // 每场名次积分总和 = 58
    expect(PLACE_POINTS.reduce((a, b) => a + b, 0)).toBe(58);
    expect(PLACE_SCORE.length).toBe(8);
    expect(PLACE_SCORE[0]).toBeGreaterThan(PLACE_SCORE[7]);
    expect(formatTime(73.456)).toBe("1:13.46");
    expect(ordinal(1)).toBe("1st");
    expect(ordinal(8)).toBe("8th");
  });
});
