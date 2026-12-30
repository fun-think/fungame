/** 全角色共用的格斗姿态库：由引擎状态 + 时间生成 IK 目标，实现流畅的程序化骨骼动画 */
import type { FighterState, MoveId } from "../game/types";
import type { Pose, Vec3 } from "./rig";

type FPose = Required<Pose>;

const BASE: FPose = {
  hip: [0, -0.055, -0.015],
  hips: [6, -26, 0],
  spine: [4, -6, 0],
  chest: [4, -8, 0],
  neck: [-2, 12, 0],
  head: [-3, 16, 0],
  shoulderL: [0, 0, -3],
  shoulderR: [0, 0, 3],
  handL: [0.1, 0.63, 0.235],
  handR: [-0.095, 0.71, 0.08],
  handLRot: [0, 0, 0],
  handRRot: [0, 0, 0],
  elbowL: [0.85, -0.65, 0.2],
  elbowR: [-0.9, -0.45, 0.0],
  footL: [0.105, 0.118, 0.155],
  footR: [-0.12, 0.118, -0.135],
  footLRot: [0, -6, 0],
  footRRot: [0, 10, 0],
  kneeL: [0.2, 0.15, 1],
  kneeR: [-0.35, 0.15, 1],
  tail: [0, 0, 0],
  tailTip: [0, 0, 0],
};

