/**
 * 拾取与拖拽的**事件层**（spec §7）。这里一条判定都没有：
 *
 * - 命中排序去重、深度游标与锚点、X-ray 分层、拖拽候选、点选落点、事件归属 → `pickerLogic.ts`（纯，有测试）
 * - 指针门、NDC → CSS 像素、屏幕空间六向 → `dragAxis.ts`（纯，有测试）
 * - 这一步交换合不合法、成不成线 → `store.attemptSwap`（规则引擎；被拒是它的权利，见裁定 6）
 *
 * 四条纪律：
 *
 * 1. **不每帧求交，也不挂 `useFrame`**（spec §7.2 第 2 段）：命中全部来自 R3F 的 `pointermove`。
 *    本组件因此不占渲染循环，也没有逐帧分配 —— 临时量只在一次事件里活一瞬间，且互不重入。
 * 2. **事件里读实时状态**：每个 handler 都 `useGame.getState()` 现取，闭包绝不捕捉 store 快照；
 *    handler 引用一次定死（文件末尾的 useMemo），6 个 mesh 的事件不会随重渲染反复重绑。
 * 3. **origin 是拖拽锚点格的投影中心，不是按下落点**（`pickSwapAxis` 的文档 / Review Focus #1）；
 *    `ndcToCssPx` 只吃 canvas 的 CSS 尺寸（`useThree((s) => s.size)`），DPI 进不了这条链路。
 * 4. **一次拖拽只有一个主人**（Review Focus #3）：捕获期间别根指针的事件一律当没发生 —— 它们的
 *    `pointermove`（`e.pointerId` 可信）会改写点选目标，它们引发的 `pointerout` 会掐掉主人的拖拽。
 *    out 归因不了，但不是因为「它不带 pointerId」：R3F 的 hovered 表按 `eventObject` + `index` /
 *    `instanceId` 记，压根没有 pointer 这一维，那份 id 是**当初登记 hover 那根手指**的，未必是主人的
 *    （详见 `onPointerOut`）。`pointermove` 按 id 拦，`pointerout` 一律不动手。
 *
 * 深度游标（X-ray 的兜底，spec §7.1 第 4 条）在这边落地两件事：位移超过阈值就归零（判据在
 * `trackDepthCursor`）；以及 `T` / 原地再点推进之后**用上一次 pointermove 缓存的命中**立刻重算目标与
 * 淡出 —— 不重新求交（「指针静止时沿用上一次的目标格」），但玩家按 `T` 时不必先晃一下鼠标。
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { BufferGeometry, InstancedMesh, Vector3 } from "three";
import { LINE_NONE, type Board, posOf } from "../game/board";
import { findMatches, cellsOf } from "../game/match";
import { applySwap, makeSwap } from "../game/moves";
import { canAcceptBoardInput, useGame, type GameStore } from "../state/store";
import { GemEventsContext, useGemIndex } from "./GemField";
import { GEM_KINDS } from "./gems";
import type { GemEvents } from "./GemInstances";
import { gatePointer, MIN_DRAG_PX, ndcToCssPx, pickSwapAxis, type Cand, type Pt } from "./dragAxis";
import {
  fadeLevels,
  GHOST_FADE,
  isLiveCellHit,
  ownsPointer,
  pickTarget,
  swapCandidates,
  tapAction,
  toCandidates,
  trackDepthCursor,
  type Hit,
  type ProjectedCell,
} from "./pickerLogic";

/** R3F 把捕获三件套挂在 event.target 上，但 `ThreeEvent` 的 target 被标成了裸 EventTarget，只能窄化一次。 */
interface CaptureTarget {
  setPointerCapture(id: number): void;
  releasePointerCapture(id: number): void;
  /** = `capturedMap.get(id)?.has(本次派发命中的 eventObject)` —— 只对**这一份命中**成立 */
  hasPointerCapture(id: number): boolean;
}

/** 轨道控制器一类都有 `enabled`；R3F 把 `state.controls` 标成裸 EventDispatcher，同样只能窄化。 */
interface Switchable {
  enabled?: boolean;
}

/** 一次拖拽：认领下来的指针 + 锚点格 + 按下落点（CSS 像素，只用来相减得位移）。 */
interface Session {
  pointerId: number;
  cell: number;
  startX: number;
  startY: number;
}

type PickerCamera = ThreeEvent<PointerEvent>["camera"];

