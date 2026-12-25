import { describe, it, expect } from "vitest";
import { LEVELS } from "../../game/levels";
import { SPREAD_MAX, SPREAD_MIN } from "../../state/store";
import { computeFraming } from "../../three/cameraFraming";
import { BG_HEX } from "../../three/gems";
import {
  BG_SPHERE_RADIUS,
  CAMERA_FAR,
  GRADIENT_BOTTOM_HEX,
  GRADIENT_TOP_HEX,
  HEMI_GROUND_HEX,
  HEMI_SKY_HEX,
  KEY_LIGHT_DISTANCE,
  KEY_LIGHT_HEX,
  KEY_LIGHT_POS,
  RIM_LIGHT_HEX,
  RIM_LIGHT_POS,
  SHADOW_NEAR,
  SHADOW_PAD,
  createBoundsEdges,
  fitShadowCamera,
} from "../../three/sceneFit";

/**
 * Task 17 里唯一能在 node 里钉住的两件事：**阴影相机到底罩不罩得住体积**、**背景球到底包不包括最远的
 * 机位**（GLSL 与 drei 的灯光面板都得等 WebGL 上下文，画面上又没人能看出「阴影框小了 3 倍」）。
 * 两条判据都是「合法区间全扫一遍」而不是只测默认值：brief 要求 spread 在 [1.00, 2.20] 随便拉，
 * 只测 1.35 的话，拉满层间距时才会露出「外圈宝石不进阴影图 / 天空被相机穿出去」。
 *
 * 字面量一律手算（同 `cameraFraming.test.ts` 的规矩）：把实现的式子重抄一遍的测试，会和实现一起手滑。
 */

/** 六个关卡 × 三个层间距（两端 + 默认）：合法区间的边界都在里面。 */
const CASES: readonly [number, number, number, number][] = LEVELS.flatMap((l) =>
  [SPREAD_MIN, 1.35, SPREAD_MAX].map((s) => [l.w, l.h, l.d, s] as [number, number, number, number]),
);

describe("fitShadowCamera", () => {
  it("第 1 关默认层间距：半宽 / near / far 都是手算字面量", () => {
    // R = 0.5·√48·1.35 = 4.6765372；半宽 = R·1.02 = 4.7700679；far = hypot(6,10,7) + 半宽 = 13.6014705 + 4.7700679
    const f = fitShadowCamera(computeFraming(4, 4, 4, 1.35).radius);
    expect(f.extent).toBeCloseTo(4.7700679, 6);
    expect(f.near).toBe(0.1);
    expect(f.far).toBeCloseTo(18.3715384, 6);
    expect(KEY_LIGHT_DISTANCE).toBeCloseTo(13.6014705, 6);
  });

  it("最大体积拉满层间距：半宽已经远超 three 默认的 ±5（默认值会把 3 倍体积切没）", () => {
    const f = fitShadowCamera(computeFraming(7, 7, 6, SPREAD_MAX).radius);
    expect(f.extent).toBeCloseTo(12.988089, 6);
    expect(f.extent).toBeGreaterThan(5); // DirectionalLightShadow 的 OrthographicCamera 默认就是 ±5
  });

  it("全关卡 × 全层间距：三条覆盖判据一条都不破（包围球整个落在正交视锥与 near/far 之间）", () => {
    for (const [w, h, d, s] of CASES) {
      const { radius, maxDistance } = computeFraming(w, h, d, s);
      const f = fitShadowCamera(radius);
      const label = `${w}×${h}×${d} @ ${s}`;
      expect(f.extent, `半宽罩不住包围球：${label}`).toBeGreaterThanOrEqual(radius);
      expect(f.near, `近裁剪面切掉了最靠灯的一层：${label}`).toBeLessThanOrEqual(KEY_LIGHT_DISTANCE - radius);
      expect(f.far, `远裁剪面切掉了体积背面：${label}`).toBeGreaterThanOrEqual(KEY_LIGHT_DISTANCE + radius);
      expect(f.near, `near 必须为正：${label}`).toBeGreaterThan(0);
      expect(Number.isFinite(f.far), `far 必须是有限数：${label}`).toBe(true);
      // 阴影框至少要有整颗包围球，才有资格谈别的（顺带把 maxDistance 的 R*5 系数认一遍）
      expect(maxDistance, `构图半径跑偏：${label}`).toBeCloseTo(radius * 5, 9);
    }
  });

  it("near = 0.1 在最坏情形（7×7×6 @ 2.2）还留着 8 倍富余", () => {
    // 这条钉的是「以后有人把主光挪近 / 把 SPREAD_MAX 调大」时的报警器：
    // 余量掉到 1 以下 = 最靠灯的宝石开始不进阴影图，画面表现是外圈阴影莫名消失。
    const worst = computeFraming(7, 7, 6, SPREAD_MAX).radius;
    const slack = KEY_LIGHT_DISTANCE - worst; // 0.8680499
    expect(slack).toBeCloseTo(0.8680499, 6);
    expect(slack / SHADOW_NEAR).toBeGreaterThan(8);
    expect(SHADOW_NEAR * SHADOW_PAD).toBeLessThan(slack);
  });
});

