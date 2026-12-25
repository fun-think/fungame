import { create } from "zustand";
import { type Board, type BoardSpec, LINE_NONE, create as createEmpty } from "../game/board";
import { type Rng, mulberry32 } from "../game/rng";
import { createBoard } from "../game/create";
import { type Swap, applySwap, findAnyMove, makeSwap } from "../game/moves";
import { findMatches } from "../game/match";
import { type ClearLayer, type Resolution, resolveBoard, resolveCells } from "../game/resolve";
import { shuffleTypes } from "../game/shuffle";
import { lineClearCells, maybeSpawnSpecial } from "../game/special";
import { LEVELS, levelById } from "../game/levels";
import { applyResult, hasSave, isUnlockedAt, loadSave, persistSave, type SaveSettings } from "./save";
import {
  type RunTally,
  emptyTally,
  starsOf,
  tallyFrom,
  targetsMet,
} from "../game/objectives";

export type Phase = "idle" | "swapping" | "swapback" | "resolving" | "shuffling";
export type Status = "playing" | "won" | "lost";

/**
 * 会占住画面的弹层，各有一个稳定的 id（`reportModal` 的键）。
 *
 * 为什么要 id 而不是一个布尔开关：两个弹层可能在**同一次提交**里一个开一个关（关卡表里选下一关 =
 * 结算页关掉 + 新关的目标卡弹出，两个 effect 跑在同一次 commit 里，谁先谁后由组件树顺序决定）。
 * 共享一个布尔的话，后跑的那条 cleanup 会把前一条刚设的 true 抹掉，目标卡开着却不再算「被占屏」。
 * 按 id 记账之后，答案只取决于「此刻还有没有人在场」，与到场/退场的顺序无关。
 */
export type ModalId = "intro" | "result";

/** 各阶段时长（ms）。idle/resolving 不靠自身时长退出：resolving 按 LAYER_MS 逐层推进。 */
export const PHASE_MS: Record<Phase, number> = {
  idle: 0,
  swapping: 150,
  swapback: 160,
  resolving: 0,
  shuffling: 400,
};

/** resolving 里每一层连锁的呈现时长。 */
export const LAYER_MS = 540;

/** idle 闲置计时每帧最多累加这么多，避免页签隐藏回来后被一帧污染。 */
export const MAX_TICK_DT = 50;

export const SPREAD_MIN = 1.0;
export const SPREAD_MAX = 2.2;

export function clampSpread(v: number): number {
  if (!Number.isFinite(v)) return SPREAD_MIN;
  return Math.min(SPREAD_MAX, Math.max(SPREAD_MIN, v));
}

/**
 * 棋盘输入的闸门（spec §7.4「`phase !== 'idle'` 时吞掉全部棋盘输入，滑杆 / 复位 / 提示除外」）。
 *
 * ## 为什么弹层也算在这道门里（Task 20）
 *
 * 弹层与背后棋盘之间那道屏障**今天只是一条 CSS**：`.scrim { position: absolute; inset: 0;
 * pointer-events: auto }`（`src/styles.css:388-397`）。CSS 一被改动（改成 `pointer-events: none`
 * 让某个按钮好点、或者谁给 `.hud` 那层加了个 `pointer-events` 覆盖），棋盘就会在玩家盯着结算卡的时候
 * 变得可点 —— 而没有任何一条测试会红。把同一条规则**也**写进规则层，屏障就不只是化妆：
 * 遮罩挡住的是手，这道判据挡住的是状态改变。判据只能读 `modalOpen` 这一格（`store.ts` 不碰 DOM，
 * 那是本仓库从 Task 3 起就钉住的纪律，`store.test.ts` / `save.test.ts` 都在 node 里裸跑）。
 *
 * `select` 也算棋盘输入（选中框画在遮罩背后，玩家看不见自己改了什么），而 `hover` / `setPreview` /
 * `cycleDepth` 不算：那三个是纯展示态，改错了不污染任何一局的账。
 */
export function canAcceptBoardInput(s: { phase: Phase; modalOpen: boolean }): boolean {
  return s.phase === "idle" && !s.modalOpen;
}

/**
 * 闲置自动提示此刻该不该亮（spec §7.3「闲置 6 秒自动亮一下」；评审 I2「弹层占屏时不许亮」）。
 *
 * 从 `IdleWatch` 的 effect 里搬出来单独成一个谓词，是为了让**这条判断本身**能被测试钉住：
 * 它是 `Hud.tsx` 里唯一一条「不写 store 就改变玩法可用性」的分支，而测试环境是 node（没有 DOM，
 * 组件的 effect 跑不起来）。留在组件里就等于「删掉 `!modalOpen` 那半句，391 条测试全绿」。
 * 三道判据的顺序无意义（都是布尔），但三条都在：结算了不提示、已有提示不重复亮、弹层占屏不提示。
 */
