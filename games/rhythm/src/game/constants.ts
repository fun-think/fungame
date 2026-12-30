/** 节奏星球 · 核心常量（时间单位：秒）。 */

export const LANES = 4;
export const LANE_KEYS = ["D", "F", "J", "K"] as const;
export const LANE_NAMES = ["鼓手", "贝斯", "键盘", "吉他"] as const;
export const LANE_NAMES_EN = ["DRUM", "BASS", "KEYTAR", "GUITAR"] as const;
/** 青 / 青绿 / 琥珀 / 洋红 —— 与场景灯光和 UI 一致 */
export const LANE_COLORS = ["#35e0ff", "#3dffb0", "#ffc93d", "#ff5fd2"] as const;
export const LANE_COLORS_DIM = ["#0e5f78", "#0f7a56", "#8a6a12", "#7d2a6c"] as const;

/** 判定窗口（秒） */
export const WINDOWS = { perfect: 0.045, great: 0.09, good: 0.135, miss: 0.18 } as const;

/** 每个判定点的满分值 */
export const POINT_VALUE = {
  tap: 1000,
  holdHead: 400,
  holdTail: 600,
  slideHead: 400,
  slideAnchor: 300,
  star: 1500,
} as const;

export const JUDGE_RATIO = { perfect: 1, great: 0.7, good: 0.4, miss: 0 } as const;

/** 能量 / FEVER */
export const ENERGY = {
  start: 50,
  max: 100,
  perfect: 2.5,
  great: 1.5,
  good: 0.2,
  miss: -7,
  starBonus: 12,
  afterFever: 50,
} as const;
export const FEVER_TIME = 8;
export const FEVER_MULT = 2;

/** 长按：在结束前 0.10 s 内松手仍按松手时刻判定；一直按住到结束 + 0.12 s 自动 PERFECT */
export const HOLD_GRACE = 0.1;
export const HOLD_AUTO = 0.12;

/** 排行阈值（按准确率） */
export const RANK_THRESHOLDS: [string, number][] = [
  ["S+", 0.98],
  ["S", 0.95],
  ["A", 0.9],
  ["B", 0.8],
  ["C", 0.7],
];

/** 场景 / 轨道布局（米） */
export const RECEPTOR_Z = 3.35;
export const HIGHWAY_Z0 = -5.9;
export const HIGHWAY_LEN = RECEPTOR_Z - HIGHWAY_Z0;
export const LANE_W = 1.08;
export const HIGHWAY_Y = 0.42;
export const SPEED = { easy: 6.2, hard: 8.0 } as const;
export const APPROACH = { easy: HIGHWAY_LEN / 6.2, hard: HIGHWAY_LEN / 8.0 } as const;

export const STORAGE_KEYS = {
  best: "fungame.rhythm.best.v1",
  muted: "fungame.rhythm.muted.v1",
  offset: "fungame.rhythm.offset.v1",
  lastPick: "fungame.rhythm.pick.v1",
} as const;

export const FX_SCORE = {
  comboMilestones: [10, 25, 50, 100, 150, 200, 300],
} as const;
