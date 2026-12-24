import { describe, expect, it } from "vitest";
import { relativeDamageAngleDeg } from "./playerRuntime";

describe("relativeDamageAngleDeg", () => {
  const player = { x: 0, z: 0 };

  it("returns 0 for a source directly ahead", () => {
    expect(relativeDamageAngleDeg(0, player, { x: 0, z: -1 })).toBeCloseTo(0);
  });

  it("returns 90 for a source to the right", () => {
    expect(relativeDamageAngleDeg(0, player, { x: 1, z: 0 })).toBeCloseTo(90);
  });

  it("returns 180 for a source directly behind", () => {
    expect(Math.abs(relativeDamageAngleDeg(0, player, { x: 0, z: 1 }))).toBeCloseTo(180);
  });

  it("returns -90 for a source to the left", () => {
    expect(relativeDamageAngleDeg(0, player, { x: -1, z: 0 })).toBeCloseTo(-90);
  });
});