export function canAutoHint(s: { status: Status; hint: Swap | null; modalOpen: boolean }): boolean {
  return s.status === "playing" && s.hint === null && !s.modalOpen;
}

/**
 * 「还没开局」的判据：`EMPTY_BOARD` 是 1×1×1 的占位盘，纯粹为了渲染层挂载时手上总有一块盘可读
 * （初始 `dims` 与它同尺寸）。真实关卡最小也是 4×4×4（`levels.ts` 的 LEVELS），所以三个维度全是 1
 * 只可能是**没开局**。
 *
 * 为什么值得单独导出：`useGameLoop` 靠它跳过开局前的空转，`App` 靠它在盘还没铺好时不画 HUD
 * （被动 effect 在绘制之后才跑，第一帧本来会画出一个「分数 0 / 剩余步数 0 + 告急」的 HUD）。
 * 别改成看 `levelId`（初始值就已经是 1）或 `movesLeft === 0`（真关卡收尾时也是 0）。
 */
export function isBootPlaceholder(dims: BoardSpec): boolean {
  return dims.w === 1 && dims.h === 1 && dims.d === 1;
}

export interface GameStore {
  levelId: number;
  dims: BoardSpec;
  board: Board;
  /** 渲染层唯一需要读的目标棋盘 */
  shown: Board;
  phase: Phase;
  phaseT: number;
  status: Status;
  stars: number;
  score: number;
  movesLeft: number;
  tally: RunTally;
  resolution: Resolution | null;
  layerIndex: number;
  previewCells: number[];
  selected: number | null;
  hovered: number | null;
  depth: number;
  hint: Swap | null;
  toast: string | null;
  clearedNow: number[];
  chainShown: number;
  combo: number;
  fadeMap: Map<number, number>;
  viewNonce: number;
  idleMs: number;
  spread: number;
  targetSpread: number;
  tapMode: boolean;
  /**
   * bloom **当前生效**的状态（`Effects` 只认这一个）。
   *
   * 两条来源：玩家开关 `setBloomPref` 与 FPS 自动降级 `setBloom`。落进存档的只有 `bloomPref` ——
   * 降级是一次会话内的建议，写进存档就等于在慢机器上永久锁死低画质（哪怕卡的原因早没了）。
   * 见 `setBloom` / `setBloomPref` 那两条与 `save.ts` 文件头。
   */
  bloomOn: boolean;
  /** bloom 的**玩家偏好**，存档里那个 `settings.bloom` 认的就是它。自动降级永远不碰这个字段。 */
  bloomPref: boolean;
  /** 已解锁到第几关（开局从存档恢复，结算时推进）。关卡表的禁用与 `openLevel` 都判它。 */
  unlocked: number;
  /**
   * **此刻有没有弹层占着画面**（目标卡 / 结算卡 / 关卡表）。这是「弹层优先」这条规则的权威判据，
   * 只由 `reportModal` 写，视图与规则层都只读它。
   *
   * 为什么必须由 store 来记（而不是让 store 去问 DOM）：`App.useBoardKeys` 那种「焦点在
   * `role="dialog"` 里就让路」的判据只挡得住**快捷键**，挡不住**时钟** —— 目标卡不改 `status`，
   * `tick` 的 idle 分支照样每帧给 `idleMs` 加钱，6 秒一到自动提示就在遮罩背后亮起来（Task 19 评审 I2）。
   * 让 store 反过来 `document.querySelector` 等于把 DOM 塞进规则层（本仓库的硬约束：`store.ts` 与
   * `src/game/**` 一样要能在 node 里裸跑，`save.test.ts`/`store.test.ts` 就是），所以这里存**一个字段**，
   * 由弹层自己在挂载/卸载时来登记。快捷键那条 DOM 判据保留（它管的是「焦点在弹层里」那半边），
   * 两边判的是同一件事的两个入口，不是两处真相。
   */
  modalOpen: boolean;

  /* 内部：一次操作进行中的中间态 */
  rng: Rng;
  pendingTrial: Board | null;
  pendingSwapCell: number | null;
  pendingShuffle: Board | null;
  pendingRegen: boolean;

