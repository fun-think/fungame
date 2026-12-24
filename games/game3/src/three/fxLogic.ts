/**
 * 后处理降级与消除表现的**纯算式**（spec §8 的 消除表现 / 降级 两行，brief Step 1–2）。
 *
 * 为什么单列一个模块（同 `sceneFit.ts` / `cameraFraming.ts` 的理由）：这一堆是「画面上最难归因、
 * 却能在 node 里一行钉死」的算术 —— 连锁层数到底把光条提到多亮、闪光包络什么时候归零、粒子窗口
 * 到底给多少个、2 秒 FPS 均值算不算得出来、降级到底只不只在第一次触发。GLSL 之外的 JSX 与逐帧
 * 写入留在 `Effects.tsx` / `ClearFx.tsx`，那边不需要 WebGL 也验证不了这些数。
 *
 * 三条贯穿全模块的纪律：
 *
 * - **不进 React、不进 R3F**：这里没有任何 hook / `useFrame` / three 对象生命周期，所以能被
 *   `src/test/three/fxLogic.test.ts` 直接断言。唯一碰 three 的地方是颜色（`Color`），与
 *   `gemTargets.ts:6` 同一个先例。
 * - **非有限值一律按「什么都不做」处理**，不做「按 0 算」的乐观回落：`NaN` 进亮度就会让光条
 *   整层消失，`NaN` 进 FPS 均值就会每帧判一次降级（`gems.ts:42` 的 `clampFade` 是同一类防线）。
 * - **HDR 亮度是有意的，但 bloom 的门槛量的是「亮度」而不是「颜色分量」**：composer 的缓冲是 HalfFloat，
 *   而且场景渲进**渲染目标**时 three 根本不做色调映射（`three.module.js:7257-7265` 那一支只在
 *   `currentRenderTarget === null` 时才取 `renderer.toneMapping`；`:7295` 把目标的输出色空间定为
 *   工作色空间 = 线性、不夹到 [0,1]），所以 >1 的值会原样进缓冲。但 `luminanceThreshold 1.0` 拿来跟
 *   1.0 比的值是 `luminance(texel.rgb)`，门槛本身是 `mask = smoothstep(threshold, threshold + smoothing, l)`
 *   （`postprocessing/build/index.js:3486` 取 `l`、`:3490` 算 mask；`luminanceSmoothing` 用库默认 0.03，
 *   同文件 `:4128`，`Effects.tsx` 没有给第三个值），而 `luminance()` 就是 `dot(vec3(0.2126, 0.7152,
 *   0.0722), rgb)` —— REC709 加权和（`three.module.js:6104-6118` 的 `getLuminanceFunction`，系数来自
 *   工作色空间的 `luminanceCoefficients`：`three.core.js:6767-6771` → `:6819` → `:6808`）。
 *   **某个分量 >1 而亮度 ≤1 的颜色一点都不发光**：`#4fa8ff` 线性化后亮度只有 0.369，分量顶到 1 也没用。
 *   所以本模块把 FX 底色先归一到「亮度恰好 1」（`lightTintOf`）再乘增益，写进缓冲的亮度**就等于**
 *   那个增益 —— 「gain > 1 才发光」这一句对六种宝石色才是同一把尺子，连锁深浅差的直接就是过曝倍数。
 */
import { Color } from "three";
import { type Axis, type Board, CELL, posOf, size } from "../game/board";
import type { MatchLine } from "../game/match";
import { GEM_KINDS } from "./gems";

/* ------------------------------------------------------------------ 降级（spec §8 降级行） */

/** FPS 采样窗：连续 2 秒均值低于门槛才算卡（brief Step 1 的「累计 2 秒」）。 */
export const FPS_WINDOW_MS = 2000;
/** 门槛（brief Step 1）。均值**严格小于**它才降级，正好 40 不降。 */
export const FPS_TARGET = 40;
/**
 * 起步豁免：挂载后这么久之内的帧**根本不入窗**。首帧要编译着色器（bloom 的亮度金字塔 + SMAA 的
 * 边检测 +  vignette 是三次以上 program 链接），几百毫秒的编译帧混进窗口就是一记假阳性 ——
 * 玩家会看见「已自动降低画质」而机器其实快得很。
 */
export const FPS_WARMUP_MS = 1500;
/**
 * 停顿判据：与上一帧间隔超过它就**整窗作废**（不是丢掉这一条样本）。
 *
 * ## 为什么这个数是 5 秒而不是 250 毫秒（Task 20 修的就是这一格）
 *
 * 旧值 250ms 想挡的是「页签隐藏 → 回前台那一帧的巨款 `delta`」（fiber 的 `clock.getDelta()` 照实给，
 * `events-e51d7528.esm.js:17520`）。但**「一帧超过 250ms」与「机器跑在 4fps 以下」是同一件事**，
 * 于是这条判据把要救的那批机器一起挡掉了：均值低于门槛的前提是窗里攒够样本，而任何一根 >250ms 的帧
 * 都把刚攒的样本清零 —— 实测 3.3fps 起就**永远算不出均值**，降级在最需要它的机器上恰恰不触发
 * （`fps-reach.txt`：24/10/6/4fps 都出判决，3.3/2/1fps `mean=NEVER`）。
 * 判据要认的是**它真正想排除的东西**：一次停顿，而不是一个慢帧。所以
 *
 * - 页签往返由 `Effects.tsx` 的 `visibilitychange` 处理（藏起来的那一刻就把窗作废，DOM 只住在那边），
 *   外加采样点上那一句 `document.visibilityState`；
 * - 这里只留一根**远超任何可能帧长**的绝对上限：1fps 的帧是 1000ms，5000ms 是它的五倍，
 *   已经不是「一帧多久」而是「页面根本没在跑」（系统睡眠、调试器断点、`alert()` 卡住主线程 ——
 *   这几样都不保证发 `visibilitychange`）。
 *
 * 后果按老规矩留在测试里：`120/60/40/24/10/6/4/3/2/1` 每一档都必须出判决（`fxLogic.test.ts`
 * 那个「降级可达性」的 describe 逐档走真的 `createFpsWindow / pushFrame / windowMeanFps / shouldDegrade`），
 * 把常量改回 250 就会红。
 */
