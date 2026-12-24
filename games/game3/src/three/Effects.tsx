/**
 * 后处理与自动降级（spec §8 的 后处理 / 降级 两行，brief Step 1）。
 *
 * 三个效果按 brief 逐字给：`Bloom(mipmapBlur, luminanceThreshold 1.0, intensity 0.9)` + `SMAA` +
 * `Vignette(0.25, 0.55)`。`bloomOn` 为假时**不渲染** `Bloom`（不是给它 opacity 0）——
 * `EffectComposer` 会重排 pass 表（`@react-three/postprocessing` 的 `src/EffectComposer.tsx:294-333`），
 * 少一个 effect 就是真少一道亮度金字塔，那才是降级要省的开销。
 *
 * ## 接进渲染循环时读了什么（Task 18 那条合同：谁接 composer 谁负责说清渲染有没有停）
 *
 * 1. **composer 接管渲染**：它自己那条 `useFrame` 的优先级是 `renderPriority = 1`
 *    （`src/EffectComposer.tsx:183`、`:265-287`，里面就是 `composer.render(delta)`）。
 *    而 fiber 的 `subscribe` 只把 `priority > 0` 记进 `internal.priority`
 *    （`@react-three/fiber/dist/events-e51d7528.esm.js:1306-1312`，注释原文 "it takes rendering into
 *    its own hands"），自动渲染那句是 `if (!state.internal.priority && state.gl.render) …`（同文件
 *    `:17537`）。于是 composer 挂着之后 R3F 不再自己 `gl.render`，画面由 `composer.render` 出。
 * 2. **原先逐帧的东西一条都不会停**：同一个循环里所有订阅者照跑（`…esm.js:17529-17533` 那个 for 循环），
 *    只是排序变了 —— 订阅时按优先级**升序**排（`:1318-1320`，注释 "highest priority renders last"），
 *    所以 `GemField` 的 -1（`GemField.tsx:154`）、`GemInstances` / `Markers` / `BoundsBox` / drei
 *    `OrbitControls` 的 0 与 -1（`@react-three/drei/core/OrbitControls.js:29-31`，阻尼靠它）
 *    **全部跑在 composer 之前**，写进这一帧的位置与颜色这一帧就被画出来。`Picker` 本来就不挂
 *    `useFrame`（悬停只在 `pointermove` 里求交，spec §7.2 第 2 段），更不受影响。
 * 3. **色调映射从 ACES 变成「不做」**：fiber 建 renderer 时默认给 `ACESFilmicToneMapping`
 *    （`…esm.js:1752`），而 composer 一挂载就把 `gl.toneMapping` 强制成 `NoToneMapping`
 *    （`src/EffectComposer.tsx:336-342`，带引用计数，卸载时还原原值）。而且场景是渲进**渲染目标**的，
 *    three 本来就只对「画到画布」的材质做色调映射（`three.module.js:7257-7265` 与 `:7295`：
 *    渲染目标那一支把输出的色空间定为工作色空间 = 线性、不夹到 [0,1]）。
 *    **后果**：画面会比 Task 17 评审过的样子更亮、高光不饱和、暗部更沉 —— 这是接 composer 的必然，
 *    不是破图，别去改 `sceneFit.ts` 的 hex（裁定 7）。也正因如此 `ClearFx` 的光条与碎片才走 HDR 写法，
 *    但**门槛比的不是分量而是亮度**：亮度金字塔的输入先过 `LuminanceMaterial`，
 *    `l = luminance(texel.rgb)`（`postprocessing/build/index.js:3486`）、
 *    `mask = smoothstep(threshold, threshold + smoothing, l)`（同文件 `:3490`，`threshold` 就是这里给的
 *    1.0，`smoothing` 用库默认 0.03，同文件 `:4128`），而 `luminance()` 是 REC709 加权和
 *    `dot(vec3(0.2126, 0.7152, 0.0722), rgb)`（`three.module.js:6104-6118` `getLuminanceFunction`，
 *    系数出自 `three.core.js:6808`）。于是「蓝通道顶到 1」什么都不说明（`#4fa8ff` 的亮度只有 0.369）：
 *    **只有亮度 > 1 的像素发光**。这条决定了 `fxLogic.lightTintOf` 必须把底色归一到亮度 1，
 *    否则 `luminanceThreshold 1.0` 对半数宝石色是永远够不着的门槛（细节与逐色算式见那边的文件头）。
 * 4. **缓冲精度**：`frameBufferType` 用库默认的 `HalfFloatType`（`src/EffectComposer.tsx:190`）——
 *    这条要保住，换成默认的 `UnsignedByteType` 就会把 >1 的亮度夹平，bloom 立刻变成什么都不亮。
 *    postprocessing 也只在 `UnsignedByteType` 时才把缓冲色空间改成 sRGB
 *    （`postprocessing/build/index.js:1022-1024`、`:1177-1179`），HalfFloat 保持线性，门槛量得准。
 * 5. **`multisampling` 关到 0**：库默认是 4（`src/EffectComposer.tsx:189`），但 brief 点名的抗锯齿是
 *    `SMAA`。HalfFloat 的多重采样目标要多一份带宽 + 一次 resolve，而 SMAA 已经在做同一件事，
 *    这笔钱花两次不值。SMAA 在这里**不采样深度**：`predicationMode` 默认 `DISABLED`、边缘检测默认
 *    `COLOR`（`postprocessing/build/index.js:10994-10995` 那组默认值），合并进 EffectPass 的片段着色器
 *    里那句 `readDepth(UV)` 也只在 `data.readDepth` 为真时才插（同文件 `:15613-15615`），所以关掉 MSAA
 *    不会顺手废掉抗锯齿。**但「不采样」不等于「不用深度资源」**：`SMAAEffect` 带着
 *    `EffectAttribute.CONVOLUTION | DEPTH`（同文件 `:11000`），于是 `EffectPass` 照样把
 *    `needsDepthTexture` 置真（同文件 `:15617`），composer 于是每次都会建一张全分辨率深度贴图
 *    （同文件 `:1236-1242` 那次 `createDepthTexture()`）。用 SMAAEffect 就躲不掉，不是缺陷，
 *    但别把「multisampling=0」读成「零深度开销」。真嫌细线状标记（`markerFrame` 那 12 根细条）锯齿重，
 *    把 `multisampling` 调回 4 是一个 prop 的事。
 * 6. **零外部请求**：`SMAA` 的两张权重图是 postprocessing **包里内嵌的 base64**
 *    （`postprocessing/build/index.js:10969`、`:10972`），赋给 `new Image().src`（同文件
 *    `:11055-11059`）。data URL 不出本机，硬约束仍然成立。
 */
import { useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer, SMAA, Vignette } from "@react-three/postprocessing";
import { useEffect, useRef } from "react";
import { useGame } from "../state/store";
import {
  type PerfWatch,
  createPerfWatch,
  invalidatePerfWatch,
  isDegraded,
  markDegraded,
  watchFrame,
} from "./fxLogic";

/** 降级提示文案（brief Step 1 定死，逐字）。 */
export const DEGRADE_TOAST = "已自动降低画质以保持流畅";

/**
 * FPS 探针：每帧记一个时刻，**起步豁免之后**攒满连续 2 秒的窗，均值 < 40 且连续满 `FPS_CONFIRM_MS`
 * 就走一次性降级。判定的算术整块在 `fxLogic.watchFrame` 里（那边能在 node 里逐档走一遍），
 * 这里只剩两件必须碰 DOM 的事：取 `performance.now()`、认页签可见性。
 *
 * ## 页签往返为什么归这里，而不是「任何一根长帧」（Task 20 修的就是这件事）
 *
 * 旧实现的判据是「与上一帧间隔 > 250ms 就整窗作废」，动机是真的：页签隐藏时 rAF 停摆，回前台第一帧
 * `delta` 是几百毫秒到几分钟（fiber 的 `clock.getDelta()` 照实给 —— `events-e51d7528.esm.js:17520`，
 * 订阅者在同文件 `:17531-17534` 那个 for 循环里拿到它）。但「一帧 > 250ms」与「机器跑在 4fps 以下」
 * 是同一件事，于是**越该降级的机器越降不了级**
 * （3.3fps 起窗永远攒不满，实测 `mean=NEVER`，`fxLogic.FPS_STALL_MS` 的注释记着数据）。
 * 现在按「要排除的东西」判：
 *
 * - **页签藏起来**（rAF 停摆的真正来源）：`visibilitychange` 那一刻就把窗与低帧率连续段一起作废
 *   （`invalidatePerfWatch`），回前台第一帧于是没有旧时刻可比 —— 不用猜「这根长帧是不是停顿」。
 * - **不保证发 visibility 事件的停顿**（系统睡眠、调试器断点、`alert()`）：`fxLogic.FPS_STALL_MS`
 *   那根 5 秒的绝对上限兜住，它远超任何可能的帧长，1fps（1000ms/帧）离它还差五倍。
 * - 采样点上那一句 `document.visibilityState !== "visible"` 是第三条：隐藏期间如果还冒出帧
 *   （`frameloop` 之外的 `invalidate()` 之类），一律不作数，因为它们量的不是机器。
 *
 * ## 「只做一次」的准确含义（裁定 5 要写下来的那句话）
 *
 * - 开关是 `fxLogic` 里的模块级 `degraded`，`markDegraded()` 第二次起返回 `false`。所以一次页面
 *   会话里「关 bloom + 提示」这一套最多发生一次，粒子上限也从此固定在减半那一档。
 * - **`bloomOn` 以后被谁拨回 true 都不再管**：探针彻底停表（`fired` 那条 ref，连表都不再量），
 *   既不会再关一次，也不会再提示。降级那一次是**建议**，出口之后控制权整个归玩家 ——
 *   宁可让明知故犯的人卡，也不要每 2 秒抢一次他刚拨上去的开关。
 *   那个开关在 `Controls.tsx` 里（「泛光」那一格，Task 19 裁定 1 补的），写的是 `bloomPref`（存档值）
 *   而探针写的是 `bloomOn`（生效值），所以玩家开回来之后不会又被自动关掉，也不会因此进存档 ——
 *   两件事的完整理由在 `store.ts` 的 `flushSettings` 与 `Controls.tsx` 文件头。
 * - React 重挂载（StrictMode 的双挂载、以后任何换 key 的重挂）洗不掉「已经降过」这件事：`degraded` 是模块级，
 *   `fired` 初值也从 `isDegraded()` 读，于是重挂后的第一个组件不会补一枪 toast。
 *   只有刷新页面归零。
 * - **不在起步豁免里判**（`FPS_WARMUP_MS`，首帧要链接 bloom 金字塔 + SMAA 边检测 + vignette 的
 *   program，几百毫秒的编译帧混进窗里就是一记假阳性），而且窗口必须被**连续覆盖**满 2 秒才出均值
 *   （`fxLogic.windowMeanFps` 里那条 `taken < w.count`），再往后还要连续低满 `FPS_CONFIRM_MS`
 *   才落地 —— 60fps 机器上最早也要挂载后 ≈6 秒，而 1fps 的机器要到 ≈12 秒（慢机器的判定本来就要看够久）。
 */
