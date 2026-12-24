import { describe, it, expect } from "vitest";
import { computeFraming } from "../../three/cameraFraming";

/**
 * brief Step 1 的那几个数（`R = 0.5*hypot(w,h,d)*spread`、`minDistance R*1.3`、`maxDistance R*5`、
 * 机位 `normalize(1,0.72,1) * R*2.4`）是 Step 3 人工验收唯一能提前自动化的部分：系数写反、忘记带
 * spread、归一化漏掉，画面上都是「镜头忽远忽近 / 开局装不下体积」，肉眼最难定位。
 *
 * 下面**一律钉字面量**而不是把实现的表达式重抄一遍：算式与测试同时手滑（比如 `hypot` 少一项、系数
 * 少乘 0.5）时，重抄式子的测试会跟着一起绿。字面量按 4×4×4 @ spread 1.35 手算：
 * R = 0.5·√48·1.35 = 4.6765372 → min 6.0794983 / max 23.3826859 / 机位距离 11.2236892。
 */
describe("computeFraming", () => {
  it("第 1 关（4×4×4 @ 默认层间距 1.35）：半径、两条缩放夹取、机位距离都是手算字面量", () => {
    const f = computeFraming(4, 4, 4, 1.35);
    expect(f.radius).toBeCloseTo(4.6765372, 6);
    expect(f.minDistance).toBeCloseTo(6.0794983, 6);
    expect(f.maxDistance).toBeCloseTo(23.3826859, 6);
    expect(Math.hypot(...f.position)).toBeCloseTo(11.2236892, 6);
    expect(f.minDistance).toBeLessThan(f.maxDistance); // 区间反了 = 滚轮一动就跳飞
  });

  it("初始机位落在 normalize(1,0.72,1) 方向 —— 并且落在缩放夹取区间之内", () => {
    const f = computeFraming(7, 7, 6, 2.2);
    const [x, y, z] = f.position;
    const len = Math.hypot(x, y, z);
    // 方向：y/x = 0.72、z = x（不归一化就会得到距离对、方向歪的机位）
    expect(y / x).toBeCloseTo(0.72, 9);
    expect(z).toBeCloseTo(x, 12);
    expect(len).toBeCloseTo(f.radius * 2.4, 9);
    // 区间外就会更糟：OrbitControls 第一次 update() 就把机位夹走，开局构图对不上 spec §8
    expect(len).toBeGreaterThan(f.minDistance);
    expect(len).toBeLessThan(f.maxDistance);
  });

  it("复位机位的极角在 minPolarAngle/maxPolarAngle 之内且离两端都有富余", () => {
    const [x, y, z] = computeFraming(5, 5, 5, 1.5).position;
    const phi = Math.acos(y / Math.hypot(x, y, z)) / Math.PI; // 单位 π
    expect(phi).toBeCloseTo(0.350103, 5);
    // CameraRig 里那两条字面量（spec §7.3）：越界的话 OrbitControls 会把 `V` 复位的机位拍到极角边界上，
    // 复位看起来「没回到原处」，而 VIEW_DIR 的 y 与这两条常量谁被改动都会在这里露出来。
    expect(phi).toBeGreaterThan(0.12);
    expect(phi).toBeLessThan(0.88);
    expect(Math.min(phi - 0.12, 0.88 - phi)).toBeGreaterThan(0.15);
    expect(z).toBeGreaterThan(0); // 方位角方向也别反（没设方位夹取，靠这条兜住镜像）
  });

  it("R 带 spread：层间距拉大一倍，包围球 / 夹取区间 / 机位距离一起翻倍（漏掉 spread 是这条唯一的杀手）", () => {
    const one = computeFraming(6, 6, 5, 1.0);
    const two = computeFraming(6, 6, 5, 2.0);
    expect(two.radius).toBeCloseTo(one.radius * 2, 12);
    expect(two.minDistance).toBeCloseTo(one.minDistance * 2, 12);
    expect(two.maxDistance).toBeCloseTo(one.maxDistance * 2, 12);
    for (let i = 0; i < 3; i++) {
      expect(two.position[i]).toBeCloseTo(one.position[i] * 2, 12);
    }
  });

  it("R 比格心包围球更保守（多出来的那圈是宝石自身尺寸与透视的余量），退化到 1×1×1 也不会给出 0 距离", () => {
    const f = computeFraming(4, 4, 4, 1.35);
    // 格心（不是体积角）的包围球：边长是 w-1 / h-1 / d-1
    const centers = 0.5 * Math.hypot(3, 3, 3) * 1.35;
    expect(f.radius).toBeGreaterThan(centers);
    const tiny = computeFraming(1, 1, 1, 1); // store 的占位盘：机位与区间都必须还是正数
    expect(tiny.radius).toBeGreaterThan(0);
    expect(tiny.maxDistance).toBeGreaterThan(tiny.minDistance);
    expect(Math.hypot(...tiny.position)).toBeGreaterThan(0);
  });
});
