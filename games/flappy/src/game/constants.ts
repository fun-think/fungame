/**
 * 所有可调的游戏手感参数集中在这里（单位：米 / 秒）。
 * 世界设定：小鸟固定在 x = 0，水管沿 -X 方向滚动（视觉等效于小鸟前进）。
 */
export const CFG = {
  /** 小鸟碰撞球心的 x 坐标（小鸟不参与水平位移） */
  birdX: 0,
  /** 小鸟碰撞半径（视觉体积略大于此，判定偏宽容，手感更好） */
  birdR: 0.52,
  /** 判定容差：实际判定半径 = birdR * forgiveness */
  forgiveness: 0.8,

  /** 地面顶面高度 */
  groundY: 0,
  /** 天花板高度（撞到不死亡，仅速度归零钳制） */
  ceilingY: 13.5,
  /** 天花板留白：间隙中心最高不超过 ceilingY - ceilingPad */
  ceilingPad: 0.6,
  /** 地面留白：间隙中心最低不低于 floorClear */
  floorClear: 1.5,
  /** 待机（ready）阶段小鸟悬浮高度 */
  readyY: 3.2,

  /** 重力加速度 */
  gravity: -36,
  /** 单次拍翅给定的竖直速度 */
  flapV: 10.6,
  /** 下落速度下限（终端速度） */
  maxFall: -22,

  /** 初始滚动速度 */
  speed0: 7.4,
  /** 每 1 分增加的速度 */
  speedPerScore: 0.09,
  /**
   * 速度上限。与 spacing 一起决定「相邻两根水管的通过间隔」，
   * 上限取 spacing/speedMax ≈ 1.05s：再小就会出现「来不及修正高度」的死亡。
   */
  speedMax: 10.5,
  /** 初始间隙高度（≈ 小鸟直径的 4.6 倍，接近原版的宽松度） */
  gap0: 4.8,
  /** 每 1 分缩小的间隙 */
  gapPerScore: 0.02,
  /** 间隙下限（≈ 小鸟直径的 3.8 倍，再窄对手感不友好） */
  gapMin: 4.0,

  /** 相邻水管的水平间距 */
  spacing: 11,
  /**
   * 相邻两根水管间隙中心的最小高度差上限。
   * 不设上限的话，高速下会出现「物理上飞不到」的组合：
   * 修正窗口约为 spacing/speedMax，扣掉进出间隙的余量后 3.6m 已接近极限。
   */
  maxGapJump: 3.6,
  /** 回收的水管在 x >= spawnX 处重生 */
  spawnX: 30,
  /** x < despawnX 的水管被回收 */
  despawnX: -16,
  /** 首次生成水管的起始 x */
  firstPipeX: 18,

  /** 水管柱体半径 */
  pipeR: 1.18,
  /** 水管口沿（喇叭口）半径 */
  lipR: 1.5,
  /** 水管池大小（常驻对象数，回收复用，不产生 GC 抖动） */
  pipeCount: 7,
} as const;

export type Cfg = typeof CFG;
