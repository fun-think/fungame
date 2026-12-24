/**
 * `CameraRig` 的纯算式（spec §8 相机那行 + brief Step 1）。
 *
 * 单列一个模块只为一件事：**「初始构图装得下整个体积」这条判据要能在 node 里钉住** —— 相机本身活到
 * WebGL 那边，测试看不见，而这几步纯算术（包围球半径、轨道夹取区间、初始机位）恰好是 Step 3 人工验收
 * 唯一能提前自动化的一半。`R` 里带着 `spread`：拉大层间距时体积变大，缩放区间与机位都要跟着挪。
 *
 * 与 `gems.ts` / `gemTargets.ts` 同规矩：不 import React / R3F，纯数进纯数出。
 */

/** 初始机位的观察方向（未归一）：从右上前方俯瞰体积（spec §8）。 */
const VIEW_DIR: readonly [number, number, number] = [1, 0.72, 1];

/** 初始机位距离 = R × 该系数。 */
const INITIAL_DISTANCE = 2.4;

/** 轨道最近距离 = R × 该系数（贴太近会穿进宝石里）。 */
const MIN_DISTANCE_FACTOR = 1.3;

/** 轨道最远距离 = R × 该系数（拉太远体积只剩一个点）。 */
const MAX_DISTANCE_FACTOR = 5;

export interface Framing {
  /** 体积包围球半径：体对角线的一半 × 层间距 */
  radius: number;
  /** OrbitControls.minDistance */
  minDistance: number;
  /** OrbitControls.maxDistance */
  maxDistance: number;
  /** 初始机位（target 恒为原点，所以这就是相机坐标） */
  position: readonly [number, number, number];
}

/**
 * 按体积尺寸与层间距算一次构图。
 *
 * 调用方负责把 `spread` 夹进合法区间（store 的 `clampSpread`）：`spread = 0` 会让 `maxDistance` 也变 0，
 * 而 OrbitControls 把 0 当成「上限 0」来夹半径 —— 相机会被吸到原点上。层间距本身夹在 [1.00, 2.20]，
 * 尺寸至少 1×1×1，所以这里拿到的 `radius` 恒为正。
 */
export function computeFraming(w: number, h: number, d: number, spread: number): Framing {
  const radius = 0.5 * Math.hypot(w, h, d) * spread;
  const [dx, dy, dz] = VIEW_DIR;
  // 归一化系数：先化成单位方向，再放到 R*2.4 的距离上
  const k = (radius * INITIAL_DISTANCE) / Math.hypot(dx, dy, dz);
  return {
    radius,
    minDistance: radius * MIN_DISTANCE_FACTOR,
    maxDistance: radius * MAX_DISTANCE_FACTOR,
    position: [dx * k, dy * k, dz * k],
  };
}