  /**
   * 开局引导：读存档 → 恢复三项设置 → `startLevel(夹紧后的 unlocked)`。棋盘本身不进存档（spec §6），
   * 所以「刷新一次」= 按存档里的进度重开那一关：分数与步数归零，星级 / 最高分 / 解锁 / 设置都还在。
   *
   * **`isBootPlaceholder` 那道守卫在 action 内部**：盘面还活着就整个直接返回，一个字段都不改。
   * 所以 `App` 无条件调用即可，不用自己加 `if`；StrictMode 的双跑、或将来任何再调一次的代码都是
   * 盘面是活的 → 走这条早退 → 本轮改过的设置与打到一半的棋盘都不动。
   * 没有模块级布尔、没有 `force`、没有测试后门（守卫放在这儿比放在调用方更难被绕过）。
   *
   * 调用时机必须在**绘制之前**（`App` 用的是 `useLayoutEffect`）：滑杆整块在 `booted` 为真时才挂载，
   * 而设置与 `booted` 是同一次 `set` 翻的，所以「先画默认值再跳到存档值」这个中间态没有可画的时机。
   */
  bootFromSave(): void;
  /**
   * 玩家从关卡表 / 结算弹层选关。**只有这一条路会检查解锁**（`startLevel` 是不看进度的原语，
   * 规则测试与 `restart` 都直接用它）。被锁住的关只给一句 toast，绝不抛。
   */
  openLevel(id: number): void;
  startLevel(id: number, seed?: number): void;
  restart(): void;
  attemptSwap(a: number, b: number): void;
  activateSpecial(cell: number): void;
  select(i: number | null): void;
  hover(i: number | null): void;
  cycleDepth(): void;
  /**
   * 深度游标归零，但**不动** `selected` 与 `previewCells`。
   *
   * `select()` 里 depth 是跟 selected / previewCells 一起写的；这里要的是「只把 X-ray 的射线层数放回
   * 第一层」那一半（指针位移超阈值、换盘 / 连锁收尾），所以单独一个 action，而不是让渲染层直接
   * `setState({ depth })` 把那条不变量拆散。
   */
  resetDepth(): void;
  /** 预览格（纯展示态，Picker 每次悬停重算）。空数组 = 无预览。 */
  setPreview(cells: number[]): void;
  setFade(fade: Map<number, number>): void;
  resetView(): void;
  hintNow(): void;
  /**
   * 闲置计时归零 —— 渲染层（Task 16 的 HUD）活动重置 `idleMs` 的**唯一**入口。
   *
   * `hintNow()` 里顺带归零是「提示都亮了」那条路；任何指针/按键活动要让闲置自动提示重新计时，
   * 手上却只有这一个动作。本仓库的规矩（Task 14 起）是渲染层绝不 `useGame.setState({ idleMs: 0 })`
   * ——那样等于把 store 的不变量拆给调用方保管，所以这里给一个只写一个字段的 action。
   */
  resetIdle(): void;
  /**
   * 弹层挂载/卸载时来这儿登记自己（`ModalId` 的注释写了为什么按 id 记账而不是共享一个布尔）。
   *
   * 登记「开」的那一刻顺手把 `idleMs` 归零：闲置的 6 秒要从**弹层关掉**那一刻重新起算，
   * 否则玩家读完目标卡、卡片一关，攒够数的计时器立刻把提示亮出来（评审 I2 的另一半）。
   * 弹层开着期间 `tick` 也不再累加（见 `tick` 的 idle 分支），所以这段时间计时恒为 0。
   */
  reportModal(id: ModalId, open: boolean): void;
  /** 层间距。**不写存档**：滑杆是 60Hz 的 input 事件，逐事件同步写 localStorage 等于把存储塞进渲染循环。 */
  setSpread(v: number): void;
  /** 点选模式。唯一的调用方是控制面板那个复选框（点击级事件），所以当场落盘。 */
  setTapMode(v: boolean): void;
  /**
   * bloom 的**内部**开关 —— FPS 自动降级走这条，**不落盘**（裁定 2）。
   *
   * 这条 action 存在的意义就是「它是唯一能被降级碰的写入口」：存档的写路径（`flushSettings`）
   * 只读 `bloomPref`，所以降级无论跑多少次都写不进存档。玩家用的开关是下面那条 `setBloomPref`。
   */
  setBloom(v: boolean): void;
  /** bloom 的**玩家**开关：同时改 `bloomPref`（进存档）与 `bloomOn`（生效）。 */
  setBloomPref(v: boolean): void;
  setToast(s: string | null): void;
  tick(dt: number): void;
}