// 只在事件回调里复用的临时量：一次事件最多走一轮，回调之间也不重入（本组件没有 useFrame）。
const PROJ = new Vector3();
const HITS: Hit[] = [];
const NDC: ProjectedCell[] = [];

/** 几何体 → kind：6 种形状各有一份 `BufferGeometry`（gems.ts 模块级建一次），所以这是一一映射。 */
const KIND_BY_GEOMETRY = new Map<BufferGeometry, number>(
  GEM_KINDS.map((g, i) => [g.geometry, i] as const),
);

/**
 * 把 R3F 的相交翻成 `Hit[]`，并留在 HITS 里（深度游标 / 选中变化时拿它重算，不必重新求交）。
 *
 * `instanceId` 先经几何体反查 kind，再走 `useGemIndex()` 那张表 —— 两道反查顺带挡掉「以后挂在同一个
 * 场景里、也接了事件的非宝石 mesh」（描边框 / 粒子不该被当成宝石）。
 * 更严的 `shown.types[cell] === kind` **故意不查**：换种类的那零点几秒里新旧两个 mesh 同处一格
 * （`gemTargets` 的交接动画），按 kind 严拒会让一次命中把目标格吞掉一帧。
 * 「那一格现在到底有没有宝石」这条判据在 `pickerLogic.isLiveCellHit`（有空格不算，纯函数有测试）。
 */
function collectHits(
  e: ThreeEvent<PointerEvent>,
  cellOf: (kind: number, instanceId: number) => number,
): void {
  HITS.length = 0;
  const types = useGame.getState().shown.types;
  for (const hit of e.intersections) {
    if (!(hit.object instanceof InstancedMesh)) continue;
    const kind = KIND_BY_GEOMETRY.get(hit.object.geometry);
    const id = hit.instanceId;
    if (kind === undefined || id === undefined) continue;
    const cell = cellOf(kind, id);
    if (!isLiveCellHit(cell, types)) continue;
    HITS.push({ cell, dist: hit.distance });
  }
}

/** 格的世界坐标 → 相机投影 → CSS 像素（`ndcToCssPx` 是唯一的换算口，别在别处再写一遍）。 */
function projectCell(
  b: Board,
  cell: number,
  spread: number,
  camera: PickerCamera,
  viewW: number,
  viewH: number,
): Pt {
  const p = posOf(b, cell, spread);
  PROJ.set(p[0], p[1], p[2]).project(camera);
  return ndcToCssPx(PROJ, viewW, viewH);
}

/** 拖拽候选（最多 6 个无壳非空邻格）投影成 `pickSwapAxis` 的入参（spec §7.2）。 */
function projectCandidates(
  b: Board,
  cell: number,
  spread: number,
  camera: PickerCamera,
  viewW: number,
  viewH: number,
): Cand[] {
  NDC.length = 0;
  for (const n of swapCandidates(b, cell)) {
    const p = posOf(b, n, spread);
    PROJ.set(p[0], p[1], p[2]).project(camera);
    NDC.push({ cell: n, x: PROJ.x, y: PROJ.y, z: PROJ.z });
  }
  return toCandidates(NDC, viewW, viewH);
}