function P(over: Partial<Pose>): FPose {
  return { ...BASE, ...over };
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (u: number) => { const x = clamp01(u); return x * x * (3 - 2 * x); };
const easeIn = (u: number) => { const x = clamp01(u); return x * x; };

const KEYS: (keyof FPose)[] = [
  "hip", "hips", "spine", "chest", "neck", "head", "shoulderL", "shoulderR",
  "handL", "handR", "handLRot", "handRRot", "elbowL", "elbowR",
  "footL", "footR", "footLRot", "footRRot", "kneeL", "kneeR", "tail", "tailTip",
];

function lerpPose(a: FPose, b: FPose, u: number): FPose {
  const out = {} as FPose;
  for (const k of KEYS) {
    const va = a[k], vb = b[k];
    out[k] = [va[0] + (vb[0] - va[0]) * u, va[1] + (vb[1] - va[1]) * u, va[2] + (vb[2] - va[2]) * u];
  }
  return out;
}

function addPose(p: FPose, delta: Partial<Record<keyof FPose, Vec3>>): FPose {
  const out = { ...p };
  for (const k of Object.keys(delta) as (keyof FPose)[]) {
    const d = delta[k]!;
    const v = out[k];
    out[k] = [v[0] + d[0], v[1] + d[1], v[2] + d[2]];
  }
  return out;
}

/* ------------------------------------------------------------------ 基础姿态 */

const GUARD_BLOCK = P({
  hip: [0, -0.085, -0.005],
  hips: [8, -22, 0], spine: [6, -6, 0], chest: [6, -8, 0], neck: [4, 10, 0], head: [5, 12, 0],
  handL: [0.055, 0.655, 0.205], handR: [-0.125, 0.664, 0.115],
  elbowL: [0.65, -0.55, 0.35], elbowR: [-0.8, -0.55, 0.05],
  footL: [0.1, 0.118, 0.14], footR: [-0.125, 0.118, -0.12],
  footLRot: [0, -10, 0], footRRot: [0, 12, 0],
});

const CROUCH = P({
  hip: [0, -0.165, -0.01],
  hips: [16, -24, 0], spine: [10, -6, 0], chest: [10, -8, 0], neck: [-6, 14, 0], head: [-10, 16, 0],
  handL: [0.1, 0.49, 0.21], handR: [-0.165, 0.565, 0.15],
  elbowL: [0.85, -0.5, 0.25], elbowR: [-0.85, -0.5, 0.0],
  footL: [0.115, 0.118, 0.105], footR: [-0.13, 0.118, -0.11],
  footLRot: [0, -12, 0], footRRot: [0, 16, 0],
  kneeL: [0.35, 0.25, 1], kneeR: [-0.5, 0.25, 1],
});

const CROUCH_BLOCK = P({
  hip: [0, -0.18, -0.01],
  hips: [18, -22, 0], spine: [11, -6, 0], chest: [11, -8, 0], neck: [0, 12, 0], head: [-2, 14, 0],
  handL: [-0.02, 0.5315, 0.2315], handR: [-0.16, 0.55, 0.145],
  elbowL: [0.6, -0.65, 0.2], elbowR: [-0.85, -0.5, 0.0],
  footL: [0.115, 0.118, 0.105], footR: [-0.13, 0.118, -0.11],
  footLRot: [0, -12, 0], footRRot: [0, 16, 0],
  kneeL: [0.35, 0.25, 1], kneeR: [-0.5, 0.25, 1],
});

const DASH_POSE = P({
  hip: [0, -0.13, 0.05],
  hips: [24, -18, 0], spine: [10, -2, 0], chest: [8, -2, 0], neck: [-14, 10, 0], head: [-18, 12, 0],
  handL: [0.15, 0.52, 0.18], handR: [-0.14, 0.58, 0.25],
  elbowL: [0.9, -0.3, -0.2], elbowR: [-0.9, -0.4, 0.0],
  footL: [0.1, 0.15, 0.27], footR: [-0.12, 0.13, -0.22],
  footLRot: [0, -4, 0], footRRot: [28, 8, 0],
  kneeL: [0.15, 0, 1], kneeR: [-0.2, -0.2, 1],
});

const JUMP_RISE = P({
  hip: [0, 0.01, 0],
  hips: [6, -18, 0], spine: [3, -2, 0], chest: [2, -2, 0], neck: [-2, 10, 0], head: [-2, 12, 0],
  handL: [0.13, 0.72, 0.19], handR: [-0.08, 0.74, 0.12],
  elbowL: [0.9, -0.4, 0.2], elbowR: [-0.85, -0.5, 0.15],
  footL: [0.09, 0.31, 0.11], footR: [-0.11, 0.24, -0.07],
  footLRot: [22, -4, 0], footRRot: [28, 8, 0],
  kneeL: [0.2, 0.5, 1], kneeR: [-0.3, 0.5, 1],
});

const JUMP_FALL = P({
  hip: [0, 0.015, 0],
  hips: [4, -18, 0], spine: [2, -2, 0], chest: [2, -2, 0], neck: [-2, 10, 0], head: [-2, 12, 0],
  handL: [0.15, 0.7, 0.19], handR: [-0.1, 0.72, 0.1],
  elbowL: [0.9, -0.4, 0.2], elbowR: [-0.85, -0.5, 0.15],
  footL: [0.1, 0.17, 0.12], footR: [-0.11, 0.14, -0.05],
  footLRot: [10, -4, 0], footRRot: [18, 8, 0],
  kneeL: [0.2, 0.25, 1], kneeR: [-0.3, 0.25, 1],
});

/* ------------------------------------------------------------------ 普通技 */

const JAB_WIND = P({
  hip: [0, -0.058, -0.02],
  hips: [6, -22, 0], spine: [4, -5, 0], chest: [4, -7, 0], neck: [-2, 10, 0], head: [-3, 14, 0],
  handL: [0.11, 0.63, 0.19], handR: [-0.095, 0.71, 0.08],
});

const JAB_STRIKE = P({
  hip: [0, -0.06, 0.035],
  hips: [8, -36, 0], spine: [5, -8, 0], chest: [5, -10, 0], neck: [-2, 20, 0], head: [-3, 24, 0],
  shoulderL: [0, -5, -4],
  handL: [0.03, 0.655, 0.43], handR: [-0.11, 0.7, 0.139],
  elbowL: [0.55, -0.35, 0.15], elbowR: [-0.9, -0.45, 0.0],
  footL: [0.11, 0.118, 0.175], footR: [-0.12, 0.118, -0.135],
});

const LOWJAB_WIND = P({
  ...CROUCH,
  handL: [0.11, 0.49, 0.17],
});

const LOWJAB_STRIKE = P({
  ...CROUCH,
  hip: [0, -0.17, 0.025],
  hips: [18, -32, 0], spine: [10, -8, 0], chest: [10, -10, 0], neck: [-8, 20, 0], head: [-12, 22, 0],
  handL: [0.03, 0.43, 0.41], handR: [-0.19, 0.5434, 0.1472],
  elbowL: [0.55, -0.3, 0.2],
});

const HEAVY_WIND = P({
  hip: [-0.015, -0.07, -0.035],
  hips: [4, -44, 0], spine: [3, -10, 0], chest: [4, -12, 0], neck: [0, 28, 0], head: [0, 30, 0],
  handR: [-0.15, 0.63, 0.02], handL: [0.09, 0.64, 0.25],
  elbowR: [-1.0, -0.4, -0.35], elbowL: [0.8, -0.6, 0.25],
  footR: [-0.145, 0.118, -0.16],
});

const HEAVY_STRIKE = P({
  hip: [-0.02, -0.075, 0.075],
  hips: [10, 22, 0], spine: [6, 8, 0], chest: [6, 10, 0], neck: [-2, -16, 0], head: [-3, -20, 0],
  shoulderR: [0, 6, 4],
  handR: [-0.01, 0.655, 0.44], handL: [0.1153, 0.6638, 0.2002],
  elbowR: [-0.55, -0.35, 0.15], elbowL: [0.85, -0.5, 0.0],
  footL: [0.11, 0.118, 0.19], footR: [-0.11, 0.118, -0.18],
  footRRot: [0, 34, 0], footLRot: [0, -14, 0],
  kneeR: [-0.2, 0.2, 1],
});

const KICK_WIND = P({
  hip: [0.01, -0.055, 0.0],
  hips: [-2, -12, 0], spine: [-2, 2, 0], chest: [-2, 2, 0], neck: [2, 2, 0], head: [2, 2, 0],
  handL: [0.14, 0.62, 0.18], handR: [-0.09, 0.66, 0.1],
  footR: [-0.05, 0.34, 0.16], footRRot: [25, 10, 0],
  footL: [0.09, 0.118, 0.12],
  kneeR: [-0.3, 0.4, 1],
});

const KICK_STRIKE = P({
  hip: [0.01, -0.03, 0.04],
  hips: [-14, 26, 6], spine: [-6, 6, 2], chest: [-6, 8, 2], neck: [10, -12, -2], head: [12, -14, -2],
  handL: [0.19, 0.55, -0.03], handR: [-0.13, 0.67, 0.11],
  elbowL: [0.8, -0.3, -0.6], elbowR: [-0.8, -0.7, 0.1],
  footR: [-0.045, 0.5, 0.47], footRRot: [-28, 0, -18],
  footL: [0.075, 0.118, 0.04], footLRot: [0, -22, 0],
  kneeR: [-0.15, 0.35, 1], kneeL: [0.15, 0.1, 1],
});

const LAUNCHER_WIND = P({
  ...CROUCH,
  hips: [18, -30, 0], spine: [10, -8, 0], chest: [10, -10, 0],
  handR: [-0.165, 0.52, 0.16], elbowR: [-0.85, -0.5, 0.0],
});

const LAUNCHER_STRIKE = P({
  hip: [0.01, -0.015, 0.045],
  hips: [-2, 16, 0], spine: [-2, 6, 0], chest: [-2, 6, 0], neck: [6, -10, 0], head: [8, -12, 0],
  handR: [-0.02, 0.99, 0.27], handL: [0.0867, 0.797, 0.1023],
  elbowR: [-0.7, -0.3, 0.3], elbowL: [0.85, -0.5, 0.0],
  footL: [0.11, 0.118, 0.17], footR: [-0.12, 0.118, -0.145],
  footRRot: [0, 28, 0], footLRot: [0, -12, 0],
});

const SWEEP_WIND = P({
  ...CROUCH,
  hip: [0, -0.2, -0.02],
  hips: [20, -26, 0], spine: [12, -6, 0], chest: [10, -8, 0],
  handL: [0.13, 0.3, 0.14],
  footR: [-0.1, 0.16, -0.05], footRRot: [20, 10, 0],
});

const SWEEP_STRIKE = P({
  hip: [0.01, -0.215, -0.01],
  hips: [24, 22, 10], spine: [14, 6, 4], chest: [10, 6, 4], neck: [-14, -16, -4], head: [-18, -18, -4],
  handL: [0.17, 0.2, 0.08], handR: [0.0304, 0.4262, 0.2441],
  elbowL: [0.9, -0.5, -0.3], elbowR: [-0.85, -0.5, 0.0],
  footL: [0.12, 0.118, 0.02], footLRot: [0, -28, 0],
  footR: [-0.03, 0.125, 0.4], footRRot: [0, 12, -38],
  kneeL: [0.4, 0.1, 1], kneeR: [-0.15, 0.6, 1],
});

const AIRKICK_WIND = P({
  ...JUMP_RISE,
  hips: [-4, -16, 0], spine: [-2, -2, 0], chest: [-2, -2, 0],
  handL: [0.14, 0.72, 0.14], handR: [-0.1, 0.72, 0.16],
  footR: [-0.04, 0.37, 0.2], footL: [0.08, 0.29, -0.02],
  footRRot: [20, 6, 0],
});

const AIRKICK_STRIKE = P({
  hip: [0, 0.02, 0.0],
  hips: [-14, -16, 0], spine: [-5, -2, 0], chest: [-5, -2, 0], neck: [6, 8, 0], head: [8, 10, 0],
  handL: [0.21, 0.66, 0.02], handR: [-0.13, 0.72, 0.16],
  elbowL: [0.85, -0.2, -0.6], elbowR: [-0.85, -0.6, 0.15],
  footR: [-0.015, 0.46, 0.46], footRRot: [-24, 0, -12],
  footL: [0.085, 0.27, -0.06], footLRot: [25, -4, 0],
  kneeR: [-0.1, 0.35, 1], kneeL: [0.25, 0.6, 1],
});

const FIREBALL_GATHER = P({
  hip: [-0.015, -0.125, -0.025],
  hips: [10, -40, 0], spine: [6, -10, 0], chest: [6, -12, 0], neck: [-4, 26, 0], head: [-6, 30, 0],
  handL: [-0.1274, 0.4782, 0.0724], handR: [-0.1582, 0.4935, -0.0211],
  elbowL: [0.95, -0.3, -0.1], elbowR: [-0.85, -0.5, 0.0],
  footL: [0.11, 0.118, 0.16], footR: [-0.13, 0.118, -0.16],
});

const FIREBALL_RELEASE = P({
  hip: [0, -0.1, 0.06],
  hips: [10, -8, 0], spine: [6, 0, 0], chest: [6, 0, 0], neck: [-6, 4, 0], head: [-8, 6, 0],
  handL: [0.075, 0.605, 0.4], handR: [-0.075, 0.575, 0.39],
  elbowL: [0.65, -0.5, 0.2], elbowR: [-0.65, -0.5, 0.2],
  footL: [0.11, 0.118, 0.2], footR: [-0.13, 0.118, -0.16],
  footRRot: [0, 24, 0],
});

const UPPER_WIND = P({
  ...CROUCH,
  hip: [0, -0.17, 0.0],
  hips: [16, -28, 0], spine: [10, -8, 0], chest: [10, -10, 0],
  handR: [-0.165, 0.52, 0.16], handL: [0.1, 0.5, 0.15],
  elbowR: [-0.85, -0.5, 0.0],
});

const UPPER_RISE = P({
  hip: [0.01, 0.0, 0.03],
  hips: [-10, 14, 0], spine: [-4, 4, 0], chest: [-4, 4, 0], neck: [6, -8, 0], head: [8, -10, 0],
  handR: [-0.015, 1.04, 0.25], handL: [0.0739, 0.8051, 0.0522],
  elbowR: [-0.5, -0.2, 0.45], elbowL: [0.85, -0.5, 0.0],
  footL: [0.07, 0.2, 0.1], footR: [-0.09, 0.14, -0.11],
  footLRot: [25, -4, 0], footRRot: [36, 8, 0],
  kneeL: [0.2, 0.5, 1], kneeR: [-0.2, 0.2, 1],
});

/* ------------------------------------------------------------------ 受击 / 防御 */

const HIT_LIGHT = P({
  hip: [0, -0.062, -0.04],
  hips: [-9, -20, 0], spine: [-7, -4, 0], chest: [-9, -4, 0], neck: [-8, 8, 0], head: [-12, 8, 0],
  handL: [0.17, 0.62, 0.1], handR: [-0.14, 0.6, 0.06],
  elbowL: [0.9, -0.5, 0.0], elbowR: [-0.9, -0.5, 0.0],
  footL: [0.11, 0.118, 0.115], footR: [-0.13, 0.118, -0.16],
});

const HIT_HEAVY = P({
  hip: [0.0, -0.09, -0.07],
  hips: [-22, -24, -6], spine: [-12, -6, -3], chest: [-12, -6, -3], neck: [-10, 10, 0], head: [-16, 10, 0],
  handL: [0.21, 0.57, 0.06], handR: [-0.19, 0.52, 0.02],
  elbowL: [0.9, -0.3, -0.2], elbowR: [-0.9, -0.3, -0.2],
  footL: [0.11, 0.118, 0.14], footR: [-0.14, 0.16, -0.15], footRRot: [20, 10, 0],
});

const HIT_AIR = P({
  hip: [0, -0.03, 0],
  hips: [-42, -12, 0], spine: [-12, 0, 0], chest: [-12, 0, 0], neck: [-8, 4, 0], head: [-14, 6, 0],
  handL: [0.22, 0.72, 0.04], handR: [-0.22, 0.67, 0.08],
  elbowL: [0.9, -0.2, -0.3], elbowR: [-0.9, -0.2, -0.3],
  footL: [0.1, 0.26, 0.16], footR: [-0.12, 0.21, -0.02],
  footLRot: [20, 0, 0], footRRot: [25, 0, 0],
  kneeL: [0.2, 0.4, 1], kneeR: [-0.25, 0.4, 1],
});

const BLOCK_HIT = P({
  ...GUARD_BLOCK,
  hip: [0, -0.098, -0.035],
  hips: [3, -20, 0], spine: [2, -6, 0], chest: [2, -8, 0],
  handL: [0.05, 0.66, 0.17], handR: [-0.10, 0.65, 0.085],
  elbowL: [0.6, -0.65, 0.35], elbowR: [-0.85, -0.5, 0.0],
});

const BLOCK_HIT_CROUCH = P({
  ...CROUCH_BLOCK,
  hip: [0, -0.19, -0.04],
  hips: [15, -20, 0], spine: [8, -6, 0], chest: [8, -8, 0],
  handL: [-0.005, 0.543, 0.176], handR: [-0.13, 0.535, 0.115],
  elbowL: [0.6, -0.65, 0.2], elbowR: [-0.85, -0.5, 0.0],
});

/* ------------------------------------------------------------------ 倒地 / 起身 / 胜负 */

const KNOCKDOWN = P({
  hip: [0, -0.4, -0.07],
  hips: [-82, -8, 0], spine: [-6, 0, 0], chest: [-4, 0, 0], neck: [6, 0, 0], head: [12, 0, 0],
  shoulderL: [0, 0, 0], shoulderR: [0, 0, 0],
  handL: [0.28, 0.075, -0.58], handR: [-0.28, 0.075, -0.5],
  elbowL: [1, -0.2, -0.4], elbowR: [-1, -0.2, -0.4],
  footL: [0.09, 0.12, 0.25], footR: [-0.1, 0.15, 0.19],
  footLRot: [35, -6, 0], footRRot: [20, 10, 0],
  kneeL: [0.35, 0.6, 1], kneeR: [-0.35, 0.6, 1],
});

const KO_POSE = P({
  ...KNOCKDOWN,
  hip: [0.02, -0.41, -0.06],
  hips: [-84, -14, 8], neck: [10, 0, 8], head: [16, 0, 10],
  handL: [0.32, 0.07, -0.55], handR: [-0.3, 0.07, -0.45],
  footL: [0.16, 0.12, 0.22], footR: [-0.14, 0.165, 0.14],
});

const GETUP = P({
  hip: [0, -0.23, -0.025],
  hips: [30, -16, 0], spine: [12, -4, 0], chest: [10, -4, 0], neck: [-10, 8, 0], head: [-14, 10, 0],
  handL: [0.14, 0.35, 0.24], handR: [-0.116, 0.444, 0.22],
  elbowL: [0.85, -0.5, 0.2], elbowR: [-0.85, -0.5, 0.0],
  footL: [0.11, 0.118, 0.1], footR: [-0.125, 0.118, -0.1],
  kneeL: [0.3, 0.4, 1], kneeR: [-0.45, 0.4, 1],
});

const WIN_POSE = P({
  hip: [0, -0.03, 0],
  hips: [-4, -12, 0], spine: [-4, 0, 0], chest: [-4, -4, 0], neck: [-6, 6, 0], head: [-8, 8, 0],
  handR: [-0.03, 1.0, 0.16], handL: [0.14, 0.5, 0.1],
  elbowR: [-0.9, -0.2, 0.2], elbowL: [1, -0.2, -0.2],
  footL: [0.14, 0.118, 0.08], footR: [-0.16, 0.118, -0.08],
  footLRot: [0, -14, 0], footRRot: [0, 18, 0],
});

const LOSE_POSE = P({
  hip: [0, -0.15, 0],
  hips: [25, -10, 0], spine: [14, 0, 0], chest: [12, 0, 0], neck: [15, 0, 0], head: [20, 0, 0],
  handL: [0.16, 0.38, 0.12], handR: [-0.14, 0.36, 0.1],
  elbowL: [0.9, -0.4, 0.1], elbowR: [-0.9, -0.4, 0.1],
  footL: [0.12, 0.118, 0.08], footR: [-0.13, 0.118, -0.08],
});

/* ------------------------------------------------------------------ 超必杀 */

const SUPER_FREEZE = P({
  hip: [0, -0.105, -0.01],
  hips: [4, -36, 0], spine: [2, -10, 0], chest: [2, -12, 0], neck: [-2, 24, 0], head: [-4, 28, 0],
  handL: [0.1, 0.67, 0.26], handR: [-0.19, 0.56, -0.06],
  elbowL: [0.8, -0.6, 0.25], elbowR: [-1.0, -0.35, -0.45],
  footL: [0.11, 0.118, 0.16], footR: [-0.14, 0.118, -0.15],
  footLRot: [0, -10, 0], footRRot: [0, 18, 0],
});

const SUPER_RUSH = P({
  hip: [0, -0.14, 0.06],
  hips: [26, -8, 0], spine: [10, 0, 0], chest: [8, 0, 0], neck: [-16, 4, 0], head: [-20, 6, 0],
  handL: [0.06, 0.56, 0.32], handR: [-0.12, 0.555, 0.30],
  elbowL: [0.85, -0.4, 0.0], elbowR: [-0.9, -0.4, 0.0],
  footL: [0.1, 0.16, 0.27], footR: [-0.12, 0.13, -0.2],
  footRRot: [28, 8, 0],
});

/* ------------------------------------------------------------------ 插值与攻击时间线 */

/** 普通攻击：蓄力 → 瞬间出手 → 命中保持 → 收招 */
function strikeTimeline(moveFrame: number, startup: number, active: number, recovery: number, wind: FPose, strike: FPose, rest: FPose, windShare = 0.5): FPose {
  if (moveFrame <= startup) {
    const u = moveFrame / Math.max(1, startup);
    if (u < windShare) return lerpPose(rest, wind, smooth(u / windShare));
    return lerpPose(wind, strike, easeIn((u - windShare) / (1 - windShare)));
  }
  if (moveFrame < startup + active) return strike;
  const u = (moveFrame - startup - active) / Math.max(1, recovery);
  return lerpPose(strike, rest, smooth(u));
}

function attackPose(f: FighterState): FPose {
  const m = f.move;
  if (!m) return BASE;
  const mf = f.moveFrame;
  const id: MoveId = m.id;
  switch (id) {
    case "jab":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, JAB_WIND, JAB_STRIKE, BASE, 0.45);
    case "lowJab":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, LOWJAB_WIND, LOWJAB_STRIKE, CROUCH, 0.45);
    case "heavy":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, HEAVY_WIND, HEAVY_STRIKE, BASE, 0.55);
    case "kick":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, KICK_WIND, KICK_STRIKE, BASE, 0.55);
    case "launcher":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, LAUNCHER_WIND, LAUNCHER_STRIKE, CROUCH, 0.5);
    case "sweep":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, SWEEP_WIND, SWEEP_STRIKE, CROUCH, 0.5);
    case "airKick":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, AIRKICK_WIND, AIRKICK_STRIKE, JUMP_FALL, 0.35);
    case "uppercut":
      return strikeTimeline(mf, m.startup, m.active, m.recovery, UPPER_WIND, UPPER_RISE, UPPER_RISE, 0.5);
    case "fireball": {
      if (mf < m.startup) {
        const u = mf / Math.max(1, m.startup);
        if (u < 0.62) return lerpPose(BASE, FIREBALL_GATHER, smooth(u / 0.62));
        return lerpPose(FIREBALL_GATHER, FIREBALL_RELEASE, smooth((u - 0.62) / 0.38));
      }
      const u = (mf - m.startup) / Math.max(1, m.recovery);
      if (u < 0.3) return FIREBALL_RELEASE;
      return lerpPose(FIREBALL_RELEASE, BASE, smooth((u - 0.3) / 0.7));
    }
    default:
      return BASE;
  }
}

