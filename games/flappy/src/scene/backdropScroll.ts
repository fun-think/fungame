/** 视差背景的滚动推进（纯函数，便于单测）。 */
export interface ScrollableLayer {
  tex: { offset: { x: number } };
  /** 一张贴图在世界里的宽度（米） */
  tileW: number;
  /** 视差系数（相对世界滚动速度） */
  factor: number;
}

/** 让背景层按各自系数滚动。 */
export function scrollBackdrop(
  layers: readonly ScrollableLayer[],
  speed: number,
  dt: number,
): void {
  if (!(speed > 0) || !(dt > 0)) return;
  for (const layer of layers) {
    if (!(layer.tileW > 0)) continue;
    layer.tex.offset.x += (speed * layer.factor * dt) / layer.tileW;
  }
}