/**
 * 死局扫描按棋盘引用记忆化：同一块棋盘只扫一次（findAnyMove 在 7×7×6 上每帧跑会吃满一帧）。
 * 约定：棋盘一律不可变替换，原地改 types 会让死局检测漏掉。
 */
let lastDeadlockCheck: Board | null = null;

/**
 * 此刻在场（正在占屏）的弹层，`reportModal` 唯一维护；`state.modalOpen` 就是 `size > 0` 的缓存。
 *
 * 记账表留在模块级而没进 state：进 state 就等于把「每个弹层各一个布尔」也变成对外可见的真相，
 * 而调用方只需要那一个问题（「现在有没有弹层占屏」）。它与 `lastDeadlockCheck` 同一类：模块级、
 * 只由本模块的 action 写、整页寿命内只有一个 store 实例，所以两者不会漂开。
 */
const openModals = new Set<ModalId>();

// 「引导只做一次」这道判断**就在 `bootFromSave` 内部**，判的是 `isBootPlaceholder(dims)`
// （这条合同来回改过四轮，最后定死在这儿，别再往回加）：占位盘 → 完整引导；盘面活着 → 整条早退。
// 没有模块级布尔、没有 `force` 参数、没有测试专用导出，所以 `App` 直接调 `bootFromSave()` 就行，
// 不用自己加 `if`，而 StrictMode 的双跑（以及将来任何再调一次的路径）都天然安全：
// 玩家本轮改过的滑杆位置与打到一半的棋盘都不会被动到。
// 测试要复现「刷新一次」得先把 dims 摆回占位盘（刷新在真实浏览器里就是重新求值整个模块图，
// 那块 1×1×1 的占位盘自然回来了）—— `persist.test.ts` 的 `reloadForTest` 干的就是这件事。

/**
 * 存档 `settings` 的**唯一来源**：store 现在的这三项实时值。
 *
 * 传进来的必须是 `useGame.getState()` 那份实时快照 —— 这条函数存在的意义就是「没有人能从磁盘或
 * 默认值那儿拿到设置」：全仓两处落盘（`flushSettings` 与 `writeProgress`）的 settings 都出自它。
 * 改之前那两条各写各的（评审 I1）：
 * 结算那一刀搬的是磁盘那份（没存档就是 `DEFAULT_SAVE` 的 2.2），于是**新玩家第一次通关、一次滑杆
 * 都没碰，磁盘就被写成 2.2 = 滑杆上界**，此后每次开局都是最大间距，而第 2 关的 `lesson` 教的正是
 * 「把层间距拉大」；反过来，玩家把滑杆调到 1.1 之后通关，落盘的仍是他不要的那个值。
 * 判据很简单：**设置是玩家的现状，现状只在 store 里有一份。**
 *
 * `bloom` 取 `bloomPref` 不是 `bloomOn` —— 那一半的理由见下面那段表格（裁定 2），两条规则住在同一行代码里。
 */
function liveSettings(s: Pick<GameStore, "spread" | "tapMode" | "bloomPref">): SaveSettings {
  return { spread: s.spread, tapMode: s.tapMode, bloom: s.bloomPref };
}

/**
 * 把当前三项设置写回存档（进度一个字节都不动 —— 进度只走 `tick` 结算那两处）。
 *
 * ## 裁定 2 的落点：这条为什么**结构上**看不到自动降级
 *
 * `bloomOn`（生效值）有三个写入口，只有其中一个是自动的：
 *
 * | 谁写 `bloomOn` | 是谁的动作 | 写 `bloomPref` 吗 |
 * |---|---|---|
 * | `setBloom` | FPS 自动降级（`Effects.tsx` 里 `PerfProbe` 唯一的调用） | **不写** |
 * | `setBloomPref` | 玩家点控制面板的「泛光」 | 写 |
 * | `bootFromSave` | 开局，把存档里那一格读回来 | 写（读回来什么就写什么） |
 *
 * 而存档的 `settings.bloom` 在这条上只读 `bloomPref`，并且**只有 `liveSettings` 会产出存档的
 * settings**（`git grep -n "settings:" src/state/store.ts` 只命中它那一行）：两条落盘路径
 * （这里的 `flushSettings` 与结算的 `writeProgress`）都只能从它拿，谁都没有第二条把 `bloomOn`
 * 写进存档的路。降级唯一够得着的 action 是 `setBloom`，它连 `bloomPref` 都碰不到 ——
 * 所以「自动降下来的画质」进不了存档，慢机器的玩家刷新一次就把画质拿回来（然后该降再降，那是下一轮的事）。
 * `persist.test.ts` 里钉着两条：降级式的 `setBloom(false)` 之后落盘，存档里必须还是 `bloom: true`；
 * 玩家自己点的 `setBloomPref(false)` 则当场落盘。
 */