export const FPS_STALL_MS = 5000;
/** 环里总共至少几帧才许开口（样本太少时连「窗被连续覆盖」都谈不上）。 */
export const FPS_MIN_SAMPLES = 8;
/**
 * 窗内至少几帧才出均值。**必须是小的那一把**：「窗内 8 帧」等于 8 帧 / 2 秒 = 4fps 的采样下限，
 * 拿它当判据就又造出一台「慢到测不出来」的机器（与旧 `FPS_BAD_FRAME_MS` 同一类自相矛盾 ——
 * 那条把 4fps 以下全挡在外面，这一条把 3.6fps 以下全挡在外面）。窗已被**连续覆盖**（环里还有一条
 * 更老的样本落在窗外）时，3 个样本跨 2 秒就是货真价实的 2 秒均值，只是样本稀 —— 稀不是无效。
 */
export const FPS_MIN_VERDICT_SAMPLES = 3;
/**
 * 低帧率要**连续**维持多久才真降级（ms）。这条判据管的是「一次卡顿」与「机器跑不动」的区别。
 *
 * 一根落在窗里的长帧会把均值压低，但压低的时长是**算得出来的上界**（60fps 的机器、帧长 16.7ms）：
 * 停顿 G 落进 2 秒窗里那一刻起，窗内样本数变成 `(FPS_WINDOW_MS − G)/16.7`，均值
 * `(样本数 − 1)/2` 掉到 40 以下要求 G > ≈664ms；而停顿一旦走出窗口（`t > 停顿起点 + FPS_WINDOW_MS`）
 * 均值立刻回 60。所以凹陷最长 = `FPS_WINDOW_MS − G < 1336ms`（G 刚过 664ms 那一刻取到的最坏情况），
 * 停顿长过一整窗（> 2 秒）反而根本不凹陷 —— 窗跨不住它，均值算的是停顿之后那一段。
 * 2500ms 是那个上界的 1.9 倍：任何**单次**停顿跨不过去，而真跑不动的机器每一帧都低，一跨就过。
 * 代价是真降级晚 2.5 秒落地（60fps 机器最早 ≈6 秒、1fps 的机器 ≈12 秒），换来的是
 * 「一次 GC 不会永久没收这一局的 bloom」——`markDegraded()` 是一次性的，误判没有回头路。
 */
export const FPS_CONFIRM_MS = 2500;
/** 环形缓冲的槽位数：60fps 下约 17 秒，够 2 秒窗用八倍富余。只分配一次。 */
export const FPS_SLOTS = 1024;

export interface FpsWindow {
  /** 最近 N 帧的到达时刻（ms，单调递增），环形覆写 */
  times: Float64Array;
  /** 下一个要写的槽位 */
  head: number;
  /** 环里有效样本数（未满时 < times.length） */
  count: number;
}

export function createFpsWindow(slots: number = FPS_SLOTS): FpsWindow {
  return { times: new Float64Array(Math.max(2, Math.floor(slots))), head: 0, count: 0 };
}

/** 环形缓冲里最新那一帧的时刻（空窗给 NaN）。 */
function newest(w: FpsWindow): number {
  if (w.count === 0) return Number.NaN;
  const n = w.times.length;
  return w.times[(w.head - 1 + n) % n];
}

/** 环里第 k 新（k = 0 即最新）那一帧的时刻。 */
function ageOf(w: FpsWindow, k: number): number {
  const n = w.times.length;
  return w.times[(w.head - 1 - k + 2 * n) % n];
}

/** 清空窗口（只保留刚到的这一帧之前的状态 = 什么都没有）。 */
export function resetFpsWindow(w: FpsWindow): void {
  w.head = 0;
  w.count = 0;
}

/**
 * 记一帧。返回 `false` 只有一种意思：**这个时刻本身不可用**（NaN / Infinity），一个字节都没写。
 *
 * 停顿那一帧（`FPS_STALL_MS`，见那格常量的注释：远超任何可能的帧长）走的是另一条路：整窗作废、
 * **但这一帧照样收下**并当作新起点（不然下一次 `now` 又要跟一个不存在的时刻比），函数照常返回 `true`。
 * 调用方不需要为它写分支 —— 作废之后环里只有一帧，`windowMeanFps` 必然回 `null`，判定自然就停着。
 */
export function pushFrame(w: FpsWindow, nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false; // 拿不到时钟就什么都别记，别把 NaN 种进环里
  if (w.count > 0 && nowMs - newest(w) > FPS_STALL_MS) resetFpsWindow(w);
  w.times[w.head] = nowMs;
  w.head = (w.head + 1) % w.times.length;
  if (w.count < w.times.length) w.count++;
  return true;
}

