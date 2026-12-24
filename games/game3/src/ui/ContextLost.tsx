/**
 * WebGL 上下文丢失卡（spec §9「WebGL 上下文丢失 → 监听 `webglcontextlost`，显示可重试提示层，不白屏」）。
 *
 * ## 为什么监听挂在 `document` 的捕获阶段，而不是 canvas 元素上
 *
 * `webglcontextlost` **不冒泡**，所以「挂 window 上收不到」是必然的；但**捕获阶段是 window → document →
 * … → target**，不冒泡只影响 target 之后的那半程。挂在 `document` 的 capture 上于是既收得到，又不需要
 * 拿到那个 canvas —— 而拿不到才是这里的常态：那三层 DOM（外层 div + 容器 div + `<canvas>`）是
 * `<Canvas>` 自己画的（`@react-three/fiber/dist/react-three-fiber.esm.js:160-185`），
 * DOM 那一侧没有一个稳定的 ref 可指。附带两个好处：R3F 哪天重建画布不会把监听丢掉，
 * 以及我们的处理器**跑在 three 自己那条之前**（three 用的是 `canvas.addEventListener(..., false)`，
 * target 阶段，`three/build/three.module.js:16226-16228`，注释还写着「必须在建上下文之前挂」）。
 *
 * `preventDefault()` 是 brief 逐字要求的，语义是「请求浏览器去恢复上下文」：不 preventDefault，
 * 浏览器就默认这次上下文**不再恢复**。three 自己那条处理器也调它（同文件 `:16940-16948`），
 * 两条不冲突（preventDefault 是幂等的），而恢复之后 `render()` 不再早退（`:17473` 那道
 * `_isContextLost` 闸门），画面能不能真的接着用取决于驱动 —— 所以卡片只给「重载」这一条恢复路径：
 * 后处理链路的 `EffectComposer` 持有自己的渲染目标，浏览器把上下文换回来不等于那些资源还在。
 *
 * ## 为什么是 `.hud` 里一个自订阅的叶子
 *
 * `App` 的重渲染要 reconcile 整棵 `<Canvas>` 子树（`App.tsx:97-101` 那条合同），而「上下文丢了」
 * 正是想让 `App` 重渲染一次的情形 —— 于是把状态关在这个叶子里：它 `lost === false` 时渲染 `null`
 * （遮罩不常驻，见 `LevelIntro.tsx` 文件头第 1 条那个返过工的坑），丢一次就自己重渲染自己一次。
 * 它**不在 `booted` 那道门里面**（`App.tsx`），因为开局引导失败也是画面全黑的一种，那时正需要这张卡。
 */
import { type ReactElement, useEffect, useState } from "react";
import { FocusTrap } from "./FocusTrap";

/** 卡片文案（brief Step 2 逐字：显卡上下文丢失 + 恢复）。 */
export const CONTEXT_LOST_TITLE = "显卡上下文丢失";
export const CONTEXT_LOST_ACTION = "恢复";

/**
 * 卡片本体。**没有 `lost` 这个状态、不碰 DOM** —— 拆成两半的唯一理由是让这张卡能被
 * `renderToStaticMarkup` 静态渲染钉住（`ContextLost` 那个布尔活在 effect 里，SSR 永远看不到它，
 * 见 `render.test.tsx` 文件头那条 zustand 服务端快照的说明）。`ContextLost` 只负责「什么时候亮」。
 */
export function ContextLostCard({ onRestore }: { onRestore: () => void }): ReactElement {
  return (
    // `FocusTrap` 给的是这一屏的对话框语义与 Tab 环（`aria-modal` 那句承诺由它和 `HudBackdrop` 的
    // `inert` 一起兑现，见它文件头）。
    // 键盘出口豁免：这张卡**没有**「放着不管继续玩」那条路，所以也不给 `onEscape` —— 按 `Esc` 之后
    // 玩家站在哪里？唯一出口就是那个「恢复」按钮（Tab + Enter 就到）。`onBackdrop` 同样不给：
    // 点一下遮罩空白处不该把「重载整个页面」这件事顺手做掉。
    <FocusTrap titleId="ctxlost-title">
      <div className="card">
        <p className="card-kicker">CUBEFALL</p>
        <h2 className="card-title bad" id="ctxlost-title">
          {CONTEXT_LOST_TITLE}
        </h2>
        <p className="card-lesson">
          浏览器收回了这块画布的 GPU 上下文（驱动重置、显存不足或系统休眠都可能触发），3D 画面已经停了。
        </p>
        <p className="card-meta">棋盘与进度都在本地存档里，恢复会重新载入页面并按存档回到这一关（分数归零，星级与解锁还在）。</p>
        <div className="card-actions">
          <button type="button" className="btn btn-primary" onClick={onRestore} data-autofocus="">
            {CONTEXT_LOST_ACTION}
          </button>
        </div>
      </div>
    </FocusTrap>
  );
}

/**
 * 监听 + 一张卡。**关着的时候渲染 `null`**（`.scrim` 只在打开时挂载那条纪律，见文件头第 3 条），
 * 状态住在自己这里而不是 `App` 那里 —— `App` 重渲染一次就要 reconcile 整棵 `<Canvas>` 子树。
 */
export function ContextLost(): ReactElement | null {
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const onLost = (e: Event): void => {
      e.preventDefault(); // 不拦就等于告诉浏览器「这次上下文不用恢复了」
      // 不许静默：为什么丢（驱动重置 / 显存不足 / 系统休眠）只有控制台里这一句能追
      console.error("[CUBEFALL] WebGL 上下文丢失：已 preventDefault 并亮出恢复卡", e);
      setLost(true);
    };
    // 捕获阶段，因为 `webglcontextlost` 不冒泡（文件头第 1 条）
    document.addEventListener("webglcontextlost", onLost, true);
    return () => document.removeEventListener("webglcontextlost", onLost, true);
  }, []);

  // 浏览器自己把上下文换回来也不撤这张卡：换回来的是 WebGL 上下文，不是 `EffectComposer` 那些
  // 渲染目标与纹理 —— 「看起来恢复了」的画面比一张老实的卡片更难判断发生了什么。
  if (!lost) return null;
  return <ContextLostCard onRestore={() => window.location.reload()} />;
}
