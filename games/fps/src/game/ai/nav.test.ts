import { describe, expect, it } from "vitest";
import { buildNavGrid, findPath } from "./nav";

describe("navigation", () => {
  it("routes around a central wall", () => {
    const grid = buildNavGrid(
      { minX: 0, maxX: 12, minZ: 0, maxZ: 12 },
      1,
      [{ minX: 5, maxX: 7, minZ: 0, maxZ: 8 }],
      0.3,
    );
    const path = findPath(grid, { x: 2, z: 6 }, { x: 10, z: 6 });
    expect(path.length).toBeGreaterThan(0);
    expect(path.some((point) => point.x >= 5.5 && point.x <= 6.5 && point.z < 8)).toBe(false);
  });

  it("returns an empty path when the goal is enclosed", () => {
    const grid = buildNavGrid(
      { minX: 0, maxX: 12, minZ: 0, maxZ: 12 },
      1,
      [
        { minX: 8, maxX: 8.4, minZ: 2, maxZ: 10 },
        { minX: 10, maxX: 10.4, minZ: 2, maxZ: 10 },
        { minX: 8, maxX: 10.4, minZ: 2, maxZ: 2.4 },
        { minX: 8, maxX: 10.4, minZ: 9.6, maxZ: 10 },
      ],
      0.2,
    );
    const path = findPath(grid, { x: 2, z: 6 }, { x: 9.2, z: 6 });
    expect(path).toHaveLength(0);
  });

  it("finds a direct path in an empty arena", () => {
    const grid = buildNavGrid({ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }, 1, [], 0.3);
    const path = findPath(grid, { x: 1.5, z: 1.5 }, { x: 8.5, z: 8.5 });
    expect(path.length).toBeGreaterThan(0);
    const end = path[path.length - 1];
    expect(end.x).toBeCloseTo(8.5);
    expect(end.z).toBeCloseTo(8.5);
  });
});