/** 两个格号列表是否逐项相同 —— 同样的 hovered / fadeMap / previewCells 没必要再写一遍 store。 */
function sameList(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** 预览格（brief Step 5）：选中格与 hover 是合法六邻时，这样换会成线的那些格；空数组 = 无预览。 */
function previewOf(st: GameStore, hover: number | null): number[] {
  const { selected, shown } = st;
  if (selected === null || hover === null) return [];
  // 连锁进行中预览没有意义（棋盘正在被换掉）。判据直接用 store 自己的谓词，不再造一道锁。
  if (!canAcceptBoardInput(st) || st.status !== "playing") return [];
  const swap = makeSwap(shown, selected, hover);
  if (swap === null) return [];
  return [...cellsOf(findMatches(applySwap(shown, swap)))].sort((a, b) => a - b);
}

/**
 * 把宝石场的事件接起来：Provider 包一层，被包的 `<GemField/>` 把处理器转交给 6 个 `InstancedMesh`。
 * 自己一个像素都不画，所以 `children` 之外没有输出。
 */
export function Picker({ children }: { children?: ReactNode }) {
  const cellOf = useGemIndex();
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls);
  const gl = useThree((s) => s.gl);
  // 订阅的四样都只用来「让某件事重新算一遍 / 作废一遍」，本组件不渲染任何东西：
  // depth / selected → 重放缓存的命中；shown / phase → 作废缓存（旧射线的格号在新盘上没有意义）。
  const depth = useGame((s) => s.depth);
  const selected = useGame((s) => s.selected);
  const shown = useGame((s) => s.shown);
  const phase = useGame((s) => s.phase);

  const viewRef = useRef({ camera, size, controls, gl });
  // 渲染体保持纯：ref 的同步放进 layout effect（比 passive 更早，且一定早于下一次指针事件），
  // 这样 handler 引用可以永远不变，也不会把某次 resize、或 Task 15 才挂上来的 controls 关进闭包。
  useLayoutEffect(() => {
    viewRef.current = { camera, size, controls, gl };
  }, [camera, size, controls, gl]);

  const sessionRef = useRef<Session | null>(null);
  // R3F 会为**同一次 DOM 事件**按命中个数逐个派发（穿过 3 颗宝石就把同一个 handler 调 3 次，每次的
  // e.intersections 都是那个完整数组）。这里按 nativeEvent 认一次：一次点击只算一次 —— 否则点选会把
  // 深度游标一格一格顶出去，拖拽也会重复判一遍。
  const handledRef = useRef<PointerEvent | null>(null);
  // 上一次真正写进 store 的分层结果：内容没变就别再 setState（pointermove 是 60Hz 级别的）。
  const lastTargetRef = useRef<number | null>(null);
  const lastGhostsRef = useRef<number[]>([]);
  const previewKeyRef = useRef<{ sel: number | null; hov: number | null }>({ sel: null, hov: null });
  // 深度游标的锚点：游标每被推进一次就重新钉一下，8px 从那儿起算（§7.1 第 4 条）。
  const anchorRef = useRef<Pt>({ sx: 0, sy: 0 });
  const cursorRef = useRef(0);

  /** 捕获期间关掉轨道控制器（brief Step 3）。controls 现在是 null（Task 15 的 CameraRig 才挂），那是正常状态。 */
  const setControlsEnabled = useCallback((on: boolean) => {
    const c = viewRef.current.controls as unknown as Switchable | null;
    if (c === null) return; // 没有控制器就什么都不做，绝不假定它存在
    c.enabled = on;
  }, []);

  /**
   * 结束拖拽：恢复控制器 + 释放捕获。
   *
   * 先问 R3F 的那份表要不要它自己摘：`e.target.releasePointerCapture` 的闭包绑的是**本次派发命中的
   * 那个 eventObject**，不是当初捕获的那一个（`releaseInternalPointerCapture` 用 `captures.get(obj)`
   * 找，找不到就直接什么都不做，而 DOM 的释放只在表被清空时才发生）。六种宝石 = 六个 mesh，手指拖到
   * 它正换过去的邻格上时，这两者几乎必然不同 —— 此时调它等于空转。所以先探 `hasPointerCapture`
   * （查的就是 `capturedMap.get(id)?.has(命中的 eventObject)`）：真是这条事件持有的捕获才交给它，
   * 否则**退回元素本身的释放**（旧代码那步是无条件跑的，别把它一起丢掉）。
   * 两边都漏的后果：`capturedMap` 与 DOM 捕获在这个手势余下的时间里都还挂着，于是 R3F 会把按下那一刻
   * 的旧命中一直补进 intersections —— `hovered` / `fadeMap` 钉在刚换掉的那格上，下一次 pointerdown 的
   * `pickTarget` 还会把这个幽灵当成第一层。
   *
   * 退回 DOM 那步不是「只清了一半」：DOM 释放后浏览器会派发 `lostpointercapture`，R3F 自己挂在那条事件上
   * 的监听随即在下一帧把 `capturedMap.get(pointerId)` **整份** delete（`createEvents` 里的
   * `onLostPointerCapture`），幽灵命中跟着一起消失 —— 我们没有别的口子能碰到那份表（三个捕获闭包只跟着
   * 当次派发命中的 eventObject 走，DOM 元素上的那份才是我们够得着的）。
   */
  const endSession = useCallback(
    (e?: ThreeEvent<PointerEvent>) => {
      const session = sessionRef.current;
      if (session === null) return;
      sessionRef.current = null;
      setControlsEnabled(true);
      if (e !== undefined) {
        const target = e.target as unknown as CaptureTarget;
        if (target.hasPointerCapture(session.pointerId)) {
          target.releasePointerCapture(session.pointerId);
          return;
        }
      }
      const dom = viewRef.current.gl.domElement;
      if (dom.hasPointerCapture(session.pointerId)) dom.releasePointerCapture(session.pointerId);
    },
    [setControlsEnabled],
  );

  /** 同一次原生事件只认第一次：R3F 按命中数逐份派发，后面几份拿到的是同一份 intersections，没有新信息。 */
  const oncePerEvent = useCallback((ne: PointerEvent): boolean => {
    if (handledRef.current === ne) return false;
    handledRef.current = ne;
    return true;
  }, []);

  /**
   * 点选（tapMode 与「拖拽位移不足」两条来路共用）：四条顺序判定见 `pickerLogic.tapAction`。
   * 本函数一个判据都不自己定 —— 命中格是不是线爆块只是**读一格**（`shown.special[hit]`），
   * 「那点它算什么」全在 tapAction 那边（那条有单测）。
   */
  const tapAt = useCallback((hit: number) => {
    const st = useGame.getState();
    const sel = st.selected;
    // 合法六邻的判据交给规则引擎（makeSwap：两端非空、无壳、正好差一格），不在这里比坐标
    const neighbor = sel !== null && makeSwap(st.shown, sel, hit) !== null;
    // 线爆块（spec §5.8）：只读 shown 的那一格。`hit` 已由 `isLiveCellHit` 保证是这块盘上的有效格号，
    // 而 special 与 types 同长（`board.ts:40-52`），所以这里不会读到 undefined。
    const special = st.shown.special[hit] !== LINE_NONE;
    switch (tapAction(hit, sel, neighbor, special)) {
      case "depth":
        // 原地再点 = 深度游标前进一位，**不改选中**（spec §7.1 第 4 条）。
        // 这里显式一条分支，而不是搭 `select()` 内部「点到自己就 cycleDepth」那句早退的车 ——
        // 将来谁把它改成 set({ selected: hit })，spec 的第 1 条就会在所有测试全绿的情况下坏掉。
        st.cycleDepth();
        break;
      case "detonate":
        // 点线爆块 = 引爆（spec §5.8「消耗一步」）。扣步、进 resolving、清 selected 全在 store 那一边，
        // 事件层不算账也不写状态（裁定 6：合不合法、怎么结算，规则引擎一家说了算）。
        st.activateSpecial(hit);
        break;
      case "swap":
        if (sel !== null) st.attemptSwap(sel, hit);
        break;
      case "select":
        st.select(hit);
        break;
    }
  }, []);

  /** 深度游标复位（spec §7.1 第 4 条）。判据全在 `trackDepthCursor`，这里只落笔；拖拽中也照跑（裁定 3）。 */
  const trackDepth = useCallback((point: Pt, st: GameStore) => {
    const action = trackDepthCursor(point, anchorRef.current, st.depth, cursorRef.current);
    if (action === "keep") return;
    if (action === "repin") {
      cursorRef.current = st.depth; // 游标刚被 T / 点选推进过 → 锚点重新钉在指针当前位置
      anchorRef.current = point;
      return;
    }
    cursorRef.current = 0;
    anchorRef.current = point;
    st.resetDepth(); // 只归零游标；取消选中是 select(null) 的职责（I4：不再裸写 setState）
  }, []);

  /** 预览：把「这样换会成线」的格交给 `store.previewCells`（Markers 在 Task 17 显示它）。 */
  const updatePreview = useCallback((st: GameStore, hover: number | null) => {
    const key = previewKeyRef.current;
    if (key.sel === st.selected && key.hov === hover) return; // 换格才算一次 findMatches
    key.sel = st.selected;
    key.hov = hover;
    const next = previewOf(st, hover);
    if (sameList(st.previewCells, next)) return;
    st.setPreview(next);
  }, []);

  /** 用 HITS（最近一次求交的结果）+ 当前深度，把 hovered / X-ray 淡出 / 预览写进 store。 */
  const applyHits = useCallback(() => {
    const st = useGame.getState();
    const { target, ghosts } = fadeLevels(HITS, st.depth);
    if (st.hovered !== target) st.hover(target);
    if (target !== lastTargetRef.current || !sameList(lastGhostsRef.current, ghosts)) {
      lastTargetRef.current = target;
      lastGhostsRef.current = ghosts; // fadeLevels 每次新分配，存下来安全
      // 只登记鬼影：目标格那一档 0 由 `gems.fadeOf` 负责（hovered 就是它，映射里没有它也不淡），
      // 事件层不该把那条分档规则抄一遍。
      const fade = new Map<number, number>();
      for (const c of ghosts) fade.set(c, GHOST_FADE);
      st.setFade(fade);
    }
    updatePreview(st, target);
  }, [updatePreview]);

  /** 抹掉悬停痕迹（指针离开整个宝石场 / 棋盘变了 / 卸载），缓存的命中也一起作废。 */
  const clearHover = useCallback(() => {
    HITS.length = 0;
    lastTargetRef.current = null;
    lastGhostsRef.current = [];
    previewKeyRef.current.sel = null;
    previewKeyRef.current.hov = null;
    const st = useGame.getState();
    if (st.hovered !== null) st.hover(null);
    if (st.fadeMap.size > 0) st.setFade(new Map());
    if (st.previewCells.length > 0) st.setPreview([]);
  }, []);

  /**
   * 旧射线 + 旧棋盘算出来的一切一起作废：悬停、淡出、预览、深度游标。
   *
   * 为什么必须做（I1）：`fadeMap` 与 `hovered` 都是**按格**存的，缓存里躺着的又是上一块盘的格号。
   * 按住 `R` 换关时 `startLevel` 会清空 hovered / fadeMap / selected 并把 phase 落回 idle，
   * 于是缓存被当成「新结果」重放：目标格写回去、淡出表却因为没有变化而被跳过 → `fadeMap` 空 +
   * `hovered` 非空 → `fadeOf` 给整块新盘每人 0.25，一直暗到下次 pointermove，Markers 还会描一格
   * 属于上一块盘的（新盘更小时干脆越界）。
   */
  const invalidate = useCallback(() => {
    clearHover();
    const st = useGame.getState();
    if (st.depth !== 0) st.resetDepth(); // 换过盘之后「这条射线的第 n 层」没有意义
  }, [clearHover]);

  /** 拖拽判定（brief Step 4）：够远才判，判不出来就什么都不做。 */
  const dragStep = useCallback(
    (session: Session, point: Pt, e: ThreeEvent<PointerEvent>) => {
      const st = useGame.getState();
      const dx = point.sx - session.startX;
      const dy = point.sy - session.startY;
      if (Math.hypot(dx, dy) < MIN_DRAG_PX) return; // 还不够远 → 留给 pointerup 按点选处理
      const view = viewRef.current;
      const { shown: board, spread } = st;
      const vp = view.size;
      // origin 必须是**拖拽锚点格的投影中心**，不是按下落点：退化过滤（Review Focus #1）比的正是这个点。
      const origin = projectCell(board, session.cell, spread, view.camera, vp.width, vp.height);
      const cands = projectCandidates(board, session.cell, spread, view.camera, vp.width, vp.height);
      const winner = pickSwapAxis(origin, cands, { dx, dy });
      if (winner === null) return; // 正沿视线方向 / 没有够格的候选：不响应，别换错格（spec §7.2 验收点）
      st.attemptSwap(session.cell, winner); // 合不合法、成不成线由 store 一家说了算（裁定 6）
      endSession(e); // 本次拖拽到此为止，后面那次 pointerup 不再当点选
    },
    [endSession],
  );

  const onPointerMove = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      // clientX/clientY 本来就是 CSS 像素、y 向下，与 ndcToCssPx 同系；两边都只相减，
      // 所以 canvas 在视口里的偏移会自己抵消，用不着 getBoundingClientRect，也不碰 devicePixelRatio。
      const ne = e.nativeEvent;
      if (!oncePerEvent(ne)) return;
      const session = sessionRef.current;
      const claim = ownsPointer(session === null ? null : session.pointerId, ne.pointerId);
      // 别人的手指：一个 store 字节都不许写（Review Focus #3）。尤其不能写 lastTargetRef ——
      // 主人抬手时点选读的就是它，否则第二根手指扫过 B、第一根在 A 上抬手会换成 B。
      if (claim === "foreign") return;
      const point: Pt = { sx: ne.clientX, sy: ne.clientY };
      trackDepth(point, useGame.getState());
      if (claim === "owner") {
        // 拖拽期间不刷悬停：捕获期间 intersections 里混着按下那一刻的旧命中（R3F 的 capturedMap
        // 会把捕获时那份补进命中表），拿它算 X-ray 会让目标格钉死在按下的那一格上。
        if (session !== null) dragStep(session, point, e);
        return;
      }
      collectHits(e, cellOf);
      applyHits();
    },
    [applyHits, cellOf, dragStep, oncePerEvent, trackDepth],
  );

  const onPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      const ne = e.nativeEvent;
      if (!oncePerEvent(ne)) return;
      const st = useGame.getState();
      if (ne.button === 2) {
        // spec §7.2：右键取消选中（store 的 select(null) 顺带把深度游标归零）。不捕获、不动控制器。
        if (st.selected !== null) st.select(null);
        return;
      }
      if (ne.button !== 0) return; // 中键等一律不管，镜头照旧
      collectHits(e, cellOf);
      const hit = pickTarget(HITS, st.depth); // 游标 > 0 时按下的就是那颗被挡在里面的格
      const active = sessionRef.current === null ? null : sessionRef.current.pointerId;
      // orbit = 空白处，交给 OrbitControls；ignore = 别人的手指（Review Focus #3）
      if (gatePointer(active, ne.pointerId, hit !== null) !== "capture") return;
      if (hit === null || sessionRef.current !== null) return; // 射线落空 / 已经拖上了（同一根手指的第二个键）
      e.stopPropagation();
      applyHits(); // 按下这一帧也把 hovered / X-ray 对齐到当前射线
      if (st.tapMode) {
        // Step 4b：点选模式下 pointerdown 就是这一次点选，完全不进拖拽判定；
        // 也不捕获、不禁控制器 —— 单指拖动仍然是转镜头，这是拖拽判定出问题时的退路。
        tapAt(hit);
        return;
      }
      sessionRef.current = { pointerId: ne.pointerId, cell: hit, startX: ne.clientX, startY: ne.clientY };
      anchorRef.current = { sx: ne.clientX, sy: ne.clientY };
      cursorRef.current = st.depth;
      // 捕获：拖出宝石、拖出 canvas 也继续收事件（R3F 的 target.setPointerCapture 顺带做 DOM 捕获）
      (e.target as unknown as CaptureTarget).setPointerCapture(ne.pointerId);
      setControlsEnabled(false);
    },
    [applyHits, cellOf, oncePerEvent, setControlsEnabled, tapAt],
  );

  const onPointerUp = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      const ne = e.nativeEvent;
      if (!oncePerEvent(ne)) return;
      const session = sessionRef.current;
      if (session === null || session.pointerId !== ne.pointerId) return;
      if (Math.hypot(ne.clientX - session.startX, ne.clientY - session.startY) < MIN_DRAG_PX) {
        // 位移不足 → 降级为点选。用的是**当前悬停目标**（最近一次算出来的那格，也就是描边亮着的那格）：
        // 捕获期间的 e.intersections 混着按下时的旧命中，不能信。
        const hit = lastTargetRef.current;
        if (hit !== null) tapAt(hit);
      }
      endSession(e);
    },
    [endSession, oncePerEvent, tapAt],
  );

  const onPointerOut = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      // 这里**不能**按 pointerId 归因，但原因不是「out 事件不带 pointerId」：R3F 的 hovered 表按
      // `eventObject` 的 uuid + `index`/`instanceId` 记（压根没有 pointer 这一维），out 是把**登记那次
      // hover 时存下的整份 raycastEvent** 摊开给你的，所以 `pointerId` 与 `nativeEvent` 都在 —— 只是那个
      // id 属于「当初把这颗宝石登记成 hover 的那根手指」，很可能正是后来同样悬停过它的**另一根**。按它
      // 放行就会误清主人的淡出、甚至误结束主人的拖拽（Review Focus #3）。所以只要有拖拽活着就一律不动手：
      // 主人的收尾走 pointerup，被接管 / mesh 被卸载走下面那两条 DOM 兜底。
      if (sessionRef.current !== null) return;
      // R3F 在格与格之间也会派发 out（每个 hovered 记录一次），只有整条射线落空才是真离开宝石场。
      if (e.intersections.length > 0) return;
      clearHover();
    },
    [clearHover],
  );

  // 拖拽的两条收尾兜底，都只结束 pointerId 对得上的那一次会话（DOM 事件带 pointerId，R3F 的 out 不带可用
  // 的归属信息，见 onPointerOut 的注释）：
  //
  // 1. `pointercancel`（手势被浏览器接管 / 掌误触）根本不会再派发 pointerup → 当场结束。
  // 2. `lostpointercapture`：捕获所在的 `InstancedMesh` 在拖拽途中被卸载（换关会重建 `GemInstances`，
  //    R3F 的 `removeInteractivity` 会顺手替我们释放捕获）时，R3F **不会**派发 pointerup —— 命中表已经
  //    空了，`handleIntersects` 直接 early-return。于是会话挂死：`controls.enabled` 停在 false，
  //    `gatePointer` 之后对每次 pointerdown 都答 `"ignore"`，棋盘点不动、镜头也转不动，而画面上看不出
  //    任何异常。这是唯一的拆除路径。
  //
  // 第 2 条必须推到下一帧再判：正常抬手时 `lostpointercapture` 与 `pointerup` 的先后在各浏览器并不一致
  // （R3F 自己的 `onLostPointerCapture` 里那段注释和它的 rAF 就是为这个），当场结束会把 pointerup 的点选
  // 路径抢掉。到下一帧，真来了 pointerup 的话会话早被清掉（或已被下一次拖拽顶替），比对自然落空；
  // 比对仍然成立，才说明确实是悬挂。认的是**会话对象本身**而不只是 pointerId：桌面鼠标反复抬手时浏览器会
  // 复用同一个 id（常见就是 1），光比 id 留有一次极窄的窗口把刚开的新一拖误结束掉。
  useEffect(() => {
    const dom = gl.domElement;
    let raf = 0;
    const onCancel = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (session !== null && session.pointerId === e.pointerId) endSession();
    };
    const onLost = (e: PointerEvent) => {
      const session = sessionRef.current;
      if (session === null || session.pointerId !== e.pointerId) return; // 没有拖拽 / 别根指针
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // 还是**这一次**会话 → 那一帧里没有任何 pointerup 来收尾，确实是悬挂（mesh 被卸载那条）
        if (sessionRef.current === session) endSession();
      });
    };
    dom.addEventListener("pointercancel", onCancel);
    dom.addEventListener("lostpointercapture", onLost);
    return () => {
      cancelAnimationFrame(raf);
      dom.removeEventListener("pointercancel", onCancel);
      dom.removeEventListener("lostpointercapture", onLost);
    };
  }, [endSession, gl]);

  // 深度游标（T / 原地再点）或选中格一变，就用缓存的命中重算目标与淡出 —— 不重新求交，
  // 但按 T 的当场就得看见前面的宝石让开，不能等下一次移动鼠标。
  useEffect(() => {
    applyHits();
  }, [depth, selected, applyHits]);

  // 换盘（startLevel / restart / 连锁落定都是换一个 shown 引用）→ 缓存与新盘无关，整块作废（I1）。
  useEffect(() => {
    invalidate();
  }, [shown, invalidate]);

  // 阶段一变就作废：进连锁（鬼影是按格存的，不清就会把 0.85 留在刚换过宝石的格子上，一直到下次
  // pointermove）与回 idle（连锁期间那几次 pointermove 写下的淡出同样属于旧棋盘）都算。
  useEffect(() => {
    invalidate();
  }, [phase, invalidate]);

  // 卸载 / HMR：别把淡出、悬停、以及「控制器已禁用」留给下一次挂载。
  useEffect(
    () => () => {
      clearHover();
      endSession();
    },
    [clearHover, endSession],
  );

  const events = useMemo<GemEvents>(
    () => ({ onPointerMove, onPointerDown, onPointerUp, onPointerOut }),
    [onPointerMove, onPointerDown, onPointerUp, onPointerOut],
  );
  // 本组件会因为 depth / selected / shown / phase 重渲染，而宝石场不需要跟着重渲染：
  // children 的元素引用不变时 React 会跳过那棵子树（gemTargets 的 lerp 全在 gem 自己的 useFrame 里）。
  const kept = useMemo(() => children, [children]);

  return <GemEventsContext.Provider value={events}>{kept}</GemEventsContext.Provider>;
}
