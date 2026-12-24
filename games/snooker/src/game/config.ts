// 全局唯一真值源：台面尺寸、球体参数、袋口位置、物理基线、配色。
// 坐标系约定：X 为长边方向，Z 为短边方向，台呢表面 y = 0，球心静止在 y = BALL_R。

export interface Vec2 {
  x: number;
  z: number;
}

/** 标准 9 尺台内沿一半（2.54 x 1.27 m 可打区域） */
export const TABLE = {
  halfLength: 1.27,
  halfWidth: 0.635,
  /** 库边橡胶面高度（球心高度的 1.05 倍以上保证有效撞击点） */
  cushionHeight: 0.032,
  /** 库边橡胶厚度（从台呢内沿向外），视觉与碰撞体共用 */
  cushionWidth: 0.03,
  /** 视觉木边框宽度 */
  railWidth: 0.075,
  /** 木框顶面高度（相对台呢面） */
  railHeight: 0.038,
  /** 木框底面高度，藏住台面侧边 */
  railBottom: -0.012,
  /** 围板深度 */
  skirtDepth: 0.12,
  /** 桌腿高度 */
  legHeight: 0.72,
} as const;

export const BALL_R = 0.0343;

/** 球密度（真实美式球约 170 g / 球），决定出杆冲量到速度的换算 */
export const BALL_DENSITY = 1700;
/** 球质量估算值，仅用于 HUD 显示与冲量换算，物理以 rapier 实际计算为准 */
export const BALL_MASS =
  BALL_DENSITY * ((4 / 3) * Math.PI * Math.pow(BALL_R, 3));

/** 袋口半径：台呢开孔、木框内缘与落袋判定共用同一个圆，避免口径漂移 */
export const POCKET_R = 0.058;
/** 袋心相对台呢内沿向外偏移的距离（8 球台角袋口径约 100 mm） */
export const POCKET_OFFSET = 0.02;
/** 库边与袋口圆的切点：库边内沿上距袋心 JAW 处就是圆与直线的交点 */
export const POCKET_JAW = Math.sqrt(POCKET_R ** 2 - POCKET_OFFSET ** 2);
/**
 * 袋角逐个向袋口收的退让量：库边内沿在袋口处向前伸出，外沿向后退，
 * 形成一个 50° 左右的斜切袋角，贴库滚过来的球会被这个斜面导向袋里，
 * 而不是撞在方形断面上被弹回来。
 */
export const CUSHION_JAW_TAPER = 0.024;
/**
 * 袋口处库边再向后退让的距离：库边断口不能收在袋口圆上，否则两个袋角之间的
 * 开口只有约 49 mm，比球直径 68.6 mm 还窄，球根本进不去。退让后角袋开口约 105 mm，
 * 中袋约 189 mm；库边仍然保留实体碰撞，只是袋口一段空出来。
 */
export const CUSHION_MOUTH_RELIEF = 0.04;

/**
 * 长库边平面轮廓（台面俯视，x/z 世界坐标）。
 * zSign 选长边，xSign 选该边的哪一半（中袋到角袋 / 角袋到中袋）。
 */
export function longCushionPlan(zSign: 1 | -1, xSign: 1 | -1): Vec2[] {
  const hz = TABLE.halfWidth;
  const cx = TABLE.halfLength + POCKET_OFFSET;
  const inner = hz;
  const outer = hz + TABLE.cushionWidth;
  const start = POCKET_JAW + CUSHION_MOUTH_RELIEF;
  const end = cx - POCKET_JAW - CUSHION_MOUTH_RELIEF;
  const pts: Vec2[] = [
    { x: start * xSign, z: inner * zSign },
    { x: end * xSign, z: inner * zSign },
    { x: (end - CUSHION_JAW_TAPER) * xSign, z: outer * zSign },
    { x: (start + CUSHION_JAW_TAPER) * xSign, z: outer * zSign },
  ];
  return pts;
}