describe("背景渐变球的半径", () => {
  it("全关卡：球包住最远的机位，且球面远侧仍在相机远裁剪面之内", () => {
    let farthestOrbit = 0;
    for (const [w, h, d, s] of CASES) {
      farthestOrbit = Math.max(farthestOrbit, computeFraming(w, h, d, s).maxDistance);
    }
    expect(farthestOrbit).toBeCloseTo(63.667103, 5); // 7×7×6 @ 2.2 → R·5
    // 穿出去 = 天空从画面退场，露出 <color attach="background"> 的纯色一块
    expect(BG_SPHERE_RADIUS).toBeGreaterThan(farthestOrbit);
    // 球面上最远的可见点在「机位到球心 + 半径」处，超出 far 就被裁掉
    expect(BG_SPHERE_RADIUS + farthestOrbit).toBeLessThan(CAMERA_FAR);
    // 两头都要有富余，别贴着边界活（1.7 倍以下的余量撑不住下一次改关卡尺寸）
    expect(BG_SPHERE_RADIUS / farthestOrbit).toBeGreaterThan(3);
    expect((BG_SPHERE_RADIUS + farthestOrbit) / CAMERA_FAR).toBeLessThan(0.5);
  });
});

describe("createBoundsEdges", () => {
  it("正好 12 条棱 = 24 个顶点：BoxGeometry 那 24 个面顶点按坐标并成 8 个角", () => {
    const edges = createBoundsEdges(4, 4, 4);
    const pos = edges.getAttribute("position");
    // 24 条（每条棱被相邻两面各报一次）如果没并掉，opacity 0.12 会被同一条棱叠成约 0.22
    expect(pos.count).toBe(24);
    expect(edges.getAttribute("normal")).toBeUndefined(); // 线框不吃光照，也不该带法向
    expect(edges.parameters.thresholdAngle).toBe(1); // 共面的面对角线靠它剔掉
    edges.dispose();
  });

  it("三条轴各按 w/h/d：参数顺序写反在这里就会露出来", () => {
    const edges = createBoundsEdges(7, 6, 5);
    const a = edges.getAttribute("position").array as ArrayLike<number>;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < a.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], a[i + k]);
        max[k] = Math.max(max[k], a[i + k]);
      }
    }
    // 盒子以原点为中心（体积中心 = 轨道中心 = 中心点光的位置），半宽 = 尺寸的一半
    expect([max[0] - min[0], max[1] - min[1], max[2] - min[2]]).toEqual([7, 6, 5]);
    expect([min[0] + max[0], min[1] + max[1], min[2] + max[2]]).toEqual([0, 0, 0]);
    edges.dispose();
  });
});

describe("brief Step 1 的字面量", () => {
  it("灯光颜色与位置逐字对上 spec §8 / brief", () => {
    expect(KEY_LIGHT_POS).toEqual([6, 10, 7]);
    expect(RIM_LIGHT_POS).toEqual([-6, -2, -7]);
    expect(KEY_LIGHT_HEX).toBe("#fff7ea");
    expect(RIM_LIGHT_HEX).toBe("#7fa6d8");
    expect(HEMI_SKY_HEX).toBe("#6f8bb5");
    expect(HEMI_GROUND_HEX).toBe("#12161c");
  });

  it("背景渐变的地平端就是 X-ray 的淡出终点（同一个 hex，不许有人手抄第二份）", () => {
    expect(GRADIENT_BOTTOM_HEX).toBe(BG_HEX);
    expect(GRADIENT_TOP_HEX).not.toBe(GRADIENT_BOTTOM_HEX); // 两端同色 = 渐变白写
  });
});