/**
 * 窗内均值 FPS。`null` = **还不许判定**，三种情况：环里总共不足 `FPS_MIN_SAMPLES` 帧；窗口尚未被连续
 * 覆盖（环里最老的一帧仍在窗内 → 窗的前面那段没有任何样本可代表）或窗内不足
 * `FPS_MIN_VERDICT_SAMPLES` 帧；算术退化（跨度为 0）。
 *
 * 判据 `taken < w.count` 就是「窗口已被连续覆盖」：还有一个更老的样本掉在窗外，说明这 2 秒从头到尾
 * 都在采样。这条同时顶替了「等窗满」的计时器 —— 于是**最快**的可能判定时刻是
 * `FPS_WARMUP_MS + FPS_WINDOW_MS`（≈3.5 s，60fps 那种机器），比只卡一个计时器更严。
 * 慢机器由 `FPS_MIN_SAMPLES`（环内总数）那条决定何时开口：1fps 时是豁免期满后再攒 8 帧 ≈ 挂载后 9 秒。
 *
 * 均值是 `(taken - 1) × 1000 / span`，分母永远是**墙钟差**：帧流平稳时 `span` 夹在
 * `[windowMs, windowMs + 一根帧长)`；帧流里有个跨不过窗的大空档（停顿 > 一整窗）时，`while` 会在空档
 * 前面停下，窗于是**缩到空档之后那一段**，算出的是那一段自己的真实速率 —— 不是「两秒除以两秒」。
 * 这两条合起来就是 `FPS_CONFIRM_MS` 那笔账的依据。
 */
export function windowMeanFps(w: FpsWindow, windowMs: number = FPS_WINDOW_MS): number | null {
  if (w.count < FPS_MIN_SAMPLES) return null;
  const last = newest(w);
  let taken = 0;
  while (taken < w.count && last - ageOf(w, taken) <= windowMs) taken++;
  if (taken >= w.count || taken < FPS_MIN_VERDICT_SAMPLES) return null;
  const span = last - ageOf(w, taken - 1);
  if (!(span > 0)) return null;
  return ((taken - 1) * 1000) / span;
}

/** 起步豁免是否已过（`nowMs` 与 `mountedAtMs` 同源，同一个 `performance.now()`）。 */
export function isWarmupDone(nowMs: number, mountedAtMs: number): boolean {
  if (!Number.isFinite(nowMs) || !Number.isFinite(mountedAtMs)) return false;
  return nowMs - mountedAtMs >= FPS_WARMUP_MS;
}

/** 是否该降级：均值算得出来、真的低于门槛、而且以前没降过。 */
export function shouldDegrade(meanFps: number | null, alreadyDegraded: boolean): boolean {
  if (alreadyDegraded) return false;
  return meanFps !== null && meanFps < FPS_TARGET;
}

/**
 * 降级标志。**整个页面生命周期内只会翻转一次**，因此它是模块级而不是组件 state：
 * 换关 / ErrorBoundary 重挂 / React 严格模式的双挂载都不该把它洗掉，而刷新页面自然归零。
 * 这里只存布尔值本身：写它的是 `Effects.tsx` 的 FPS 探针（`markDegraded()`），读它的只有
 * `ClearFx.tsx` 换层那一次（作为第三个参数交给 `fxPlan`）。**粒子上限的唯一出口是 `fxPlan(...).cap`**
 * （spec §8 降级行：粒子上限减半），本模块**故意不再**另开一个「读标志返回上限」的入口 ——
 * 两条路给出同一个数只是巧合，改档时只改得动其中一条才是坑（这里曾经有过那么一个死函数，Task 18
 * 评审的 I2 就是它：改它全测试照绿、画面一点不变）。
 */
let degraded = false;

export function isDegraded(): boolean {
  return degraded;
}

/** 置位并回答「这次是不是第一次」。第二次起一律 `false`，调用方据此不再写 toast。 */
export function markDegraded(): boolean {
  if (degraded) return false;
  degraded = true;
  return true;
}

/* ------------------------------------------------------------------ 探针状态机（`Effects.tsx` 唯一用到的那一层） */

/**
 * 探针要存的东西就三样，全在这里而不是散在组件的 ref 里：**「什么时候该降级」这件事整块必须是纯的**，
 * 才能在 node 里逐档走一遍（`fxLogic.test.ts` 那个「降级可达性」的 describe）。组件那边只留
 * 「每帧取一个时刻 + 页签可见性」这两件必须碰 DOM 的事（`document` 因此进不了本模块）。
 */
export interface PerfWatch {
  /** 帧时刻的环形缓冲 */
  win: FpsWindow;
  /** 起步豁免的起点 = 真的开始出帧那一刻（NaN = 还没收到任何一帧）。不按模块加载算，也不随暂停重置。 */
  mountedAt: number;
  /** 这一段「连续低于门槛」的起点（`null` = 此刻不在低帧率里，`FPS_CONFIRM_MS` 那条判据用） */
  belowSince: number | null;
}

export function createPerfWatch(slots: number = FPS_SLOTS): PerfWatch {
  return { win: createFpsWindow(slots), mountedAt: Number.NaN, belowSince: null };
}