/** 短库边平面轮廓：两端都是角袋，袋口同样退让出球能通过的开口 */
export function shortCushionPlan(xSign: 1 | -1): Vec2[] {
  const hx = TABLE.halfLength;
  const cz = TABLE.halfWidth + POCKET_OFFSET;
  const inner = cz - POCKET_JAW - CUSHION_MOUTH_RELIEF;
  const outer = inner - CUSHION_JAW_TAPER;
  // 短库的“外”是长边方向，必须用 halfLength，不能拿 halfWidth
  const outerX = hx + TABLE.cushionWidth;
  return [
    { x: hx * xSign, z: inner },
    { x: hx * xSign, z: -inner },
    { x: outerX * xSign, z: -outer },
    { x: outerX * xSign, z: outer },
  ];
}

export const POCKETS: Vec2[] = [
  { x: TABLE.halfLength + POCKET_OFFSET, z: TABLE.halfWidth + POCKET_OFFSET },
  { x: TABLE.halfLength + POCKET_OFFSET, z: -TABLE.halfWidth - POCKET_OFFSET },
  { x: -TABLE.halfLength - POCKET_OFFSET, z: TABLE.halfWidth + POCKET_OFFSET },
  { x: -TABLE.halfLength - POCKET_OFFSET, z: -TABLE.halfWidth - POCKET_OFFSET },
  { x: 0, z: TABLE.halfWidth + POCKET_OFFSET },
  { x: 0, z: -TABLE.halfWidth - POCKET_OFFSET },
];

/**
 * 袋口下方的方井：球落袋后留在这里，不再是禁用刚体后凭空消失。
 * 井口比袋口大，落袋的球互相之间、与井壁井底都是真实碰撞。
 */
export const POCKET_CUP = {
  /** 方井半边长：0.14 m 见方，井底能并排放下 4 颗球 */
  half: 0.07,  /** 井底高度：太深会把落袋球藏进阴影里，球顶要留在洞口附近才看得见 */
  floorY: -0.075,
  /** 井壁厚度 */
  wall: 0.018,
} as const;

/** 头点（开球点）与脚点（摆球顶点），分别位于长边四分之一处 */
export const HEAD_X = -TABLE.halfLength / 2;
export const FOOT_X = TABLE.halfLength / 2;
export const CUE_START: Vec2 = { x: HEAD_X, z: 0 };
export const RACK_APEX: Vec2 = { x: FOOT_X, z: 0 };

export const PHYS = {
  /** 开球母球约 7 m/s，1/60 步长位移 0.117 m 远大于球半径，必须小步长 + CCD */
  timeStep: 1 / 240,
  /** 台呢滚动阻力主要落在 linearDamping 上：滑行总距离约等于 v / k */
  ballLinearDamping: 0.8,
  // angularDamping 必须显著小于 linearDamping，否则旋转被吃掉，没有跟进与回球
  ballAngularDamping: 0.25,
  ballRestitution: 0.94,
  ballFriction: 0.06,
  // 台呢摩擦要够大，滑动才能转成滚动（rapier 没有滚动阻力模型，靠这里耦合线/角速度）
  clothFriction: 0.35,
  clothRestitution: 0.12,
  cushionRestitution: 0.68,
  cushionFriction: 0.2,
  /** 停球判定阈值，按物理步连续计数，而非渲染帧 */
  stopLinear: 0.02,
  // 0.5 rad/s 的自转肉眼几乎看不出，放宽后避免母球原地打转导致一杆迟迟不结算
  stopAngular: 0.5,
  stopSteps: 12,
  /** 出杆速度区间（m/s） */
  maxSpeed: 7.2,
  minSpeed: 0.4,
} as const;

/** 花色分组 */
export type Group = "solids" | "stripes";

export const isStripe = (id: number): boolean => id >= 9 && id <= 15;
export const isSolid = (id: number): boolean => id >= 1 && id <= 7;
export const isEight = (id: number): boolean => id === 8;

/** 15 颗目标球颜色，索引即号码（1 号到 15 号） */
export const BALL_COLORS: string[] = [
  "#f4d000", // 1 黄
  "#0b47c9", // 2 蓝
  "#cf2027", // 3 红
  "#5f2c82", // 4 紫
  "#f28500", // 5 橙
  "#115e3c", // 6 绿
  "#6b1f2c", // 7 酒红
  "#141414", // 8 黑
  "#f4d000", // 9-15 同上，带白色色带
  "#0b47c9",
  "#cf2027",
  "#5f2c82",
  "#f28500",
  "#115e3c",
  "#6b1f2c",
];

export const CUE_COLOR = "#f6f2e8";
export const CLOTH_COLOR = "#1a7d4d";
