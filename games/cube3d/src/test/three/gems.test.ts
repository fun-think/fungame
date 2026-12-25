import { describe, it, expect } from "vitest";
import { GEM_KINDS, clampFade, fadeOf } from "../../three/gems";
import { REST_FADE } from "../../three/pickerLogic";

/**
 * `GemKind.geometry` 按 brief 声明成 `BufferGeometry`，而 `parameters` 是各具体几何体类才带的字段，
 * 基类类型里没有 —— 测试要读它就只在这一个地方收口。缺字段时返回 `{}`，下面的 toMatchObject 会直接判失败。
 */
const params = (kind: number): Record<string, unknown> =>
  (GEM_KINDS[kind].geometry as unknown as { parameters?: Record<string, unknown> }).parameters ?? {};

describe("GEM_KINDS 色板表", () => {
  it("顺序与 spec §4 表（= game 的 type id）严格一致，改一行就会让颜色和规则错开", () => {
    expect(GEM_KINDS.map((k) => [k.name, k.hex, k.geometry.type])).toEqual([
      ["方晶", "#4fa8ff", "BoxGeometry"],
      ["棱晶", "#ff6b4a", "IcosahedronGeometry"],
      ["八面", "#5ce0a0", "OctahedronGeometry"],
      ["圆晶", "#ffc94f", "SphereGeometry"],
      ["环晶", "#c07bff", "TorusGeometry"],
      ["锥晶", "#ff7bc0", "TetrahedronGeometry"],
    ]);
  });

  it("几何体参数是 spec §4 定的字面量（半径 / 段数写错，颜色和形状都对、就是尺寸不对，肉眼最难抓）", () => {
    expect(params(0)).toMatchObject({ width: 0.76, height: 0.76, depth: 0.76 });
    expect(params(1)).toMatchObject({ radius: 0.46 });
    expect(params(2)).toMatchObject({ radius: 0.52 });
    expect(params(3)).toMatchObject({ radius: 0.42, widthSegments: 20, heightSegments: 14 });
    expect(params(4)).toMatchObject({ radius: 0.3, tube: 0.135, radialSegments: 12, tubularSegments: 20 });
    expect(params(5)).toMatchObject({ radius: 0.56 });
  });

  it("每种几何体都带着定位缓冲，可以直接挂进 InstancedMesh", () => {
    for (const k of GEM_KINDS) expect(k.geometry.getAttribute("position").count).toBeGreaterThan(0);
  });
});

describe("clampFade", () => {
  it("夹回 [0,1]", () => {
    expect(clampFade(0.4)).toBe(0.4);
    expect(clampFade(5)).toBe(1);
    expect(clampFade(-1)).toBe(0);
  });

  it("坏值往「淡掉」而不是「死活不淡」塌：+Infinity 是 1；NaN / -Infinity 无从判断按不淡（NaN 进 instanceColor 会渲染成垃圾）", () => {
    expect(clampFade(Number.POSITIVE_INFINITY)).toBe(1);
    expect(clampFade(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(clampFade(NaN)).toBe(0);
  });
});

describe("fadeOf", () => {
  const NO_MAP = new Map<number, number>();

  it("fadeMap 为空（Task 14 落地前的常态）且没悬停 → 一律不淡", () => {
    expect(fadeOf(0, NO_MAP, null)).toBe(0);
    expect(fadeOf(12, NO_MAP, null)).toBe(0);
  });

  it("悬停时目标格 0，其余格 REST_FADE", () => {
    expect(fadeOf(5, NO_MAP, 5)).toBe(0);
    expect(fadeOf(6, NO_MAP, 5)).toBe(REST_FADE);
  });

  it("fadeMap 优先：鬼影的 0.85 压过「目标格不淡」，没记录的格仍走 hover 档", () => {
    const ghosts = new Map([[5, 0.85]]);
    expect(fadeOf(5, ghosts, 5)).toBe(0.85);
    expect(fadeOf(4, ghosts, 5)).toBe(REST_FADE);
    expect(fadeOf(4, ghosts, null)).toBe(0);
  });

  it("fadeMap 里的脏值被夹回 [0,1]，正无穷按彻底淡掉", () => {
    const dirty = new Map([[1, 5], [2, -1], [3, NaN], [4, Number.POSITIVE_INFINITY]]);
    expect(fadeOf(1, dirty, null)).toBe(1);
    expect(fadeOf(2, dirty, null)).toBe(0);
    expect(fadeOf(3, dirty, null)).toBe(0);
    expect(fadeOf(4, dirty, null)).toBe(1);
  });
});
