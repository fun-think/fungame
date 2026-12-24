import { describe, expect, it } from "vitest";
import { MatchWorld } from "../game/world";

describe("idle match balance", () => {
  it("simulates full matches without a runaway score", () => {
    const results: { home: number; away: number; shotsHome: number; shotsAway: number; goals: number }[] = [];
    for (let match = 0; match < 5; match++) {
      const world = new MatchWorld();
      world.startMatch("pro");
      let steps = 0;
      while (world.phase !== "ended" && steps < 140 * 60) {
        world.update(1 / 60);
        steps++;
      }
      const snap = world.snapshot();
      results.push({
        home: snap.scoreHome,
        away: snap.scoreAway,
        shotsHome: snap.shotsHome,
        shotsAway: snap.shotsAway,
        goals: world.goalLog.length,
      });
    }
    // eslint-disable-next-line no-console
    console.log("idle pro matches", results);
    expect(results).toHaveLength(5);
    expect(results.every((r) => r.goals < 25)).toBe(true);
  });
});
