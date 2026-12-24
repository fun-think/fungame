/**
 * 拾取判定的纯函数层：射线命中排序去重、深度游标、X-ray 分层，以及事件层（`Picker.tsx`）
 * 与规则/拖拽判定之间剩下的几条缝（拖拽候选、点选落点、NDC → 候选表）。
 * 这里不 import three / R3F —— 命中与投影信息由调用方算好传进来（`board.ts` / `dragAxis.ts` 都是纯模块）。
 */
import { type Board, EMPTY, hasShell, neighbors6 } from "../game/board";
import { type Cand, type Pt, ndcToCssPx } from "./dragAxis";

/** 一次射线命中：格索引 + 沿射线的距离（单位只用于比大小，不参与换算）。 */
export interface Hit {
  cell: number;
  dist: number;
}

/** X-ray 淡出量：射线上比目标更近的格（spec §8）。 */
export const GHOST_FADE = 0.85;

/** X-ray 淡出量：悬停时其余非目标格（spec §8）。 */
export const REST_FADE = 0.25;

/** 深度游标复位的位移阈值（CSS 像素，spec §7.1 第 4 条：位移超过 8px 归零）。 */
export const DEPTH_RESET_PX = 8;

/**
 * dist 升序、按格去重（同格多命中只保留最近的一条）。
 * dist 相等时按 cell 升序，所以结果与入参顺序无关（确定性，不靠排序稳定性碰运气）。
 */
export function orderHits(hits: readonly Hit[]): number[] {
  // 非有限的 dist 一律当成「最远」，否则 NaN 参与减法会让比较器不成全序（结果随入参顺序变）
  const key = (h: Hit) => (Number.isFinite(h.dist) ? h.dist : Number.POSITIVE_INFINITY);
  const sorted = [...hits].sort((a, b) => key(a) - key(b) || a.cell - b.cell);
  const cells: number[] = [];
  const seen = new Set<number>();
  for (const h of sorted) {
    if (seen.has(h.cell)) continue; // 已按 dist 升序，首次出现即该格的最近命中
    seen.add(h.cell);
    cells.push(h.cell);
  }
  return cells;
}

/** 深度游标越界回绕（spec §7.1：到末尾回到第一个）；非有限值退化为 0。 */
function wrapDepth(depth: number, len: number): number {
  const d = Math.floor(depth);
  if (!Number.isFinite(d)) return 0;
  return ((d % len) + len) % len;
}

/** depth 取第 n 近的格，越界回绕；空命中返回 null。 */
export function pickTarget(hits: readonly Hit[], depth: number): number | null {
  const cells = orderHits(hits);
  if (cells.length === 0) return null;
  return cells[wrapDepth(depth, cells.length)];
}

/**
 * X-ray 分层：目标格 + 射线上比它更近的全部格（鬼影）。
 * depth 回绕到最近格时，前方自然没有鬼影。
 */
export function fadeLevels(
  hits: readonly Hit[],
  depth: number,
): { target: number | null; ghosts: number[] } {
  const cells = orderHits(hits);
  if (cells.length === 0) return { target: null, ghosts: [] };
  const i = wrapDepth(depth, cells.length);
  return { target: cells[i], ghosts: cells.slice(0, i) };
}

/* --------------------------------------------------------------------------
 * 下面是事件层（Picker）剩下的三条缝。都留在纯函数侧，因为它们是「会不会换错格」那一类判定，
 * WebGL 那半边在 node 里没人看得见 —— 挪进 Picker 就再也没有测试能钉住它们。
 * ------------------------------------------------------------------------ */

/**
 * 拖拽候选：本格**最多 6 个无壳、非空**的邻格（spec §7.2「候选 = 该格最多 6 个无壳、非空的邻格」）。
 * 壳格既不能换也不该出现在屏幕上（它盖着内部宝石），空格同理。
 * 至于「换了成不成线」不归这里 —— `store.attemptSwap` 用规则引擎判，拒了就播回弹（裁定：不再造一道锁）。
 */
export function swapCandidates(b: Board, cell: number): number[] {
  return neighbors6(b, cell).filter((n) => b.types[n] !== EMPTY && !hasShell(b, n));
}

/**
 * 点选（拖拽位移不足 `MIN_DRAG_PX`）的四种落点 = spec §7.2 末尾那四条**按顺序**的判定。
 * 第 2 条（带线爆块就引爆）出自 spec §5.8（「点击线爆块格：清掉穿过该格、沿它自己记录的轴向的整条直线…消耗一步」），
 * Task 21 把它一并同步进了 §7.2 那张有序表，所以这里的顺序与 spec 是同一份，不再是「spec 三条 + 本模块加一条」。
 */
export type TapAction = "depth" | "detonate" | "swap" | "select";

/**
 * 点选降级时走哪条：
 * 1. 命中的就是当前选中格 → 深度游标前进一位（不改选中，§7.1 第 4 条）；
 * 2. 命中那一格带着线爆块 → 引爆它（§5.8）。排在「六邻就交换」**之前**：否则选中 A 之后去点旁边那颗
 *    线爆块会先走一次普通交换（而 `attemptSwap` 只看 `special[a]`，`a` 是 A，什么也不会炸），
 *    玩家看到的就只是「点它没反应」；
 * 3. 已有选中且命中的是它的合法六邻 → 交换；
 * 4. 其余 → 改选为命中的格。
 *
 * `isLegalNeighbor` 由调用方拿 `moves.makeSwap` 问出来（两端非空、无壳、正好差一格），
 * `isSpecial` 由调用方读 `board.special[hit] !== LINE_NONE` 问出来，本模块因此不必依赖规则引擎；
 * 顺序写在函数体里，就是 spec 那几段话。
 *
 * 第 1 条排在引爆之前只保住一种情形（「原地再点已经选中着的格」，那是 §7.1 第 4 条的字面合同）；
 * 它**挡不住**「用原地再点做 X-ray 深度循环时循环进了一颗线爆块」—— 那一层的命中格与 `selected`
 * 不是同一格，走到第 2 条就炸了。那是「点它就炸」这条规则的固有代价（拖拽从它上面起手同样会炸，
 * `store.attemptSwap` 在 Task 11 就接了这条），能给的缓冲是画面：`Markers` 沿它自己那根轴画了一条
 * 贯穿整个体积的亮线（`depthTest` 关着，被埋在里面也看得见），下笔之前玩家已经看得见它。
 *
 * `isSpecial` 是可选参数（默认 `false`）= 第 2 条不走，剩下的与 spec §7.2 的第 1 / 3 / 4 条逐字一致，
 * 不传就还是那条没有线爆块的老规则。
 */