/**
 * 页签被藏起来（或任何「这一刻不再代表机器快慢」的暂停）时调用：帧窗与低帧率连续段**一起**作废。
 *
 * 两个都要作废才闭环：只丢窗，回前台攒满 2 秒后 `belowSince` 还是停顿前那一刻，等于「停顿前的那半秒
 * + 停顿后的这两秒」连着数满 `FPS_CONFIRM_MS` 就降级；`mountedAt` 留着 —— 起步豁免是给首帧链接
 * 着色器的那一次性的豁免，切回来不该再享一次（再享一次就等于每次回前台都白送 1.5 秒的免检期）。
 */
export function invalidatePerfWatch(w: PerfWatch): void {
  resetFpsWindow(w.win);
  w.belowSince = null;
}

/**
 * 记一帧并回答**「此刻降级吗」**：起步豁免已过 → 窗被连续覆盖 → 均值算得出且严格低于 `FPS_TARGET`
 * → 而且这样的一帧已连续 `FPS_CONFIRM_MS`。任何一条不满足都把连续段归零（低一段、歇一口气、再低一段
 * = 不算连续，与 `markDegraded()` 的一次性语义无关，那是另一层）。
 *
 * 「此刻不降级」和「不许判定」在这条上不是一回事，但对调用方是同一个 `false`：调用方只做一件事。
 */
export function watchFrame(w: PerfWatch, nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false; // 坏时钟：一个字节都不写（`pushFrame` 里还有同一道闸，这里是早退）
  if (!Number.isFinite(w.mountedAt)) w.mountedAt = nowMs;
  if (!isWarmupDone(nowMs, w.mountedAt)) return false;
  if (!pushFrame(w.win, nowMs)) return false;
  if (!shouldDegrade(windowMeanFps(w.win), false)) {
    w.belowSince = null;
    return false;
  }
  if (w.belowSince === null) w.belowSince = nowMs;
  return nowMs - w.belowSince >= FPS_CONFIRM_MS;
}

/* ------------------------------------------------------------------ 光条 */

/**
 * 光条实例容量。**一个** `InstancedMesh` 按这个容量一次建好，每层只改 `count` 与就地改写
 * 矩阵 / 颜色 —— 换层绝不再重建几何体（brief 的「长度变化不重建资源」，同 `Markers.tsx:25-26`）。
 * 一层同时成线的条数上限远小于它（7×7×6 一整层里常见是 1–4 条），超出部分按枚举顺序丢弃，
 * 剩下的条子与照常播的粒子仍然说得出「这一层炸了」。
 */
export const BAR_CAPACITY = 48;
/** 光条寿命 = 240 ms，正好是 spec §7.4 里 `[clear 240ms]` 那一相。 */
export const BAR_LIFE_MS = 240;
/** 光条截面边长（世界单位）。**不**随 spread 放大：拉大开的是格间距，不是光条的粗细。 */
export const BAR_THICKNESS = 0.16;
/** 光条两端各留的余量（世界单位，不随 spread 放大）：让光条盖过线端的宝石一点点。 */
export const BAR_END_PAD = 0.3;
/**
 * 第 1 层的**亮度**（REC709 相对亮度，不是分量倍数 —— 底色已经被 `lightTintOf` 归一到亮度 1）。
 *
 * 刻意压在 bloom 门槛 1.0 **之下**：连抖动的峰值 `0.85 × (1 + BAR_SHIMMER) = 0.952` 都还在
 * `smoothstep(1.0, 1.03, l)` 的下沿以外，所以普通消除（第 1 层，占绝大多数）是一条**干净的亮带**，
 * 不参与辉光；发光从第 2 层开始，正好把 spec §8「连锁层数越高闪光越强」表达成「连锁才发光」。
 */
export const BAR_BASE_GAIN = 0.85;
/**
 * 每加深一层连锁的亮度增量（spec §8：连锁层数越高闪光越强）。
 * 第 2 层就是 1.30 —— 连抖动谷值 `1.30 × (1 - BAR_SHIMMER) = 1.144` 都在门槛之上，
 * 于是「第 2 层起稳定发光」不依赖相位；再往上是纯粹的过曝倍数差（3:1.75、4:2.20、5:2.65）。
 */
export const BAR_CHAIN_STEP = 0.45;
/** 亮度上限：第 5 层封顶（2.65，抖动峰值 2.97），再深的连锁不许继续加亮（否则高连锁会糊成一片白）。 */
export const BAR_GAIN_MAX = 2.65;
/** 亮度抖动幅度（±12%，作用在亮度上：底色亮度是 1）。`prefers-reduced-motion` 下由 `fxPlan` 关掉。 */
export const BAR_SHIMMER = 0.12;
/** 起振时长：闪光不是瞬间蹦到最亮，40 ms 的上升沿，省掉「刺眼」那一下（brief Step 3）。 */
export const FLASH_ATTACK_MS = 40;
/** 衰减指数：>1 → 前段亮得久一点，尾巴收得干脆。 */
export const FLASH_DECAY_EXP = 1.7;

/** 轴向 ↔ 下标，**顺序与 `game/board.ts:12` 的 `LINE_AXIS` 一致**：`BarPlan.axes` 存下标，渲染侧用它取回 `Axis`。 */
export const AXES: readonly Axis[] = ["x", "y", "z"];

