/**
 * 拖拽判定的纯函数层：屏幕空间六向判定 + 指针门。
 * 不 import three / R3F —— 候选格由调用方投影成屏幕点再传进来。
 *
 * 长度单位一律 CSS 像素（`PointerEvent.clientX` 本来就是 CSS 像素，`ndcToCssPx` 用
 * drawing buffer 的 CSS 尺寸换算），所以 `devicePixelRatio` 完全不进这条链路 ——
 * 判定与窗口尺寸、宽高比、DPI 都无关（spec §7.2 / Review Focus #2）。
 */

/**
 * 屏幕点，CSS 像素，y 向下（与 clientX/clientY 同系）。
 * 作为 `pickSwapAxis` 的 `origin` 时必须是**拖拽锚点格**（= 这次拖拽 pointerdown 命中的那一格，
 * 通常也就是选中格）的投影中心，见该函数文档。
 */
export interface Pt {
  sx: number;
  sy: number;
}

/** 候选邻格（最多 6 个无壳非空邻格）投影后的屏幕位置。 */
export interface Cand {
  cell: number;
  sx: number;
  sy: number;
}

/** capture = 认领/继续这次拖拽，orbit = 交给 OrbitControls，ignore = 其它指针。 */
export type Gate = "capture" | "orbit" | "ignore";

/** 触发拖拽判定的最小屏幕位移；不足则降级为点选（spec §7.2）。 */
export const MIN_DRAG_PX = 14;

/** 候选方向与拖拽方向的最小对齐度（单位向量点积）。 */
export const MIN_ALIGN = 0.55;

/**
 * 候选投影与**拖拽锚点格投影中心**（= `pickSwapAxis` 的 `origin`，不是 pointerdown 的落点像素）相距
 * 小于此值（CSS 像素）视为正沿视线方向，屏幕上无法区分 → 剔除。
 */
export const DEGENERATE_PX = 2;

/** 平局窗口：对齐分与**全场最大值**之差 < 此值算平局（brief Step 4「差值 < 1e-9」）。 */
const TIE_EPS = 1e-9;

/**
 * 指针门：还没有指针捕获棋盘时，命中宝石即认领捕获，否则放行给 OrbitControls；
 * 已被捕获时，同一个 pointerId 继续（哪怕已拖出宝石），其它手指一律忽略。
 */
export function gatePointer(active: number | null, incoming: number, isOnGem: boolean): Gate {
  if (active === null) return isOnGem ? "capture" : "orbit";
  return incoming === active ? "capture" : "ignore";
}

/** NDC（x/y ∈ [-1,1]，y 向上）→ CSS 像素屏幕点（y 向下）。viewW/viewH 取 canvas 的 CSS 尺寸。 */
export function ndcToCssPx(ndc: { x: number; y: number }, viewW: number, viewH: number): Pt {
  return { sx: (ndc.x * 0.5 + 0.5) * viewW, sy: (0.5 - ndc.y * 0.5) * viewH };
}

/**
 * 拖向哪边就换哪边：取「候选投影方向」与「拖拽方向」对齐度最高者，要求 ≥ MIN_ALIGN。
 * 位移不足 MIN_DRAG_PX、或没有任何候选达标（含反向拖拽）时返回 null。
 *
 * `origin` **必须是拖拽锚点格（= 这次拖拽 pointerdown 命中的那一格）世界坐标经
 * `vector.project(camera)` + `ndcToCssPx` 换算出的屏幕中心，不能传 pointerdown 的落点像素**：
 * 退化过滤比的是「候选投影是否落在锚点格投影上」，传落点会让 `len < DEGENERATE_PX` 永不触发，
 * 视线退化在 Review Focus #1 里就悄悄回来了。
 *
 * 坐标一律 CSS 像素、y 向下。投影坏掉的候选（差值为 NaN/Infinity，例如点落在相机
 * 焦平面上）不参与判定，也不会顶掉已经选中的有效候选。
 */
export function pickSwapAxis(
  origin: Pt,
  cands: readonly Cand[],
  drag: { dx: number; dy: number },
): number | null {
  const dragLen = Math.hypot(drag.dx, drag.dy);
  if (dragLen < MIN_DRAG_PX) return null;

  const scored: { cell: number; score: number }[] = [];
  for (const c of cands) {
    const vx = c.sx - origin.sx;
    const vy = c.sy - origin.sy;
    const len = Math.hypot(vx, vy);
    // 正沿视线方向的邻格投影与锚点格投影重合，屏幕上是同一个点 → 排除，别让它靠浮点噪声胜出
    if (len < DEGENERATE_PX) continue;
    const score = (vx * drag.dx + vy * drag.dy) / (len * dragLen); // 两个单位向量的点积
    if (!(score >= MIN_ALIGN)) continue; // 取反写法顺带滤掉 NaN（投影坏掉的候选）
    scored.push({ cell: c.cell, score });
  }
  if (scored.length === 0) return null;

  // 两遍法：平局窗口相对**全场最大值**，而不是相对当前胜者 —— 单遍实现在平局时把基线分
  // 下调成自己的分，3 个以上逐级递减的近分数会把基线拖下来，结果重新依赖候选顺序。
  const max = Math.max(...scored.map((s) => s.score));
  let best: number | null = null;
  for (const s of scored) {
    if (max - s.score < TIE_EPS && (best === null || s.cell < best)) best = s.cell;
  }
  return best;
}