export function tapAction(
  hit: number,
  selected: number | null,
  isLegalNeighbor: boolean,
  isSpecial = false,
): TapAction {
  if (selected !== null && hit === selected) return "depth";
  if (isSpecial) return "detonate";
  if (selected !== null && isLegalNeighbor) return "swap";
  return "select";
}

/** 已投影到 NDC 的候选格。`z` 是投影深度，用来识破「落在相机背后」的投影。 */
export interface ProjectedCell {
  cell: number;
  x: number;
  y: number;
  z: number;
}

/**
 * NDC → `pickSwapAxis` 的候选表（CSS 像素，视口尺寸必须是 canvas 的 CSS 尺寸，见 `ndcToCssPx`）。
 *
 * `z` 不在 [-1,1] 的候选一律剔除：落在相机**背后**的点做完透视除法符号会翻（屏幕位置是镜像的假值），
 * 投影坏成 NaN / Infinity 的也一样。留着它们，方向噪声就可能顶掉真正分得清的那一格（Review Focus #1）。
 */
export function toCandidates(
  points: readonly ProjectedCell[],
  viewW: number,
  viewH: number,
): Cand[] {
  const out: Cand[] = [];
  for (const p of points) {
    if (!(p.z >= -1 && p.z <= 1)) continue; // 取反写法顺带滤掉 NaN
    const q = ndcToCssPx(p, viewW, viewH);
    out.push({ cell: p.cell, sx: q.sx, sy: q.sy });
  }
  return out;
}

/**
 * 一次原始命中算不算数：格号有效，**且那一格现在真的有宝石**。
 *
 * 缩到 0 的空槽位 instance 在 three 的射线里退化成一个点，命不出交点，但真被擦到一次的话，
 * 反查出来的还是那个真实格 —— 只是它已经空了。让它进命中列表，X-ray 就会盯住一片空气（spec §8）。
 */
export function isLiveCellHit(cell: number, types: ArrayLike<number>): boolean {
  return cell >= 0 && cell < types.length && types[cell] !== EMPTY;
}

/** 深度游标锚点的三种结果：见 `trackDepthCursor`。 */
export type DepthTrack = "keep" | "repin" | "reset";

/**
 * 深度游标的锚点状态机（spec §7.1 第 4 条：指针位移超过 `DEPTH_RESET_PX` 就把游标放回第一层）。
 *
 * - `repin` —— `depth` 与上次看到的值不同：游标刚被 `T` / 原地再点推进（或被别处归零），
 *   锚点必须重新钉在指针当前位置，8px 从这儿起算。不先判这条的话，按完 `T` 再动一下鼠标就会被
 *   当成「拖了 8px」而立刻复位。
 * - `reset` —— 游标不在 0，且离锚点超过 `DEPTH_RESET_PX`。
 * - `keep` —— 其余（含 `depth === 0`：本来就在第一层，走多远都没什么可复位的，别白写一次 store）。
 *
 * 阈值比较与状态迁移全在这里，事件层只负责照结果落笔。另外两个阈值的关系见测试：
 * `DEPTH_RESET_PX`(8) < `MIN_DRAG_PX`(14)，所以 9–13px 的抖动**既**在这里归零、又落在点选分支里
 * （点选把游标主动推进一位）—— 顺序是「move 先归零、up 再推进」，不会互相打回去。
 */
export function trackDepthCursor(point: Pt, anchor: Pt, depth: number, lastDepth: number): DepthTrack {
  if (depth !== lastDepth) return "repin";
  if (depth <= 0) return "keep";
  return Math.hypot(point.sx - anchor.sx, point.sy - anchor.sy) > DEPTH_RESET_PX ? "reset" : "keep";
}

/** 拖拽进行中一条指针事件的归属。 */
export type PointerOwnership = "owner" | "foreign" | "free";

/**
 * 本次事件归谁（Review Focus #3 的多指闸门）。
 *
 * `gatePointer` 管的是「能不能**开始**一次捕获」，这里管的是「捕获期间**谁的**事件才算数」：
 * 别根手指的 `pointermove` 若也去写 `hovered` / `fadeMap` / 拖拽的点击目标，主人抬手时点选到的
 * 就是别人扫过去的那一格；别根手指引发的 `pointerout` 更会直接把主人的拖拽掐掉 —— R3F 的 hovered 表按
 * `eventObject` 的 uuid + `index`/`instanceId` 记，**没有 pointer 这一维**，所以那份 out 虽然也带着
 * pointerId（当初把这颗宝石登记成 hover 的那根手指的），却不能拿来判定「离开的是谁」。
 * `pointermove` 上的 `e.pointerId` 才是当下这一根。
 */
export function ownsPointer(sessionId: number | null, incoming: number): PointerOwnership {
  if (sessionId === null) return "free";
  return sessionId === incoming ? "owner" : "foreign";
}