/** 轴向 → 下标（`Axis` 只有三值，写死顺序，不做运行时查表）。 */
export function axisIndex(axis: Axis): number {
  return axis === "x" ? 0 : axis === "y" ? 1 : 2;
}

/**
 * 连锁层号 → **亮度**（REC709 相对亮度）：乘在 `lightTintOf` 那个亮度为 1 的底色上，所以返回值
 * 本身就是写进缓冲的亮度，`> 1.0` 才是 bloom 眼里的「过曝」。第 1 层 0.85（不过线）、
 * 第 2 层 1.30 起过线、第 5 层 2.65 封顶。
 * 层号是 1-based（`resolve.ts:11`），但 store 之外的调用方可能给 0 / 负数 /
 * NaN（换关那一帧读到刚归零的 `chainShown`），一律按第 1 层算，**不许**把亮度乘成 0 或 NaN。
 */
export function barGain(chain: number): number {
  const c = Number.isFinite(chain) ? Math.max(1, Math.floor(chain)) : 1;
  return Math.min(BAR_GAIN_MAX, BAR_BASE_GAIN + (c - 1) * BAR_CHAIN_STEP);
}

/**
 * 闪光包络：`[0, 1]`，`age < 0` / `age >= life` / 非有限值都是 0。
 * 前 `FLASH_ATTACK_MS` 线性起振，其后按 `FLASH_DECAY_EXP` 幂衰减到 0。
 *
 * 三条不变量对任何寿命都成立（调用方靠它们不必为边界写特判）：**起点 0、终点 0、峰值 1**。
 * 寿命短到连上升沿都装不下时（`life <= FLASH_ATTACK_MS`，主路径在那儿会除以 0）退化成对称三角：
 * 前半起振后半衰减，两头仍是 0、中间仍是 1 —— 而不是「开局直接最亮」那种会闪一下眼的形状。
 */
export function flashEnvelope(ageMs: number, lifeMs: number): number {
  if (!Number.isFinite(ageMs) || !Number.isFinite(lifeMs)) return 0;
  if (!(ageMs >= 0) || ageMs >= lifeMs || lifeMs <= 0) return 0;
  if (lifeMs <= FLASH_ATTACK_MS) {
    const half = lifeMs * 0.5;
    return ageMs < half ? ageMs / half : 1 - (ageMs - half) / half;
  }
  if (ageMs < FLASH_ATTACK_MS) return ageMs / FLASH_ATTACK_MS;
  const rest = (lifeMs - ageMs) / (lifeMs - FLASH_ATTACK_MS);
  return Math.pow(rest, FLASH_DECAY_EXP);
}

/**
 * 亮度抖动（「闪烁」）：`enabled` 为假时**原样返回 gain**，一个乘法都不多 —— 这条就是
 * `prefers-reduced-motion` 的那半个合同（spec §8 降级行：抖动关掉，必要位移保留）。
 * 位置永远不动：光条只有亮度在变，所以减少动效时它仍然完整可读。
 * 抖动乘的就是亮度本身，因此它也轻微调制辉光能量 —— 峰值 `gain × (1 + BAR_SHIMMER)` 是
 * 「第 1 层不发光」那条合同的最坏情况（测试钉的正是这个峰值，不是标称值）。
 */
export function barShimmer(gain: number, phase: number, enabled: boolean): number {
  if (!enabled) return gain;
  if (!Number.isFinite(phase)) return gain;
  return gain * (1 + BAR_SHIMMER * Math.sin(phase));
}

/**
 * 一条成线的光条写进 `out`（从 `at` 起 3 个 float 的世界缩放）：沿轴 = 长度，另外两轴 = 截面。
 * `extent` 由 `barAxisExtent` 按当前层间距算好传进来（长度必须跟着 spread 走，否则拉大层间距后
 * 光条盖不满那条线）。
 */
export function writeBarScale(axis: Axis, extent: number, out: Float32Array, at: number): void {
  const a = axisIndex(axis);
  for (let i = 0; i < 3; i++) out[at + i] = i === a ? extent : BAR_THICKNESS;
}

/** 沿轴长度：`线长 × 层间距 + 两端余量`。坏输入（负数 / NaN）退化成余量本身，不会给出负缩放。 */
export function barAxisExtent(cells: number, spread: number): number {
  const n = Number.isFinite(cells) && cells > 0 ? cells : 0;
  const sp = Number.isFinite(spread) && spread > 0 ? spread : 0;
  return n * sp + BAR_END_PAD;
}

export interface BarPlan {
  /** count*3：中心的**单位**坐标（`posOf(..., CELL)`，乘当前 spread 才得世界坐标，同 Markers 的约定） */
  centers: Float32Array;
  /** count：沿轴的格数（喂 `barAxisExtent`） */
  lengths: Float32Array;
  /** count：轴向（0=x 1=y 2=z） */
  axes: Uint8Array;
  /** count：该线的宝石类型；越界或未知 → -1（渲染侧回落到白色） */
  types: Int16Array;
  count: number;
}

/**
 * 「这一层要闪哪几条、各自沿哪根轴」—— 轴向**只来自** `MatchLine.axis`（`match.ts:4`），
 * 不是从两个端点做差猜的：T/L 形里两条线共用一个交点，只有规则层知道每条线的真正走向。
 *
 * 中心取**首末格的中点**（线是同一轴上连续的格，中点即线心），寿命期内不随内容变，
 * 所以 `shown` 已经是 `boardAfter`（宝石已塌落）也画得对：几何只依赖 `w/h/d`。
 * 越界格号（换关那一帧拿着旧盘的格）直接丢，不描到体积外面（同 `Markers.tsx:126-148`）。
 *
 * 只在**换层那一帧**调用（事件频率），因此这里新配的数组不参与逐帧分配。
 */
