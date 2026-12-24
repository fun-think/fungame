import { describe, expect, it } from "vitest";
import { demoInput, simulateCourse } from "../game/autopilot";
import { COURSE } from "../game/constants";
import { buildCourse } from "../game/course";
import { GameRuntime } from "../game/runtime";

describe("full run", () => {
  it("finishes the whole course when driven by the demo autopilot", () => {
    const runtime = new GameRuntime(COURSE.seed);
    const dt = 1 / 60;
    let steps = 0;
    while (runtime.phase !== "finished" && runtime.phase !== "dead" && steps < 60 * 400) {
      runtime.step(dt, demoInput(runtime.player, runtime.course.racks));
      steps += 1;
    }
    expect(runtime.phase).toBe("finished");
    expect(runtime.score).toBeGreaterThan(3000);
    expect(runtime.player.rack).toBe(COURSE.rackCount - 1);
    runtime.drainEvents();
  });

  it("awards a landing quality and combo on every hole", () => {
    const runtime = new GameRuntime(COURSE.seed);
    const dt = 1 / 60;
    let steps = 0;
    const landings: string[] = [];
    while (runtime.phase !== "finished" && runtime.phase !== "dead" && steps < 60 * 400) {
      runtime.step(dt, demoInput(runtime.player, runtime.course.racks));
      for (const event of runtime.drainEvents()) {
        if (event.type === "land") landings.push(event.quality);
      }
      steps += 1;
    }
    expect(landings.length).toBeGreaterThanOrEqual(COURSE.rackCount - 1);
    const clean = landings.filter((quality) => quality !== "rough").length;
    expect(clean / landings.length).toBeGreaterThan(0.55);
    expect(runtime.combo).toBeGreaterThan(0);
  });

  it("keeps the deterministic course identical across seeds", () => {
    const a = buildCourse(777);
    const b = buildCourse(777);
    expect(a.racks[5].entry.distanceTo(b.racks[5].entry)).toBeLessThan(1e-6);
    expect(a.totalDrop).toBeCloseTo(b.totalDrop, 6);
  });

  it("can be cleared by the analytic autopilot", () => {
    const course = buildCourse();
    const result = simulateCourse(course.racks);
    expect(result.finished).toBe(true);
  });
});
