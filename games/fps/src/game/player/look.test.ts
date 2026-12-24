import { describe, expect, it } from "vitest";
import { applyLook } from "./look";

describe("applyLook", () => {
  it("turns right for positive horizontal mouse movement", () => {
    const result = applyLook({ yaw: 0, pitch: 0 }, 100, 0, 1, false, 1);
    expect(result.yaw).toBeLessThan(0);
  });

  it("looks down for positive vertical mouse movement", () => {
    const result = applyLook({ yaw: 0, pitch: 0 }, 0, 100, 1, false, 1);
    expect(result.pitch).toBeLessThan(0);
  });

  it("honors inverted Y", () => {
    const result = applyLook({ yaw: 0, pitch: 0 }, 0, 100, 1, true, 1);
    expect(result.pitch).toBeGreaterThan(0);
  });

  it("clamps pitch", () => {
    const result = applyLook({ yaw: 0, pitch: 0 }, 0, 100000, 2, false, 1);
    expect(result.pitch).toBeCloseTo((-89 * Math.PI) / 180);
  });

  it("reduces sensitivity when aiming", () => {
    const hip = applyLook({ yaw: 0, pitch: 0 }, 100, 0, 1, false, 1);
    const ads = applyLook({ yaw: 0, pitch: 0 }, 100, 0, 1, false, 0.8);
    expect(Math.abs(ads.yaw)).toBeCloseTo(Math.abs(hip.yaw) * 0.8);
  });
});