export function planBars(b: Board, lines: readonly MatchLine[] | undefined, max: number): BarPlan {
  const cap = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 0;
  const n = lines === undefined ? 0 : Math.min(lines.length, cap);
  const centers = new Float32Array(n * 3);
  const lengths = new Float32Array(n);
  const axes = new Uint8Array(n);
  const types = new Int16Array(n);
  if (lines === undefined) return { centers, lengths, axes, types, count: 0 };
  const total = size(b);
  let k = 0;
  for (let i = 0; i < lines.length && k < n; i++) {
    const line = lines[i];
    const cells = line.cells;
    if (cells.length === 0) continue;
    const a = cells[0];
    const z = cells[cells.length - 1];
    if (!(a >= 0 && a < total) || !(z >= 0 && z < total)) continue;
    const pa = posOf(b, a, CELL);
    const pz = posOf(b, z, CELL);
    centers[k * 3] = (pa[0] + pz[0]) * 0.5;
    centers[k * 3 + 1] = (pa[1] + pz[1]) * 0.5;
    centers[k * 3 + 2] = (pa[2] + pz[2]) * 0.5;
    lengths[k] = cells.length;
    axes[k] = axisIndex(line.axis);
    types[k] = line.type >= 0 && line.type < GEM_KINDS.length ? line.type : -1;
    k++;
  }
  return { centers, lengths, axes, types, count: k };
}

/* ------------------------------------------------------------------ 碎片粒子 */

/** 粒子上限（brief Step 2：240，降级后 120）。缓冲按这个值一次分配，之后只就地改写。 */
export const PARTICLE_CAP = 240;
export const PARTICLE_CAP_DEGRADED = 120;
/**
 * 粒子寿命 420 ms —— **必须短于 `LAYER_MS`（540）**：粒子缓冲是每层重置的（brief Step 2），
 * 活得比一层还长的碎片会在下一层炸开的瞬间被硬切掉，看起来像闪断。
 */
export const PARTICLE_LIFE_MS = 420;
/** 每消除一格给几片碎片（连锁更深时在此基础上加，见 `particleCount`）。 */
export const PARTICLES_PER_CELL = 6;
/** 碎片重力（世界单位/s²）。只是让碎片往下坠一点，不是模拟真实落体。 */
export const PARTICLE_GRAVITY = 3.2;
/** 碎片初速度区间（世界单位/s）。 */
export const PARTICLE_SPEED_MIN = 1.2;
export const PARTICLE_SPEED_MAX = 3.4;
/**
 * 单片碎片出生那一刻的**亮度**（REC709，底色同样来自 `lightTintOf`）。
 * 下限 1.1 > 1.0 ⇒ 六种宝石色的碎片**出生就发光**；`particleFade` 是平方衰减，半衰期（210 ms）时
 * 亮度只剩 0.275–0.475，于是尾巴是「冷却下来的暗火星」而不是整颗都在闪，连锁观感有主次。
 */
export const PARTICLE_GAIN_MIN = 1.1;
export const PARTICLE_GAIN_MAX = 1.9;

/**
 * 本层碎片数：`格数 × (每格基础片数 + 连锁加深)`，再夹进上限。
 * 坏输入（NaN / 负数 / 上限 0）一律 0 —— 宁可不炸，也不要往缓冲里写 NaN。
 */
export function particleCount(clearedCount: number, chain: number, cap: number): number {
  if (!Number.isFinite(clearedCount) || !Number.isFinite(chain) || !Number.isFinite(cap)) return 0;
  const cells = Math.max(0, Math.floor(clearedCount));
  const per = PARTICLES_PER_CELL + Math.max(0, Math.floor(chain) - 1);
  return Math.min(Math.max(0, Math.floor(cap)), cells * per);
}

/**
 * 一层的碎片状态。**一次分配、逐层就地覆写**：`base` / `vel` / `color` 的长度恒为容量，
 * 换层只改 `count` 与数组内容，`Points` 的两个 attribute 缓冲自始至终是同一份（brief Step 2）。
 * 三张表就够：位置是 `base + vel·t` 的解析式（`writeBurst`），所以**不需要**「上一帧位置」那第四张。
 */
export interface Burst {
  cap: number;
  /** cap*3：t=0 时的世界坐标（炸开那一刻按当时的层间距定标，之后不再跟 spread 走） */
  base: Float32Array;
  /** cap*3：初速度（世界单位/s） */
  vel: Float32Array;
  /** cap*3：亮度为 1 的底色 × 每片的亮度增益（出生即 `PARTICLE_GAIN_MIN..MAX`）。淡出就是把这里乘暗 */
  color: Float32Array;
  count: number;
}

export function createBurst(cap: number = PARTICLE_CAP): Burst {
  const c = Math.max(0, Math.floor(cap));
  return {
    cap: c,
    base: new Float32Array(c * 3),
    vel: new Float32Array(c * 3),
    color: new Float32Array(c * 3),
    count: 0,
  };
}

