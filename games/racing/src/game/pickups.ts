import { GAPS, GAP_LENGTH, TRACK_LENGTH, findStraights, sampleAt, toGapMeters } from "./track";

/** 金币悬浮高度 */
export const COIN_Y = 1.1;
/**
 * 跳板尺寸：几乎铺满路宽避免从侧面漏过，斜面角 atan(RISE/RUN) 决定弹射强度。
 * 斜面角约 10 度：再陡（如 17 度）满油能飞 110m 以上，落点会被带进跨河点之后的弯道。
 */
export const RAMP_WIDTH = 14;
export const RAMP_RUN = 15;
export const RAMP_RISE = 2.6;
/** 跳板同时给的额外速度 */
const STRAIGHT_BOOST = 10;
const GAP_BOOST = 8;
/** 加速跳板放在直道起点后这么远，留出起步助跑距离 */
const RAMP_SPOT = 60;
/** 跳板起跳点距跨河缺口至少这么远，保证满氮气落下时也已经越过缺口 */
const RAMP_LANDING = 115;
/** 缺口前那块跳板的中心距缺口边缘的距离 */
const GAP_RAMP_RUN = 9.5;

const STRAIGHTS = findStraights();

export interface Coin {
  x: number;
  z: number;
  taken: boolean;
}

export interface Ramp {
  x: number;
  z: number;
  angle: number;
  boost: number;
}

/** 跳板：直道中段给加速跳，每个缺口前那块是过河的必需条件 */
export const RAMPS: Ramp[] = (() => {
  const ramps: Ramp[] = [];

  for (const straight of STRAIGHTS) {
    if (straight.length < 55) continue;
    /** 跳板放在直道前段：满氮气起跳能飞 100m，落点要留在直道内、更要避开跨河缺口 */
    const u = straight.fromU + RAMP_SPOT / TRACK_LENGTH;
    if (toGapMeters(u) < RAMP_LANDING) continue;
    const p = sampleAt(u);
    ramps.push({ x: p.x, z: p.z, angle: p.angle, boost: STRAIGHT_BOOST });
  }

  for (const gap of GAPS) {
    const p = sampleAt(gap.u - (GAP_LENGTH / 2 + GAP_RAMP_RUN) / TRACK_LENGTH);
    ramps.push({ x: p.x, z: p.z, angle: p.angle, boost: GAP_BOOST });
  }

  return ramps;
})();

/** 金币只在直道上成链摆放，S 形横向穿行引导走线，并避开跳板体积 */
export const COINS: Coin[] = (() => {
  const coins: Coin[] = [];

  for (const straight of STRAIGHTS) {
    const span = straight.toU - straight.fromU;
    const from = straight.fromU + span * 0.12;
    const to = straight.toU - span * 0.12;
    const count = Math.max(4, Math.floor(((to - from) * TRACK_LENGTH) / 6));

    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const u = from + (to - from) * t;
      if (toGapMeters(u) < GAP_LENGTH / 2 + 3) continue;
      const p = sampleAt(u, Math.sin(t * Math.PI * 2) * 3.2);
      const onRamp = RAMPS.some((r) => Math.hypot(r.x - p.x, r.z - p.z) < RAMP_RUN / 2 + 2.5);
      if (onRamp) continue;
      coins.push({ x: p.x, z: p.z, taken: false });
    }
  }

  return coins;
})();

/** 把金币全部复位（每局开始与每圈结束时调用） */
export function resetCoins(): void {
  for (const coin of COINS) coin.taken = false;
}