export function flushSettings(): void {
  persistSave({
    // 进度读磁盘（磁盘是进度侧权威，所以设置补写不可能把进度刷下去），设置一律取实时值。
    // 磁盘上还没有存档时也一样：`...loadSave()` 那份的 settings 是 `DEFAULT_SAVE` 的 2.2/默认，
    // 而下面这一行整个把它换掉，所以「第一次落盘」写的是玩家现在这三格，不是默认值（评审 I1）。
    ...loadSave(),
    settings: liveSettings(useGame.getState()),
  });
}

const EMPTY_BOARD = createEmpty({ w: 1, h: 1, d: 1, typeCount: 1 });
const randomSeed = (): number => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;

export const useGame = create<GameStore>()((set, get) => {
  /** 把一层的成果并进去（tally 与对外的 score 镜像保持同步） */
  const applyLayer = (layer: ClearLayer) => {
    const s = get();
    const level = levelById(s.levelId);
    const tally = tallyFrom([layer], s.tally, level.coef);
    set({ tally, score: tally.score });
  };

  /**
   * 结算落盘：读存档 → `applyResult` 并进去 → 写回，返回新的解锁数（调用方顺手写回 state，
   * 关卡表与「下一关」立刻看得见新解锁，不用刷新）。
   *
   * **进度并进磁盘那份，设置一律换成实时那份**（`liveSettings`，评审 I1）：磁盘那份的 settings 是
   * 「上一次落盘时的设置」或默认值，跟玩家此刻滑杆上的位置没有关系。以前这里直接把 `merged` 原样写回，
   * 于是结算这一刀会把设置**回滚**：没存档的新玩家第一次通关被写成 2.2（滑杆上界，第 2 关那节课就此作废），
   * 而把滑杆调到 1.1 再通关的玩家，如果 `pagehide` 那一刀没来（崩溃 / 系统杀进程），他的 1.1 就永久丢了。
   *
   * 只在 `tick` 的 won / lost 两处调 —— 一局一次，不是每帧。这条跑在 rAF 回调里，而 rAF 抛出的异常
   * 没有人接（后果是那一帧的渲染整个没了，不是弹一张错误卡），所以落盘每一环都得自己吞得下：
   * `loadSave` / `persistSave` 在 `save.ts` 里全段包 try，`applyResult` 是纯函数。
   */
  const writeProgress = (levelId: number, stars: number, score: number): number => {
    const merged = applyResult(loadSave(), levelId, stars, score);
    persistSave({ ...merged, settings: liveSettings(get()) });
    return merged.unlocked;
  };

  return {
    levelId: 1,
    dims: { w: 1, h: 1, d: 1, typeCount: 1 },
    board: EMPTY_BOARD,
    shown: EMPTY_BOARD,
    phase: "idle",
    phaseT: 0,
    status: "playing",
    stars: 0,
    score: 0,
    movesLeft: 0,
    tally: emptyTally(4),
    resolution: null,
    layerIndex: 0,
    previewCells: [],
    selected: null,
    hovered: null,
    depth: 0,
    hint: null,
    toast: null,
    clearedNow: [],
    chainShown: 0,
    combo: 0,
    fadeMap: new Map(),
    viewNonce: 0,
    idleMs: 0,
    // 这三项是「初始值」，不是「运行时的值」：真实开局由 `bootFromSave` 用存档里的设置覆写一遍，
    // 而且是在绘制之前（`App` 的 useLayoutEffect）。`spread` 取 1.35（spec §6 示例存档那一档），
    // 存档缺字段时 `save.ts` 的默认值是 2.2 —— 两者不同是有意的：无存档的新玩家先看 1.35 的紧凑立方体。
    spread: 1.35,
    targetSpread: 1.35,
    tapMode: false,
    bloomOn: true,
    bloomPref: true,
    unlocked: 1,
    modalOpen: false,

    rng: mulberry32(1),
    pendingTrial: null,
    pendingSwapCell: null,
    pendingShuffle: null,
    pendingRegen: false,

    bootFromSave: () => {
      // **唯一那道守卫，就在 action 内部**：占位盘 = 还没引导过 → 往下走完整引导；
      // 盘面活着 = 引导早做过了 → **一个字段都不改**地返回。于是 `App` 那边是无条件调用，
      // 而 StrictMode 的双跑（第二次跑时盘面已活，走的正是这条早退）天然安全：
      // 本轮改过的滑杆位置不会被打回存档值，打到一半的棋盘也不会被重开。
      if (!isBootPlaceholder(get().dims)) return;
      // loadSave 不会抛：没存储 / 存储抛错 / 内容垃圾，save.ts 一律还回一个合法 Save
      const save = loadSave();
      // spread 的两个默认值不一样，所以要分「存储里根本没有这个键」与「有键但读不出值」：
      // 前者用 store 自己的初始 1.35（新玩家第一眼看紧凑立方体，第 2 关才有「把层间距拉大」这一课可上），
      // 后者用净化器的兜底 2.2（=夹紧上界，被 brief 的测试字面量钉死，不能动）。判据是**键在不在**，
      // 不是 parseSave 给没给默认 —— 垃圾字符串也算「键存在」，所以走 2.2。详见 save.ts 的 hasSave。
      const stored = hasSave();
      // 再套一层 clampSpread 是便宜的那道保险：万一两边的夹紧区间哪天漂开了，坏的 spread 会直接
      // 改掉相机半径 R 与每帧 lerp 的目标（`Scene` / `GemField` 都订它），那比一次读盘贵得多。
      const spread = clampSpread(stored ? save.settings.spread : get().spread);
      set({
        // spread 与 targetSpread 必须一起写（`setSpread` 就是这一对），只写一个会让滑杆与画面从此对不上
        spread,
        targetSpread: spread,
        tapMode: save.settings.tapMode,
        // 初始画面按存档里的偏好走；此后 bloomOn 只可能被 FPS 降级单方面拨下去（见 setBloom）
        bloomPref: save.settings.bloom,
        bloomOn: save.settings.bloom,
        unlocked: save.unlocked, // parseSave 夹紧到 [1, LEVELS.length]，所以这一关一定 levelById 得到
      });
      // 按存档里那一关开局（`parseSave` 已把 unlocked 夹紧到 [1, LEVELS.length]，levelById 一定拿得到）。
      // 棋盘本身不进存档（spec §6 的 schema 里没有它）：刷新 = 同一关从头开始，分数与步数归零，
      // 但星级 / 最高分 / 解锁 / 设置都还在。
      get().startLevel(save.unlocked);
    },

    openLevel: (id) => {
      const g = get();
      if (!isUnlockedAt(g.unlocked, id)) {
        // 关卡表已经把没解锁的按钮 disabled 掉了，这条是给「别的入口递进来一个脏 id」兜底：
        // 一句 toast 换掉一次 levelById 的 RangeError（那种抛错要 Task 20 的 ErrorBoundary 才接得住）。
        g.setToast(id >= 1 && id <= LEVELS.length ? "这一关还没解锁" : "没有这一关");
        return;
      }
      g.startLevel(id);
    },

    startLevel: (id, seed) => {
      const level = levelById(id);
      const rng = mulberry32(seed ?? randomSeed());
      const board = createBoard(level, rng);
      lastDeadlockCheck = null;
      set({
        levelId: id,
        dims: { w: level.w, h: level.h, d: level.d, typeCount: level.typeCount },
        board,
        shown: board,
        phase: "idle",
        phaseT: 0,
        idleMs: 0,
        status: "playing",
        stars: 0,
        score: 0,
        movesLeft: level.moves,
        tally: emptyTally(level.typeCount),
        resolution: null,
        layerIndex: 0,
        previewCells: [],
        selected: null,
        hovered: null,
        depth: 0,
        hint: null,
        toast: null,
        clearedNow: [],
        chainShown: 0,
        combo: 0,
        // X-ray 淡出表也属于上一块盘：渲染层订阅它，留着就会让换关后的新盘继续暗着几格，
        // 直到下一次 pointermove 才被 Picker 覆写（Task 14 起每帧都写，看不见但错着）。
        fadeMap: new Map(),
        rng,
        pendingTrial: null,
        pendingSwapCell: null,
        pendingShuffle: null,
        pendingRegen: false,
      });
    },

    restart: () => get().startLevel(get().levelId),

    attemptSwap: (a, b) => {
      const s = get();
      if (!canAcceptBoardInput(s) || s.status !== "playing") return;
      if (s.board.special[a] !== LINE_NONE) {
        s.activateSpecial(a);
        return;
      }
      const swap = makeSwap(s.board, a, b);
      if (!swap) return;
      const trial = applySwap(s.board, swap);
      if (findMatches(trial).length === 0) {
        set({ phase: "swapback", phaseT: 0, shown: s.board, previewCells: [] });
        return;
      }
      set({
        phase: "swapping",
        phaseT: 0,
        shown: trial,
        pendingTrial: trial,
        pendingSwapCell: b,
        selected: null,
        hint: null,
      });
    },

    activateSpecial: (cell) => {
      const s = get();
      if (!canAcceptBoardInput(s) || s.status !== "playing") return;
      const cells = lineClearCells(s.board, cell);
      if (cells.length === 0) return;
      const resolution = resolveCells(s.board, cells, s.rng);
      if (resolution.layers.length === 0) return;
      const level = levelById(s.levelId);
      const tally = tallyFrom([resolution.layers[0]], s.tally, level.coef);
      set({
        phase: "resolving",
        phaseT: 0,
        idleMs: 0,
        layerIndex: 0,
        movesLeft: s.movesLeft - 1,
        resolution,
        shown: resolution.layers[0].boardAfter,
        clearedNow: resolution.layers[0].cleared,
        chainShown: 1,
        combo: 1,
        tally,
        score: tally.score,
        selected: null,
        hint: null,
      });
    },

    select: (i) => {
      const s = get();
      // 弹层占屏时棋盘连「被选中」都不许发生（Task 20 的第二道屏障，理由见 `canAcceptBoardInput`）。
      // 只挡这一条、不挡 `hover` / `setPreview` / `cycleDepth`：那三个是纯展示态，不改变任何一局的账。
      if (s.modalOpen) return;
      if (i !== null && i === s.selected) {
        s.cycleDepth();
        return;
      }
      set({ selected: i, depth: 0, previewCells: [] });
    },

    hover: (i) => set({ hovered: i }),

    cycleDepth: () => set({ depth: get().depth + 1 }),

    // 只归零游标：取消选中是 select(null) 的职责（那边 depth / selected / previewCells 一起清）
    resetDepth: () => set({ depth: 0 }),

    setPreview: (cells) => set({ previewCells: cells }),

    setFade: (fade) => set({ fadeMap: fade }),

    resetView: () => set({ viewNonce: get().viewNonce + 1 }),

    hintNow: () => set({ hint: findAnyMove(get().board)?.swap ?? null, idleMs: 0 }),

    // 只归零闲置计时：不清 hint（提示是提示，计时是计时）、不看 phase（连锁途中的活动同样要重新计时，
    // 而「阶段途中不许动 store」那条锁管的是棋盘输入，不是这个展示用的计时器）
    resetIdle: () => set({ idleMs: 0 }),

    reportModal: (id, open) => {
      if (open) openModals.add(id);
      else openModals.delete(id);
      const modalOpen = openModals.size > 0;
      // 打开那一刻就把闲置计时清零（关掉之后 6 秒重新起算）；关闭时不用补 —— 开着期间 `tick` 一直没加钱。
      set(modalOpen ? { modalOpen, idleMs: 0 } : { modalOpen });
    },

    // 这里不写盘：滑杆是 60Hz 的 input 事件。设置落盘的时机 = setTapMode / setBloomPref（点击级事件，
    // 当场写）+ 离开页面那次补写（`App.tsx` 的 mount effect 里注册 pagehide → `flushSettings`）。
    setSpread: (v) => set({ spread: clampSpread(v), targetSpread: clampSpread(v) }),

    setTapMode: (v) => {
      set({ tapMode: v });
      flushSettings();
    },

    // 只改生效值，**不落盘**：FPS 自动降级唯一能碰的就是这一条（裁定 2）
    setBloom: (v) => set({ bloomOn: v }),

    setBloomPref: (v) => {
      // 两个一起写：玩家点这一下是**决定**而不是建议，「只改生效值」那条语义到这儿为止
      set({ bloomPref: v, bloomOn: v });
      flushSettings();
    },

    setToast: (s) => set({ toast: s }),

    /** 每个 tick 最多推进一个阶段迁移：页签隐藏回来的巨款 delta 不会跨过整段连锁。 */
    tick: (dt) => {
      const s = get();
      const level = levelById(s.levelId);
      const phaseT = s.phaseT + dt;

      switch (s.phase) {
        case "idle": {
          if (s.status !== "playing") return;
          if (targetsMet(level.targets, s.tally)) {
            const stars = starsOf(true, s.movesLeft, level.moves, s.tally.score, level.threeStar);
            // 通关落盘：星级、最高分、解锁三样一起进存档（`applyResult` 只升不降）
            set({ status: "won", stars, unlocked: writeProgress(s.levelId, stars, s.tally.score) });
            return;
          }
          if (s.movesLeft <= 0) {
            // 输了也落盘，但只记最高分：stars 传 0 → 不写星级记录、不推进解锁（`applyResult` 那条）
            set({ status: "lost", stars: 0, unlocked: writeProgress(s.levelId, 0, s.tally.score) });
            return;
          }
          if (lastDeadlockCheck !== s.board) {
            lastDeadlockCheck = s.board;
            if (findAnyMove(s.board) === null) {
              const sh = shuffleTypes(s.board, s.rng);
              set({
                phase: "shuffling",
                phaseT: 0,
                idleMs: 0,
                toast: "棋盘重排",
                pendingShuffle: sh.regenerated ? s.board : sh.board,
                pendingRegen: sh.regenerated,
                shown: sh.regenerated ? s.board : sh.board,
              });
              return;
            }
          }
          // 弹层占屏期间冻结闲置计时（评审 I2）：目标卡不改 `status`，所以只有这一道判据挡得住
          // 「玩家在读课文，6 秒到点，提示在遮罩背后亮起来」。留一道 `!== 0` 的闸门而不是每帧写一遍：
          // `reportModal` 打开时已归零，这里只兜住「弹层打开前就攒了钱」那种进入方式（例如结算卡开着时
          // 上一轮的计时器还剩几秒），稳态下这个分支一个字节都不写。
          if (s.modalOpen) {
            if (s.idleMs !== 0) set({ idleMs: 0 });
            return;
          }
          set({ idleMs: s.idleMs + Math.min(dt, MAX_TICK_DT) });
          return;
        }

        case "swapping": {
          if (phaseT < PHASE_MS.swapping) {
            set({ phaseT });
            return;
          }
          const swapped = s.pendingTrial;
          const cell = s.pendingSwapCell;
          if (!swapped || cell === null) {
            set({ phase: "idle", phaseT: 0 });
            return;
          }
          const base = resolveBoard(swapped, s.rng);
          const resolution: Resolution = {
            ...base,
            board: maybeSpawnSpecial(base.board, base.layers[0], cell),
          };
          const tally = tallyFrom([resolution.layers[0]], s.tally, level.coef);
          set({
            board: swapped,
            resolution,
            movesLeft: s.movesLeft - 1,
            phase: "resolving",
            phaseT: 0,
            idleMs: 0,
            layerIndex: 0,
            shown: resolution.layers[0].boardAfter,
            clearedNow: resolution.layers[0].cleared,
            chainShown: 1,
            combo: 1,
            tally,
            score: tally.score,
            pendingTrial: null,
            pendingSwapCell: null,
          });
          return;
        }

        case "swapback": {
          if (phaseT < PHASE_MS.swapback) {
            set({ phaseT });
            return;
          }
          set({ phase: "idle", phaseT: 0, shown: s.board });
          return;
        }

        case "resolving": {
          const res = s.resolution;
          if (!res) {
            set({ phase: "idle", phaseT: 0 });
            return;
          }
          if (phaseT < LAYER_MS) {
            set({ phaseT });
            return;
          }
          const next = s.layerIndex + 1;
          if (next < res.layers.length) {
            set({
              layerIndex: next,
              phaseT: 0,
              shown: res.layers[next].boardAfter,
              clearedNow: res.layers[next].cleared,
              chainShown: next + 1,
              combo: next + 1,
            });
            applyLayer(res.layers[next]);
            return;
          }
          set({
            phase: "idle",
            phaseT: 0,
            idleMs: 0,
            board: res.board,
            shown: res.board,
            clearedNow: [],
            chainShown: 0,
            combo: 0,
          });
          return;
        }

        case "shuffling": {
          if (phaseT < PHASE_MS.shuffling) {
            set({ phaseT });
            return;
          }
          if (s.pendingRegen) {
            const board = createBoard(level, s.rng);
            lastDeadlockCheck = null;
            set({
              phase: "idle",
              phaseT: 0,
              idleMs: 0,
              toast: "棋盘重置",
              board,
              shown: board,
              pendingShuffle: null,
              pendingRegen: false,
            });
            return;
          }
          const board = s.pendingShuffle ?? s.board;
          lastDeadlockCheck = null;
          set({
            phase: "idle",
            phaseT: 0,
            idleMs: 0,
            board,
            shown: board,
            pendingShuffle: null,
          });
          return;
        }
      }
    },
  };
});