/**
 * REC709 亮度权重，与 shader 里 `luminance()` 用的那三个数**逐字相同**：three 生成 `<common>` 时把
 * `luminance()` 写成 `dot(weights, rgb)`（`three.module.js:6104-6118` `getLuminanceFunction`），
 * weights 取自工作色空间的 `luminanceCoefficients`（`three.core.js:6767-6771` → `:6819` →
 * `REC709_LUMINANCE_COEFFICIENTS`，同文件 `:6808`）。三个数之和正好是 1，所以纯白的亮度就是 1。
 * 只在模块内用：门槛比的、本模块「亮度」二字指的**永远**是这个式子，不是最大分量。
 */
const REC709_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;

/** 线性 RGB → REC709 相对亮度。非有限输入按 0 处理（宁可什么都不亮，也不要让 NaN 进颜色缓冲）。 */
function rec709Luma(r: number, g: number, b: number): number {
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return 0;
  return REC709_WEIGHTS[0] * r + REC709_WEIGHTS[1] * g + REC709_WEIGHTS[2] * b;
}

/**
 * 就地把这个颜色的亮度归一到 1（只除一个标量，色相与三分量比例一动不动）。
 * 亮度为 0 或非有限时**原样返回**：色板被改成纯黑之类只是不够亮，而除出来的 `Infinity` 会把 NaN
 * 一路写进 `instanceColor`，那一整批光条就没了。
 */
function normalizeLuma(c: Color): Color {
  const l = rec709Luma(c.r, c.g, c.b);
  return l > 0 && Number.isFinite(l) ? c.multiplyScalar(1 / l) : c;
}

/**
 * FX 用的底色：宝石色（工作色空间 = 线性）**归一到亮度 1** 之后存着，一次算好，逐帧只乘标量。
 * 归一是为了让「增益」只剩一种含义 —— `gain` 就是写进缓冲的**亮度**，不再是「某个分量的倍数」，
 * 于是 `luminanceThreshold 1.0` 面前六种宝石色是平等的（`#4fa8ff` 原始亮度 0.369、`#ffc94f` 0.636，
 * 共用一个分量倍数的话前者永远够不着门槛，见文件头那条纪律）。
 */
const LIGHT_TINT: readonly Color[] = GEM_KINDS.map((k) => normalizeLuma(new Color(k.hex)));
/** 类型越界的回落：纯白，宁可亮也不要黑。纯白的 REC709 亮度天然是 1，同一条不变量。 */
const LIGHT_FALLBACK = new Color("#ffffff");
/**
 * `seedBurst` 取色用的临时量：每层一次（事件频率），但没必要为此每次 new —— 回调不重入，
 * 模块级即可（同 `GemInstances.tsx:45-51` 那块 `MAT/POS/SCL/COL` 的纪律）。
 */
const SEED_COLOR = new Color();

/**
 * 把类型号对应的 FX 底色写进 `out`：**亮度恰为 1** 的线性色，色相与该种宝石一致，未乘任何增益。
 * 光条（`ClearFx.tsx`）与碎片（`seedBurst`）两条路径都从这里取色，之后只乘标量，
 * 所以「乘完之后的亮度 = 那个标量」对六种颜色同时成立。
 */
export function lightTintOf(type: number, out: Color): Color {
  const src = type >= 0 && type < LIGHT_TINT.length ? LIGHT_TINT[type] : LIGHT_FALLBACK;
  return out.copy(src);
}

/**
 * 铺一层的碎片：`cells` 逐个轮转当出生格，`types` 给颜色（缺项或越界 → 白）。
 * 随机数**由调用方注入**（`rnd`）—— 本模块因此是纯的，测试里传一个已知序列就能逐字钉死输出，
 * 生产里传 `mulberry32` 实例（`game/rng.ts`，纯函数，不碰渲染层禁读的那些 store 字段）。
 *
 * `cap` 是**这一层的配额**（`fxPlan.cap`：240，降级后 120），与 `out.cap`（缓冲容量，恒为 240）
 * 是两回事，两者取小 —— 配额永远大不过缓冲，写不越界，而降级不需要换缓冲。
 */
