import { describe, it, expect } from "vitest";
import { mulberry32 } from "../../game/rng";

describe("mulberry32", () => {
  it("同种子产生相同序列", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    const sa = Array.from({ length: 20 }, () => a.next());
    const sb = Array.from({ length: 20 }, () => b.next());
    expect(sa).toEqual(sb);
  });

  it("next() 落在 [0,1)", () => {
    const r = mulberry32(1234);
    for (let k = 0; k < 2000; k++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("int(6) 恒为 [0,6) 内的整数", () => {
    const r = mulberry32(99);
    for (let k = 0; k < 1000; k++) {
      const v = r.int(6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });

  it("int(1) 恒为 0", () => {
    const r = mulberry32(5);
    for (let k = 0; k < 50; k++) expect(r.int(1)).toBe(0);
  });

  it("不同种子大概率不同", () => {
    const s1 = Array.from({ length: 8 }, () => mulberry32(1).next());
    const s2 = Array.from({ length: 8 }, () => mulberry32(2).next());
    expect(s1).not.toEqual(s2);
  });
});
