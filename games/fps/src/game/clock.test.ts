import { describe, expect, it } from "vitest";
import { GameClock, MAX_FRAME_DELTA } from "./clock";

describe("GameClock", () => {
  it("does not advance while paused", () => {
    const clock = new GameClock();
    clock.advance(1);
    expect(clock.elapsed).toBe(0);
  });

  it("advances and clamps large frame deltas", () => {
    const clock = new GameClock(false);
    clock.advance(0.04);
    expect(clock.elapsed).toBeCloseTo(0.04);
    clock.advance(5);
    expect(clock.elapsed).toBeCloseTo(0.04 + MAX_FRAME_DELTA);
  });

  it("resets to zero and pauses", () => {
    const clock = new GameClock(false);
    clock.advance(0.05);
    clock.reset();
    expect(clock.elapsed).toBe(0);
    expect(clock.paused).toBe(true);
  });
});