export function seedBurst(
  out: Burst,
  b: Board,
  cells: readonly number[],
  types: readonly number[] | undefined,
  chain: number,
  spread: number,
  rnd: () => number,
  cap: number,
): void {
  const want = particleCount(cells.length, chain, Math.min(out.cap, cap));
  out.count = want;
  if (want === 0) return;
  const total = size(b);
  const scratch = SEED_COLOR;
  for (let i = 0; i < want; i++) {
    // 出生格：按 i 轮转，保证每个消除格都有碎片，而不是全挤在第一格上
    const cell = cells[i % cells.length];
    const p = cell >= 0 && cell < total ? posOf(b, cell, CELL) : null;
    const o = i * 3;
    const sp = Number.isFinite(spread) ? spread : 1;
    if (p === null) {
      // 越界格号只可能来自「换关那一帧拿着旧盘的格」。这里落回**体积中心**而不是 NaN：
      // 位置缓冲里的 NaN 会污染整张 Points 的包围球并把一整串片全丢掉，而落在中心只是位置不太对。
      out.base[o] = 0;
      out.base[o + 1] = 0;
      out.base[o + 2] = 0;
    } else {
      out.base[o] = p[0] * sp;
      out.base[o + 1] = p[1] * sp;
      out.base[o + 2] = p[2] * sp;
    }
    // 方向：球面均匀（z = 2u-1，r = √(1-z²)，φ = 2πv）。不做「只有水平方向」那种偷懒分布，
    // 否则从正上方看体积时碎片会糊成一个圆盘。
    const u = clampUnit(rnd());
    const v = clampUnit(rnd());
    const w = clampUnit(rnd());
    const zz = u * 2 - 1;
    const rr = Math.sqrt(Math.max(0, 1 - zz * zz));
    const phi = Math.PI * 2 * v;
    const speed = PARTICLE_SPEED_MIN + (PARTICLE_SPEED_MAX - PARTICLE_SPEED_MIN) * w;
    out.vel[o] = Math.cos(phi) * rr * speed;
    out.vel[o + 1] = zz * speed;
    out.vel[o + 2] = Math.sin(phi) * rr * speed;
    const gain = PARTICLE_GAIN_MIN + (PARTICLE_GAIN_MAX - PARTICLE_GAIN_MIN) * clampUnit(rnd());
    // 底色亮度是 1 ⇒ 下面三行乘完，这片碎片的亮度就是这个 gain（与色相无关）
    lightTintOf(types !== undefined ? cellsTypeAt(types, i % cells.length) : -1, scratch);
    out.color[o] = scratch.r * gain;
    out.color[o + 1] = scratch.g * gain;
    out.color[o + 2] = scratch.b * gain;
  }
}

/** `types` 与 `cleared` 一一对齐（`resolve.ts:16`），越界项按「不知道类型」处理。 */
function cellsTypeAt(types: readonly number[], i: number): number {
  return i < types.length ? types[i] : -1;
}

function clampUnit(u: number): number {
  return Number.isFinite(u) ? Math.min(1, Math.max(0, u)) : 0;
}

/** 碎片淡出：1 → 0 的幂衰减；越界与非有限值都是 0（该看不见就是看不见）。 */
export function particleFade(ageMs: number, lifeMs: number): number {
  if (!Number.isFinite(ageMs) || !Number.isFinite(lifeMs)) return 0;
  if (!(ageMs >= 0) || ageMs >= lifeMs || lifeMs <= 0) return 0;
  const rest = 1 - ageMs / lifeMs;
  return rest * rest;
}

/**
 * 把碎片写到「age 时刻」该在的位置与亮度（解析积分，**不保存上一帧状态**）：
 * `p = base + vel·t + ½·g·t²`（重力只作用在 Y），亮度 = `color × particleFade`。
 *
 * 解析而不是逐帧累加，是因为逐帧积分要额外一份「当前位置」缓冲、且 `dt` 一大（掉帧、切回前台）
 * 就会把碎片甩出画面；解析式对同一个 `age` 永远给同一个答案，重挂/暂停/换关都不需要「对齐时间轴」。
 *
 * `pos` / `col` 直接就是 `Points` 那两个 attribute 的底层数组 —— 写完调用方只置 `needsUpdate`。
 */
export function writeBurst(
  pos: Float32Array,
  col: Float32Array,
  burst: Burst,
  ageMs: number,
  lifeMs: number,
): number {
  const fade = particleFade(ageMs, lifeMs);
  const t = Number.isFinite(ageMs) && ageMs > 0 ? ageMs / 1000 : 0;
  const half = 0.5 * PARTICLE_GRAVITY * t * t;
  const n = Math.min(burst.count, Math.floor(pos.length / 3), Math.floor(col.length / 3));
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    pos[o] = burst.base[o] + burst.vel[o] * t;
    pos[o + 1] = burst.base[o + 1] + burst.vel[o + 1] * t - half;
    pos[o + 2] = burst.base[o + 2] + burst.vel[o + 2] * t;
    col[o] = burst.color[o] * fade;
    col[o + 1] = burst.color[o + 1] * fade;
    col[o + 2] = burst.color[o + 2] * fade;
  }
  return n;
}

/* ------------------------------------------------------------------ 减弱动效与降级的合成决定 */

export interface FxPlan {
  /** 播不播碎片（`prefers-reduced-motion: reduce` → 不播，spec §8 降级行 + brief Step 2） */
  particles: boolean;
  /** 光条亮度抖不抖（同上；关掉之后光条只剩位置不动的淡入淡出） */
  shimmer: boolean;
  /** 本层亮度倍数（连锁层数决定） */
  gain: number;
  /** 本层碎片上限 */
  cap: number;
  barLifeMs: number;
  particleLifeMs: number;
}

/**
 * 把「连锁深度 × 减弱动效 × 已降级」三件事合成一份表现计划。放在纯模块里的理由和别处一样：
 * **这是本任务唯一一处「减少动效后还剩什么」的裁决**，而它在浏览器里只能通过改系统设置来验，
 * 所以要能被单测钉住 —— 减弱动效时反馈必须**仍然存在**（光条还在，只是不再抖、不再冒碎片），
 * 不能顺手把整套消除表现一起关掉。
 */
export function fxPlan(chain: number, reduced: boolean, degradedNow: boolean): FxPlan {
  return {
    particles: !reduced,
    shimmer: !reduced,
    gain: barGain(chain),
    cap: degradedNow ? PARTICLE_CAP_DEGRADED : PARTICLE_CAP,
    barLifeMs: BAR_LIFE_MS,
    particleLifeMs: PARTICLE_LIFE_MS,
  };
}
