export type Vec3 = [number, number, number];

export interface PlatformDef {
  pos: Vec3;
  size: Vec3;
  /** 平台外观：草地 / 泥土 / 砖石 / 木箱 */
  kind?: "grass" | "dirt" | "brick" | "crate";
}

export interface PatrolDef {
  pos: Vec3;
  axis: "x" | "z";
  range: number;
  speed: number;
}

export interface GemDef {
  pos: Vec3;
  color: "blue" | "green" | "pink";
}

export interface CheckpointDef {
  pos: Vec3;
  index: number;
}

/** 关卡平台：pos 为立方体中心，size 为世界尺寸 */
export const PLATFORMS: PlatformDef[] = [
  { pos: [0, -1, 0], size: [9, 2, 9] }, // 出生岛
  { pos: [8, -1, 0], size: [2.6, 2, 2.6], kind: "dirt" }, // 踏脚石
  { pos: [13, -1, 0], size: [2.6, 2, 2.6], kind: "dirt" },
  { pos: [19.5, -1, 0], size: [8, 2, 8] }, // 螃蟹中岛
  { pos: [17, 3, -6], size: [7, 2, 5], kind: "crate" }, // 弹跳高台
  { pos: [27, 3.5, -9], size: [12, 1, 2.6] }, // 锯片长桥
  { pos: [37, 3, -9], size: [7, 2, 7] }, // 宝石岛 D
  { pos: [58, 2, -6], size: [8, 2, 8] }, // 炮台岛 E
  { pos: [66, 3.75, -6], size: [3, 1.5, 3], kind: "brick" }, // 终点阶梯
  { pos: [70, 5.25, -6], size: [3, 1.5, 3], kind: "brick" },
  { pos: [74, 6.75, -6], size: [3, 1.5, 3], kind: "brick" },
  { pos: [78, 8.25, -6], size: [3, 1.5, 3], kind: "brick" },
  { pos: [84, 8.5, -6], size: [6, 3, 6] }, // 终点平台
];

export const CHECKPOINTS: CheckpointDef[] = [
  { pos: [0, 1.2, 0], index: 0 },
  { pos: [19.5, 1.2, 1], index: 1 },
  { pos: [37, 5.2, -9], index: 2 },
  { pos: [58, 4.2, -6], index: 3 },
];

export const COINS: Vec3[] = [
  [4.1, 1.2, 0],
  [6.2, 2.1, 0],
  [8, 1.2, 0],
  [10.6, 2.1, 0],
  [13, 1.2, 0],
  [15.2, 1.2, 0],
  [17.4, 1.2, -2.2],
  [19.5, 1.2, -3.2],
  [21.8, 1.2, -2.2],
  [21.5, 1.2, 1.4],
  [15, 5.2, -6],
  [18.6, 5.2, -6.8],
  [23, 5.2, -9],
  [26, 5.2, -9],
  [29, 5.2, -9],
  [32, 5.2, -9],
  [35.2, 5.2, -7.2],
  [37, 5.2, -11.2],
  [39.2, 5.2, -7.2],
  [41.8, 5.0, -6],
  [45.5, 5.0, -6],
  [49, 5.0, -6],
  [52.2, 5.0, -6],
  [55, 4.2, -4],
  [57, 4.2, -9],
  [59.5, 4.2, -3],
  [60.8, 4.2, -8.6],
  [64.6, 5.7, -6],
  [68.5, 7.2, -6],
  [72.5, 8.7, -6],
  [76.5, 10.2, -6],
  [80.6, 11.2, -6],
];

export const GEMS: GemDef[] = [
  { pos: [17, 4.9, -6], color: "green" },
  { pos: [38.6, 4.9, -11.4], color: "blue" },
  { pos: [59, 3.9, -8.4], color: "pink" },
];

export const HEARTS: Vec3[] = [
  [22.6, 1.2, 2.6],
  [39.6, 5.2, -6.4],
  [55.2, 4.2, -2.6],
];

export const CRABS: PatrolDef[] = [
  { pos: [20.4, 0, 2.6], axis: "x", range: 2.6, speed: 1.3 },
  { pos: [36.4, 4, -6.6], axis: "x", range: 2.4, speed: 1.6 },
];

export const BEES: { pos: Vec3; radius: number; speed: number }[] = [
  { pos: [57, 5.2, -6], radius: 4.2, speed: 0.8 },
];

export const SKULLS: PatrolDef[] = [{ pos: [74, 7.5, -6], axis: "x", range: 1.1, speed: 1.1 }];

export const SAWS: PatrolDef[] = [{ pos: [27, 4.9, -9], axis: "x", range: 4, speed: 1.2 }];

export const SPIKES: Vec3[] = [[22.5, 0, 3.2]];

export const SPIKE_TRAPS: Vec3[] = [[34.6, 4, -11.4]];

export const CANNONS: { pos: Vec3; dir: Vec3 }[] = [
  { pos: [61.4, 3.9, -4.6], dir: [-1, 0.12, 0] },
];

export const BOUNCERS: { pos: Vec3; power: number }[] = [{ pos: [19.5, 0, -1.2], power: 19 }];

export const MOVERS: { from: Vec3; to: Vec3; size: Vec3; period: number }[] = [
  { from: [43.5, 3.5, -6], to: [52, 3.5, -6], size: [3.6, 0.8, 3.6], period: 7 },
];

export const FLAG_POS: Vec3 = [84, 10, -6];

/** 终点大门：立在第一级台阶上，收集钥匙前无法通过 */
export const GATE: Vec3 = [66, 5.8, -6];

/** 拉杆机关：拉下后平台上的隐藏金币浮现 */
export const LEVER: Vec3 = [61.6, 3, -8.8];

/** 金币计数器（终点旗门上方） */
export const NUMBERS_POS: Vec3 = [84, 13.8, -6];

export const KEY_POS: Vec3 = [35.6, 6.2, -10.4];
export const STAR_POS: Vec3 = [27, 6.9, -9];
export const THUNDER_POS: Vec3 = [48.6, 6.4, -6];
export const HEART_HALF_POS: Vec3 = [70, 8.4, -6];

/** 拉杆触发后浮现的隐藏金币 */
export const HIDDEN_COINS: Vec3[] = [
  [55.6, 4.6, -9.4],
  [57.2, 4.6, -10.2],
  [58.8, 4.6, -9.4],
  [60.4, 4.6, -10.2],
  [62, 4.6, -9.4],
];

/** 漂浮炸弹：碰到扣血 */
export const BOMBS: Vec3[] = [
  [24, 6.8, -7.8],
  [44.5, 6.4, -4.2],
];

/** 滚动刺球 */
export const SPIKY_BALLS: PatrolDef[] = [{ pos: [58, 3.9, -6], axis: "z", range: 3.2, speed: 1.0 }];
