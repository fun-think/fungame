/** 弯道下坡滑道：中心线横向摆动 x(s)、下坡坡度 slope(s)、高度 y(s) 与弯道倾斜 bank(s)，全部是以 TRACK_PERIOD 为周期的解析函数（s = 沿滑道累计里程，米… */

export const TRACK_PERIOD = 360;
/** 平均下坡梯度（每米下降的高度）；每圈下降 TRACK_DROP = 0.17 × 360 = 61.2 m */
export const TRACK_AVG_GRADE = 0.17;
export const TRACK_DROP = TRACK_AVG_GRADE * TRACK_PERIOD;

const TAU = Math.PI * 2;
const K = TRACK_PERIOD / TAU;
const W = TAU / TRACK_PERIOD;

// 坡度（下坡梯度 dy/ds 取正）：G0 + G1·cos(θ − P1) + G2·cos(2θ − P2)，范围约 0.035 … 0.305（2° … 17°）。
const P1 = 2.9;
const P2 = 1.1;
const G1 = 0.115;
const G2 = 0.04;

// 横向摆动 x(s) = X1·sin(θ + Q1) + X2·sin(2θ + Q2) + X3·sin(3θ + Q3)：最大航向约 30°，最小转弯半径约 58 m。
const Q1 = 0.3;
const Q2 = 0.6;
const Q3 = 0.2;
const X1 = 15;
const X2 = 6;
const X3 = 2.5;

/** 弯道倾斜：bank = clamp(−curvature × BANK_GAIN, ±BANK_MAX)，右转弯道右侧压低（弧度） */
const BANK_GAIN = 11;
export const BANK_MAX = 0.22;

/** 下坡梯度 dy/ds（正数 = 越远越低） */
export function slopeAt(s: number): number {
  const th = W * s;
  return TRACK_AVG_GRADE + G1 * Math.cos(th - P1) + G2 * Math.cos(2 * th - P2);
}

/** sin(坡度角) = slope / sqrt(1 + slope²)：重力沿滑道方向的分量系数 */
export function slopeSinAt(s: number): number {
  const g = slopeAt(s);
  return g / Math.sqrt(1 + g * g);
}

/** 坡度角（弧度，向下为正方向的反号：返回下坡倾角 atan(slope)） */
export function pitchAt(s: number): number {
  return Math.atan(slopeAt(s));
}

const HEIGHT_C0 = G1 * K * Math.sin(P1) + (G2 * K) / 2 * Math.sin(P2);

/** 中心线高度 y(s)（s = 0 处为 0，整体下降；满足 y(s + TRACK_PERIOD) = y(s) − TRACK_DROP） */
export function heightAt(s: number): number {
  const th = W * s;
  return -(TRACK_AVG_GRADE * s + G1 * K * Math.sin(th - P1) + ((G2 * K) / 2) * Math.sin(2 * th - P2)) - HEIGHT_C0;
}

/** 中心线横向坐标 x(s)（以 TRACK_PERIOD 为周期） */
export function curveXAt(s: number): number {
  const th = W * s;
  return X1 * Math.sin(th + Q1) + X2 * Math.sin(2 * th + Q2) + X3 * Math.sin(3 * th + Q3);
}

/** 航向斜率 dx/ds */
export function headingAt(s: number): number {
  const th = W * s;
  return W * (X1 * Math.cos(th + Q1) + 2 * X2 * Math.cos(2 * th + Q2) + 3 * X3 * Math.cos(3 * th + Q3));
}

/** 曲率 d²x/ds²（正值 = 向右弯） */
export function curvatureAt(s: number): number {
  const th = W * s;
  return -(W * W) * (X1 * Math.sin(th + Q1) + 4 * X2 * Math.sin(2 * th + Q2) + 9 * X3 * Math.sin(3 * th + Q3));
}

/** 弯道倾斜角（弧度）：右弯为负（右侧压低）；世界系里绕前进方向旋转 */
export function bankAt(s: number): number {
  const raw = -curvatureAt(s) * BANK_GAIN;
  return Math.max(-BANK_MAX, Math.min(BANK_MAX, raw));
}