function PerfProbe() {
  // 探针状态在渲染期惰性建一次（`useRef(createPerfWatch())` 每次重渲染都会白建一份 8 KB，
  // 同 `GemField.tsx:90-107` 的处理）
  const watch = useRef<PerfWatch | null>(null);
  if (watch.current === null) watch.current = createPerfWatch();
  const fired = useRef(isDegraded());

  // 页签往返（见上面那条）。挂 `visibilitychange` 而不是比 `delta` 大小：事件说的是「这段时间画面
  // 根本没在为用户画」，帧长说的是「这一帧跑了多久」，前者才是该排除的那个。
  // 两个方向都重置：转隐藏时窗还活着（作废它，回前台才不会拿旧时刻比），转可见时窗里可能已经有
  // 隐藏期间的野帧（再作废一次，反正回前台本来就要重新攒满一整窗）。
  useEffect(() => {
    const onVisibility = (): void => {
      const w = watch.current;
      if (w !== null) invalidatePerfWatch(w);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useFrame(() => {
    if (fired.current) return; // 降过就彻底停表（见上面那条「只做一次」）
    const w = watch.current;
    if (w === null) return;
    if (document.visibilityState !== "visible") {
      invalidatePerfWatch(w); // 隐藏期间的帧不配进窗（见上面第三条）
      return;
    }
    if (!watchFrame(w, performance.now())) return;
    // 防御性的一眼：同一帧里可能有第二条探针（例如有人再挂一个 `<Effects/>`，或 ErrorBoundary 双挂载
    // 后两条探针在同一帧跑到这里），`markDegraded()` 只把 `true` 给第一个，toast 因此写得进一次。
    const first = markDegraded();
    fired.current = true;
    if (!first) return;
    const st = useGame.getState();
    // 已经关着就不要再写一次 store（渲染循环里一次多余的 set 就是一轮订阅者回调）
    if (st.bloomOn) st.setBloom(false);
    st.setToast(DEGRADE_TOAST);
  });

  return null;
}

export function Effects() {
  // 窄订阅：只订 bloomOn。它只有三个写入口（自动降级那一次、控制面板的「泛光」、开局读存档），
  // 全是点击级事件频率，没有一个是每帧的量；重渲染 Effects 只重建 `<EffectComposer>`
  // 的子节点表，**不碰 `App`**（裁定 2：App 那条 booted 是唯一的订阅，理由在 `App.tsx:97-101`）。
  const bloomOn = useGame((s) => s.bloomOn);

  return (
    <>
      <EffectComposer multisampling={0}>
        {/* brief Step 1 逐字：mipmapBlur + luminanceThreshold 1.0 + intensity 0.9。
            这三个在 r3f-pp 里走 `args` 通道（`src/effects/Bloom.tsx:27-33`，注释说明它们
            在 postprocessing 里没有 live setter），所以改值是靠重建 effect，不是改 uniform ——
            这里全是常量，翻 bloomOn 也只重建一次。 */}
        {bloomOn ? <Bloom mipmapBlur luminanceThreshold={1.0} intensity={0.9} /> : null}
        {/*
            写的是 bloom → SMAA → vignette，但**这不是执行顺序**，两点都在库那边：
            1. 三个 effect 会**合成一个 EffectPass**。r3f-pp 的 `mergeMode` 默认 `'auto'`，只在
               「两个卷积类 effect 相邻」或「卷积与 mainUv 相邻」时才拆 pass
               （`src/EffectComposer.tsx:141-164`，`isConvolution` / `hasMainUv` 见同文件 `:68-72`），
               而 postprocessing 6.39 里 **BloomEffect 并不带 CONVOLUTION 属性**（`:4140` 那次 `super`
               没传 `attributes`，默认是 `EffectAttribute.NONE`，见 `postprocessing/build/index.js:1425`），
               这条线上只有 SMAA 是 `CONVOLUTION | DEPTH`（同文件 `:11000`），凑不出「两个卷积相邻」。
            2. EffectPass 自己还会把 effect 按 attributes **降序重排**
               （`postprocessing/build/index.js:15584` 的 `effects.sort((a, b) => b.attributes - a.attributes)`），
               于是真正跑的顺序是 **SMAA → Bloom → Vignette**。
            要严格照 JSX 顺序就得传 `mergeMode="none"`，代价是三次全屏 pass。先抗锯齿、再发光、
            最后压角这个顺序本身没问题（SMAA 处理的是宝石轮廓与细条标记那些真锯齿，bloom 加的
            是发光，不产生新的几何锯齿），所以这里不花那两次全屏。
            要真改成「bloom 之后再 SMAA」：`mergeMode="none"` + 保持现有顺序，别指望调换 JSX 有效。
        */}
        <SMAA />
        <Vignette offset={0.25} darkness={0.55} />
      </EffectComposer>
      {/* 探针是 composer 的**兄弟**而不是子节点：`EffectComposer` 会把它那层 `<group>` 的子节点按
          `instanceof Effect | Pass` 过一遍（`src/EffectComposer.tsx:295-302`，那条 useLayoutEffect
          **没有依赖数组**，所以是每次 composer 重渲染都跑，不是每帧）。挂进去的普通组件只会白白
          在那次遍历里出现一次，什么都换不来。 */}
      <PerfProbe />
    </>
  );
}
