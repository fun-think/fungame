import { describe, expect, it } from "vitest";
import { scrollBackdrop, type ScrollableLayer } from "../scene/backdropScroll";
import { BACKDROP_LAYERS } from "../scene/backdropLayers";

function layer(factor: number, tileW = 100): ScrollableLayer {
  return { tex: { offset: { x: 0 } }, tileW, factor };
}

describe("scrollBackdrop", () => {
  it("位移 = speed × factor × dt / tileW（offset 单位是一份贴图）", () => {
    const l = layer(0.1, 50);
    scrollBackdrop([l], 10, 0.5);
    // 世界位移 0.5m，一份贴图 50m → offset 增加 0.01
    expect(l.tex.offset.x).toBeCloseTo(0.01, 9);
  });

  it("offset 递增：图案朝 -X 移动，与地面/水管同向", () => {
    const l = layer(0.3);
    scrollBackdrop([l], 8, 1 / 60);
    expect(l.tex.offset.x).toBeGreaterThan(0);
  });

  it("暂停（dt=0）或速度归零时不推进", () => {
    const a = layer(0.2);
    scrollBackdrop([a], 10, 0);
    expect(a.tex.offset.x).toBe(0);
    scrollBackdrop([a], 0, 0.5);
    expect(a.tex.offset.x).toBe(0);
  });

  it("tileW 非法时跳过而不是算出 Infinity/NaN", () => {
    const bad = layer(0.2, 0);
    scrollBackdrop([bad], 10, 0.5);
    expect(bad.tex.offset.x).toBe(0);
    expect(Number.isFinite(bad.tex.offset.x)).toBe(true);
  });

  it("同一帧里远层推进量小于近层（视差顺序）", () => {
    const far = layer(0.05);
    const near = layer(0.18);
    scrollBackdrop([far, near], 9, 1 / 60);
    expect(far.tex.offset.x).toBeGreaterThan(0);
    expect(far.tex.offset.x).toBeLessThan(near.tex.offset.x);
  });

  it("多层共用同一 dt 时互不干扰，可重复调用累加", () => {
    const l = layer(0.1, 100);
    for (let i = 0; i < 60; i++) scrollBackdrop([l], 10, 1 / 60);
    // 1 秒 × 10m/s × 0.1 = 1m 世界位移 → 1/100 份贴图
    expect(l.tex.offset.x).toBeCloseTo(0.01, 6);
  });
});

describe("背景层配置", () => {
  it("按 z 从远到近排列，绘制顺序也是远到近", () => {
    for (let i = 1; i < BACKDROP_LAYERS.length; i++) {
      expect(BACKDROP_LAYERS[i].z).toBeGreaterThan(BACKDROP_LAYERS[i - 1].z);
      expect(BACKDROP_LAYERS[i].renderOrder).toBeGreaterThan(
        BACKDROP_LAYERS[i - 1].renderOrder,
      );
    }
  });

  it("越近的层视差系数越大，且都慢于地面/水管（<1）", () => {
    for (let i = 1; i < BACKDROP_LAYERS.length; i++) {
      expect(BACKDROP_LAYERS[i].factor).toBeGreaterThan(BACKDROP_LAYERS[i - 1].factor);
    }
    for (const cfg of BACKDROP_LAYERS) {
      expect(cfg.factor).toBeGreaterThan(0);
      expect(cfg.factor).toBeLessThan(1);
      expect(cfg.height).toBeGreaterThan(0);
    }
  });

  it("远处的层更大（世界尺寸更大，屏幕上才不至于缩成一个点）", () => {
    // 远山 38 > 中景 24 > 近林 18
    expect(BACKDROP_LAYERS[0].height).toBeGreaterThan(BACKDROP_LAYERS[1].height);
    expect(BACKDROP_LAYERS[1].height).toBeGreaterThan(BACKDROP_LAYERS[2].height);
  });
});
