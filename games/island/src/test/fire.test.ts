import { describe, expect, it } from "vitest";
import { FireGrid } from "../game/fire";
import { mulberry32 } from "../game/math";

function makeGrid(opts: { windX?: number; windZ?: number; seed?: number; burnTime?: number; maxActive?: number } = {}): FireGrid {
  const n = 20;
  return new FireGrid({
    minX: 0,
    minZ: 0,
    cell: 1,
    n,
    burnTime: opts.burnTime ?? 2,
    dps: 20,
    maxActive: opts.maxActive ?? 200,
    windX: opts.windX ?? 1,
    windZ: opts.windZ ?? 0,
    seed: opts.seed ?? 1,
    flammable: (ix, iz) => ix >= 3 && iz >= 3 && ix < 18 && iz < 18,
    heightAt: (x, z) => x * 0.1 + z * 0.01,
  });
}

describe("FireGrid", () => {
  it("ignites only flammable cells inside the circle", () => {
    const g = makeGrid();
    expect(g.igniteCircle(5.5, 8.5, 0.6)).toBe(1);
    expect(g.damageAt(5.5, 8.5)).toBe(20);
    expect(g.damageAt(1, 1)).toBe(0);
    expect(g.igniteCircle(1, 1, 1)).toBe(0);
    expect(g.igniteCell(2, 10)).toBe(false);
    expect(g.burningCount()).toBe(1);
  });

  it("burns out into charred state and stops damaging", () => {
    const g = makeGrid({ burnTime: 1 });
    g.igniteCircle(10.5, 10.5, 0.1);
    expect(g.burningCount()).toBe(1);
    // 小步推进直到全部熄灭
    for (let i = 0; i < 2000 && g.burningCount() > 0; i++) g.step(0.05);
    expect(g.burningCount()).toBe(0);
    expect(g.damageAt(10.5, 10.5)).toBe(0);
    expect(g.burnedIndices().length).toBeGreaterThan(0);
    const idx = g.burnedIndices()[0];
    expect(g.state[idx]).toBe(2);
  });

  it("spreads preferentially downwind", () => {
    const g = makeGrid({ seed: 99, burnTime: 4 });
    g.igniteCircle(10.5, 10.5, 0.1);
    for (let i = 0; i < 120; i++) g.step(0.05); // 6s
    // 下风侧（+x）应被点燃，上风侧（-x）明显更少
    let down = 0;
    let up = 0;
    for (let iz = 0; iz < 20; iz++) {
      for (let ix = 0; ix < 20; ix++) {
        if (ix > 11 && g.state[ix + iz * 20] > 0) down++;
        if (ix < 9 && g.state[ix + iz * 20] > 0) up++;
      }
    }
    expect(down).toBeGreaterThan(up);
  });

  it("never exceeds maxActive and ignores non-flammable neighbours", () => {
    const g = makeGrid({ maxActive: 2 });
    const n = g.igniteCircle(10.5, 10.5, 8);
    expect(n).toBeLessThanOrEqual(2);
    expect(g.burningCount()).toBeLessThanOrEqual(2);
    for (let i = 0; i < 400; i++) g.step(0.05);
    for (let iz = 0; iz < 20; iz++) {
      for (let ix = 0; ix < 20; ix++) {
        const idx = ix + iz * 20;
        if (ix < 3 || iz < 3 || ix >= 18 || iz >= 18) expect(g.state[idx]).toBe(0);
      }
    }
  });

  it("burns for a deterministic duration and exposes burning views", () => {
    const g = makeGrid({ burnTime: 2, seed: 5, maxActive: 1 });
    g.igniteCircle(4.5, 4.5, 0.1);
    const views = g.burningCells();
    expect(views.length).toBe(1);
    expect(views[0].life).toBeGreaterThan(0);
    expect(views[0].life).toBeLessThanOrEqual(1);
    expect(views[0].y).toBeCloseTo(4.5 * 0.1 + 4.5 * 0.01, 5);
    const rng = mulberry32(5);
    const t = g.t[g.cellIndexAt(4.5, 4.5)];
    expect(t).toBeGreaterThan(1.5);
    expect(t).toBeLessThan(2.4);
    void rng;
  });
});
