import { describe, expect, it } from "vitest";
import {
  anglesToDir,
  circleVsCircle,
  circleVsObb,
  dirToAngles,
  fbm2,
  mulberry32,
  pointSegment2D,
  rayCylinder,
  rayObb,
  raySphere,
  turnToward,
  valueNoise2,
  wrapAngle,
} from "../game/math";

describe("math", () => {
  it("ray-sphere hits and misses", () => {
    expect(raySphere(0, 0, 0, 0, 0, -1, 0, 0, -5, 1)).toBeCloseTo(4, 5);
    expect(raySphere(0, 0, 0, 0, 0, 1, 0, 0, -5, 1)).toBeNull();
    expect(raySphere(0, 0, 0, 1, 0, 0, 0, 0, -5, 1)).toBeNull();
    // 起点在球内
    expect(raySphere(0, 0, 0, 0, 0, -1, 0, 0, -0.3, 1)).toBeGreaterThanOrEqual(0);
  });

  it("ray vs rotated box (OBB)", () => {
    // 无旋转：从 -z 射向中心
    expect(rayObb(0, 1, -5, 0, 0, 1, 0, 0, 2, 2, 0, 2, 0)).toBeCloseTo(3, 5);
    expect(rayObb(5, 1, -5, 0, 0, 1, 0, 0, 2, 2, 0, 2, 0)).toBeNull();
    // 中心在 (0,0)，旋转 45° 后沿 x 轴的半宽变为 2*cos45+2*sin45=2.828
    const t = rayObb(-10, 1, 0, 1, 0, 0, 0, 0, 2, 2, 0, 2, Math.PI / 4);
    expect(t).toBeCloseTo(10 - 2 * Math.SQRT2, 4);
    // 高度区间不覆盖射线
    expect(rayObb(0, 5, -5, 0, 0, 1, 0, 0, 2, 2, 0, 2, 0)).toBeNull();
  });

  it("ray vs cylinder", () => {
    expect(rayCylinder(0, 1, -5, 0, 0, 1, 0, 0, 1, 0, 3)).toBeCloseTo(4, 5);
    expect(rayCylinder(0, 5, -5, 0, 0, 1, 0, 0, 1, 0, 3)).toBeNull();
    expect(rayCylinder(3, 1, -5, 0, 0, 1, 0, 0, 1, 0, 3)).toBeNull();
  });

  it("circle vs OBB push-out", () => {
    const push = circleVsObb(0, 1.3, 0.4, 0, 0, 1, 1, 0);
    expect(push).not.toBeNull();
    if (push) {
      expect(push[0]).toBeCloseTo(0, 6);
      expect(push[1]).toBeCloseTo(0.1, 6);
    }
    expect(circleVsObb(0, 3, 0.4, 0, 0, 1, 1, 0)).toBeNull();
    // 圆心在盒内沿最近边推出
    const inside = circleVsObb(0.9, 0, 0.4, 0, 0, 1, 1, 0);
    expect(inside).not.toBeNull();
    if (inside) expect(inside[0]).toBeCloseTo(0.5, 5);
    expect(circleVsCircle(0, 0, 0.5, 1, 0, 0.5)).toBeNull();
    const cc = circleVsCircle(0, 0, 0.5, 0.8, 0, 0.5);
    expect(cc).not.toBeNull();
    if (cc) {
      expect(cc[0]).toBeCloseTo(-0.2, 5);
      expect(cc[1]).toBeCloseTo(0, 5);
    }
  });

  it("angles round-trip and wrap", () => {
    const [dx, dy, dz] = anglesToDir(0.7, -0.3);
    const a = dirToAngles(dx, dy, dz);
    expect(a.yaw).toBeCloseTo(0.7, 5);
    expect(a.pitch).toBeCloseTo(-0.3, 5);
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(-Math.PI, 5);
    expect(wrapAngle(-Math.PI * 2 - 0.2)).toBeCloseTo(-0.2, 5);
    expect(turnToward(0.1, 0.5, 0.2)).toBeCloseTo(0.3, 5);
    expect(turnToward(0.1, -0.5, 0.2)).toBeCloseTo(-0.1, 5);
  });

  it("noise and RNG are deterministic", () => {
    expect(valueNoise2(1.3, 2.7, 5)).toBe(valueNoise2(1.3, 2.7, 5));
    expect(valueNoise2(1.3, 2.7, 5)).toBeGreaterThanOrEqual(0);
    expect(valueNoise2(1.3, 2.7, 5)).toBeLessThanOrEqual(1);
    expect(fbm2(3.1, 9.2, 3, 1)).toBeCloseTo(fbm2(3.1, 9.2, 3, 1), 12);
    const r1 = mulberry32(7);
    const r2 = mulberry32(7);
    expect(r1()).toBe(r2());
    expect(r1()).toBe(r2());
  });

  it("point to segment distance", () => {
    const r = pointSegment2D(0, 3, -5, 0, 5, 0);
    expect(r.dist).toBeCloseTo(3, 6);
    expect(r.t).toBeCloseTo(0.5, 6);
  });
});