function superPose(f: FighterState, t: number): FPose {
  switch (f.superStep) {
    case "freeze": {
      const u = clamp01(f.superFrame / 18);
      const charged = addPose(SUPER_FREEZE, { hips: [0, 0, 0], hip: [0, 0.005 + Math.sin(t * 26) * 0.004, 0] });
      return lerpPose(BASE, charged, smooth(u));
    }
    case "rush":
      return lerpPose(SUPER_FREEZE, SUPER_RUSH, smooth(f.superFrame / 5));
    case "flurry": {
      const idx = Math.max(0, f.superHitIndex - 1 - (f.superFrame % 6 === 0 ? 1 : 0));
      const phase = f.superFrame % 6;
      const wind = idx % 3 === 0 ? JAB_WIND : idx % 3 === 1 ? HEAVY_WIND : KICK_WIND;
      const strike = idx % 3 === 0 ? JAB_STRIKE : idx % 3 === 1 ? HEAVY_STRIKE : KICK_STRIKE;
      const u = phase <= 1 ? phase / 2 : phase <= 3 ? 1 : 1 - (phase - 3) / 3;
      const base = idx % 3 === 1 ? lerpPose(SUPER_FREEZE, JAB_STRIKE, 0.4) : JAB_WIND;
      return phase <= 2 ? lerpPose(wind, strike, easeIn(phase / 2)) : lerpPose(strike, base, smooth(u) * 0.7);
    }
    case "finish": {
      const u = clamp01(f.superFrame / 26);
      if (u < 0.45) return HEAVY_STRIKE;
      return lerpPose(HEAVY_STRIKE, BASE, smooth((u - 0.45) / 0.55));
    }
    case "recover": {
      const u = clamp01(f.superFrame / 24);
      return lerpPose(SUPER_RUSH, BASE, smooth(u));
    }
    default:
      return BASE;
  }
}

