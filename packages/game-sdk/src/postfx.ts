import { vec2, vec4, float, uv, length, clamp, sin, fract, dot } from "three/tsl";

/** 与 pmndrs postprocessing `Vignette(offset, darkness)` 一致的暗角公式。 */
export function applyVignette(color: any, offset = 0.5, darkness = 0.5): any {
  const d = length(uv().sub(vec2(0.5)));
  const edge = offset * 0.799;
  const t = clamp(d.mul(darkness + offset).sub(0.8).div(edge - 0.8), 0.0, 1.0);
  const factor = t.mul(t).mul(float(3.0).sub(t.mul(2.0)));
  return vec4(color.rgb.mul(factor), color.a);
}

/** 与 pmndrs postprocessing `Noise(opacity, premultiply)`（SCREEN 混合）一致的胶片颗粒。 */
export function applyFilmGrain(color: any, opacity: number, time: any): any {
  const px = uv().mul(vec2(1920.0, 1080.0));
  const seed = px.add(vec2(0.0, time.mul(7919.0)));
  const noise = fract(sin(dot(seed, vec2(12.9898, 78.233))).mul(43758.5453));
  const c = color.rgb;
  // premultiply（noise *= color）+ SCREEN 混合 + opacity
  const lit = c.add(float(1.0).sub(c).mul(c.mul(noise.mul(opacity))));
  return vec4(lit, color.a);
}
