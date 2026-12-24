import { asset } from "../asset";
/**
 * 视差背景层的配置表（纯数据，不 import React / three，方便单测）。
 *
 * 素材：OpenGameArt "Hills Scenery Background, seamless"（CC0，作者 tigitalart），
 * 经 tools/make_layers.py 重新调色 / 裁带后落在 public/bg/。
 * 贴图宽度不写死：渲染时按当前相机与画幅反解需要覆盖多宽（见 Backdrop.tsx）。
 */
export interface LayerCfg {
  url: string;
  /** 平面所在 z（越负越远） */
  z: number;
  /** 平面世界高度（米）；宽度 = height × 贴图长宽比 × 份数，按原图比例不拉伸 */
  height: number;
  /** 视差系数（相对世界滚动速度，越小代表越远、走得越慢） */
  factor: number;
  /** 绘制顺序（远 → 近） */
  renderOrder: number;
}

/** 远 → 近。三层颜色已按空气透视烘进贴图：远蓝、中青、近绿。 */
export const BACKDROP_LAYERS: readonly LayerCfg[] = [
  { url: asset("/bg/layer-hills.png"), z: -240, height: 38, factor: 0.05, renderOrder: -300 },
  { url: asset("/bg/layer-mid.png"), z: -160, height: 24, factor: 0.1, renderOrder: -200 },
  { url: asset("/bg/layer-forest.png"), z: -95, height: 18, factor: 0.18, renderOrder: -100 },
] as const;