/* ------------------------------------------------------------------ 主入口 */

export interface PoseInputs {
  f: FighterState;
  opp: FighterState;
  t: number;
  walkPhase: number;
  /** 0..1，用于受击闪烁等 */
  hitK: number;
}

export function computePose({ f, opp, t, walkPhase }: PoseInputs): FPose {
  let pose: FPose;

  switch (f.state) {
    case "idle": {
      const far = Math.abs(opp.x - f.x) > 3.2;
      pose = far ? lerpPose(BASE, P({ hip: [0, -0.035, -0.01], hips: [3, -18, 0] }), 0.7) : BASE;
      break;
    }
    case "walk": {
      const s = Math.sin(walkPhase);
      const c = Math.cos(walkPhase);
      const stride = 0.085;
      const liftL = Math.max(0, Math.sin(walkPhase + Math.PI / 2));
      const liftR = Math.max(0, Math.sin(walkPhase + Math.PI * 1.5));
      pose = addPose(BASE, {
        hip: [0, -0.012 * Math.abs(s), 0.0],
        hips: [2 * Math.abs(c), -4 * s, 0],
        handL: [0, 0.006 * Math.sin(walkPhase * 2), 0.012 * c],
        handR: [0, -0.006 * Math.sin(walkPhase * 2), -0.012 * c],
        footL: [0, liftL * 0.045, s * stride],
        footR: [0, liftR * 0.045, -s * stride],
      });
      break;
    }
    case "crouch":
      pose = CROUCH;
      break;
    case "guard":
      pose = f.crouchGuard ? CROUCH_BLOCK : GUARD_BLOCK;
      break;
    case "dash":
      pose = DASH_POSE;
      break;
    case "jump": {
      const rising = f.vy > 0.5;
      pose = rising ? JUMP_RISE : JUMP_FALL;
      const airK = f.airAttackUsed ? 1 : 0;
      if (airK) pose = lerpPose(pose, AIRKICK_WIND, 0.5);
      break;
    }
    case "attack":
      pose = attackPose(f);
      break;
    case "super":
      pose = superPose(f, t);
      break;
    case "hitstun": {
      if (f.airborne || f.y > 0.05) {
        pose = HIT_AIR;
        // 被超必杀连击时左右晃动
        if (f.hitstun <= 16 && f.stateFrame <= 8) {
          pose = addPose(pose, { chest: [0, 6 * Math.sin(f.stateFrame * 2.2), 0], head: [6, 8 * Math.sin(f.stateFrame * 2.2), 0] });
        }
      } else if (f.hitstun >= 19) {
        pose = HIT_HEAVY;
      } else {
        pose = HIT_LIGHT;
      }
      break;
    }
    case "blockstun":
      pose = f.crouchGuard ? BLOCK_HIT_CROUCH : BLOCK_HIT;
      break;
    case "knockdown":
      pose = KNOCKDOWN;
      break;
    case "ko":
      pose = KO_POSE;
      break;
    case "getup": {
      const u = clamp01(f.stateFrame / 10);
      pose = lerpPose(GETUP, BASE, smooth(u));
      break;
    }
    case "win": {
      const bounce = Math.sin(t * 4.2) * 0.012;
      pose = addPose(WIN_POSE, { hip: [0, bounce * 0.5, 0], handR: [0, bounce, 0], chest: [-1.2 * Math.sin(t * 4.2), 0, 0] });
      break;
    }
    case "lose":
      pose = LOSE_POSE;
      break;
    default:
      pose = BASE;
  }

  // 马尾次级运动（雷）
  const sway = Math.sin(t * 2.6) * 5 - f.vx * 2.2;
  const tail: Vec3 = [4 + Math.sin(t * 2.1) * 5 + Math.min(0, f.vy) * 1.5 + Math.abs(f.vx) * 1.2, 0, sway * 0.5];
  const tailTip: Vec3 = [6 + Math.sin(t * 2.1 - 0.7) * 8, 0, Math.sin(t * 3.1) * 6 - f.vx * 1.6];
  pose = { ...pose, tail, tailTip };
  return pose;
}

/** 站立/蹲下时角色当前呼吸起伏（H 单位） */
export function computeHipExtra(f: FighterState, t: number): Vec3 {
  if (f.state === "idle") {
    return [Math.sin(t * 1.3) * 0.004, Math.sin(t * 3.1) * 0.008, 0];
  }
  if (f.state === "guard") return [0, Math.sin(t * 3.6) * 0.005, 0];
  if (f.state === "crouch") return [0, Math.sin(t * 2.8) * 0.004, 0];
  if (f.state === "win") return [0, Math.abs(Math.sin(t * 4.2)) * 0.012, 0];
  return [0, 0, 0];
}

export { BASE as BASE_GUARD, GUARD_BLOCK, CROUCH, CROUCH_BLOCK, WIN_POSE, SUPER_FREEZE };
