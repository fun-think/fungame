import { useEffect, useRef } from "react";
import { isFatalHalted, markFatalHalted } from "./fatalLedger";
import { isBootPlaceholder, useGame } from "./store";

/**
 * phase 机的心跳（spec §3 架构表里的 `src/state/useGameLoop.ts`、§7.4「用帧计时驱动阶段」）。
 *
 * **这条为什么在本任务里补**：`tick(dt)` 从 Task 11 起就住在 store 里，但计划的任务表里没有任何
 * 任务认领「谁来调它」（spec §3 列了这个文件，计划的文件表把它丢了；`git grep "tick(" ` 在
 * Task 16 之前的整棵 `src/` 里只命中接口声明那一行）。运行时没人推进阶段的后果是：第一次交换把
 * `phase` 永久停在 `swapping`（spec §7.4 的输入锁再也不放开），`resolving` 永不推进（连锁、分数、
 * 目标条全不动），`idleMs` 永不涨（Task 16 的闲置自动提示于是是死代码）。
 *
 * **为什么住在 `src/state/`**：spec 的架构表把 `useGameLoop.ts` 放在 `state/` 里（与 `store.ts`、
 * `save.ts` 同层）——它是「规则的时钟」，不是视图的一部分；`store.ts` 本身就已经经过 zustand 拉了
 * react 入口，所以这一层 import `react` 不算跨层。
 *
 * **不做的事**：不在这里夹 `dt`，也不在这里决定什么时候迁移。`tick` 每次调用**最多推进一次阶段迁移**
 * （每个 case 迁移完就 `return`），页签隐藏回来那一帧的巨款 `delta` 因此只会「立刻完成一次迁移」，
 * 不会跨过整段连锁 —— Review Focus #5 靠的是这条，不是靠夹紧。顺带把常被误读的一点写清：
 * `MAX_TICK_DT` **只夹 `idleMs` 的每帧累加**，`phaseT` 走的是没夹的 `s.phaseT + dt`。
 *
 * ## 抛出来的异常走 `onError`，而且当场停表（Task 20）
 *
 * `tick` 里会抛的东西只有一种，但它必须落到卡片上而不是控制台里：`resolveBoard` 的
 * `chain overflow`（`src/game/resolve.ts:71`，spec §5.4 与 §9 都写明「不变量被破坏 = bug，抛错，
 * 由 ErrorBoundary 捕获，不静默」）。而 **rAF 回调不经过 React 的错误边界** —— React 只包住它自己
 * 发起的渲染，循环里抛出去的东西按未捕获异常处理，界面上什么都不留。R3F 自己那条循环是同样的形状
 * 而且同样不 catch：`loop()` 第一句就把下一帧排出去（`@react-three/fiber/dist/events-e51d7528.esm.js:17548-17549`
 * `frame = requestAnimationFrame(loop);`），随后那个跑 `useFrame` 订阅者的 for 循环没有 try/catch
 * （同文件 `:17529-17534`）—— 所以**那边抛错既接不住也不会自己停表**，收件人是 `window` 的 `error`
 * 监听（`ui/ErrorBoundary.tsx` 的 `FatalWatchdog`，判据在 `fatalLedger.ts`）。
 * 所以这一层自己接：**先停表、再上报**。停表是这条 hook 的责任而不是边界的 —— 规则状态此刻可能
 * 只写到一半（`swapping` 那一支连着 `set` 了六七个字段），继续 tick 只会把半个状态写得更深；
 * 而「边界把 `App` 卸载掉」要等 React 那一轮提交，中间还能跑好几帧。
 *
 * 同一只闩还管另一头：`fatalLedger.markFatalHalted()` 一按下（看门狗定罪的那一刻），下面帧回调
 * 第一句就早退。卡片把 `App` 换掉之后这条 effect 的 cleanup 也会把循环摘掉，但那是**下一个任务**的事
 * （`setState` 从 `window` 的 `error` 监听器里发出去时不是同步提交的，推导与逐行引用在
 * `fatalLedger.ts` 文件末），中间那几帧的分数不该记在一个已经停住的画面上。
 *
 * 渲染层只调 action，从不 `setState`（本仓库规矩，Task 14 起）。
 */
export function useGameLoop(onError?: (error: unknown) => void): void {
  // 每次渲染都刷新这只手，于是下面那条 effect 不需要把它写进依赖数组：调用方一旦传内联箭头函数，
  // 依赖数组就变成「每次重渲染重启一次 rAF」，心跳本身成了抖动源。
  const report = useRef(onError);
  useEffect(() => {
    report.current = onError;
  });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number): void => {
      // 看门狗已经判定「画面坏了」→ 一帧都不再多跑。卡片把 `App` 换掉时下面那条 cleanup 也会停表，
      // 但那要等 React 那一轮提交（`setState` 从 `window` 的 `error` 监听器里发出去不是同步的），
      // 中间那几帧的分数与步数不该记在一个已经停住的画面上。判据与推导见 `fatalLedger.ts`。
      if (isFatalHalted()) return;
      const dt = now - last;
      last = now; // 跳过的帧也要推进时间：否则开局那一刻会攒出一个巨大的首帧 dt
      try {
        const g = useGame.getState();
        // 开局前的占位盘不 tick：那块 1×1×1 的盘 `movesLeft` 是 0，`tick` 的 idle 分支会当场把它判成
        // `status: "lost"`（store 里 `movesLeft <= 0` 那一条）。判据用 `isBootPlaceholder` 而不是 effect
        // 的声明顺序 —— 顺序这条一旦 Task 19 改成「先进关卡表」就断了，而且是静默断的。
        if (!isBootPlaceholder(g.dims)) g.tick(dt);
      } catch (error) {
        const r = report.current;
        if (r) {
          // 只有**卡片会出现**的时候才按下那只闩：没有边界在场就没有卡片，把时钟悄悄停掉等于再造一个
          // 「画面还在动、数字却停了」的谎（`fatalLedger.ts` 文件末那条）。
          markFatalHalted();
          r(error);
        }
        // 没有人接（`App` 外面没有 `ErrorBoundary`）也要留话，不许静默
        else console.error("[CUBEFALL] 规则心跳抛错，且没有 ErrorBoundary 在场", error);
        return; // 不再排下一帧：这一行 + 上面那只闩，就是「停表」这件事的全部实现
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf); // StrictMode 的双跑与卸载都走这里，不会留下两条 rAF
  }, []);
}
