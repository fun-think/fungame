import { Canvas } from "@react-three/fiber";
import { useEffect, useLayoutEffect } from "react";
import { flushSettings, isBootPlaceholder, useGame } from "./state/store";
import { HudBackdrop } from "./ui/HudBackdrop";
import { useGameLoop } from "./state/useGameLoop";
import { CameraRig } from "./three/CameraRig";
import { ClearFx } from "./three/ClearFx";
import { Effects } from "./three/Effects";
import { GemField } from "./three/GemField";
import { Markers } from "./three/Markers";
import { Picker } from "./three/Picker";
import { Scene } from "./three/Scene";
import { Hud } from "./ui/Hud";
import { Controls } from "./ui/Controls";
import { ContextLost } from "./ui/ContextLost";
import { useFatalReporter } from "./ui/ErrorBoundary";
import { LevelIntro } from "./ui/LevelIntro";
import { ResultModal } from "./ui/ResultModal";
import { Toast } from "./ui/toast";

/**
 * 棋盘快捷键（spec §7.3）。`T` 深度循环 / `Esc` 取消选中 / `Space` 提示 / `R` 重开 / `V` 复位视角 /
 * `[` `]` 层间距 ∓0.1。
 *
 * **`Tab` 故意不是棋盘快捷键** —— 它必须留给 HUD 的键盘焦点导航（Review Focus #6），
 * 这一条覆盖 spec §7.3 里较旧的「Tab 深度循环」写法（spec 已同步改成 `T`）。
 *
 * **弹层开着时全部让路**（Task 19 新增，见下面 `role="dialog"` 那两行）：结算卡上按 `R` 会当场重开
 * 一局、把结算整个跳过，目标卡开着按 `T` / `Space` 是在动背后的棋盘。弹层自己的按键在各自组件里处理
 * （目标卡 `Esc` = 开始、关卡表 `Esc` = 返回、结算卡 `Esc` 故意什么都不做 —— 一局句号不该被一次按键抹掉）。
 */
function useBoardKeys(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; // 浏览器/系统的组合键一律不抢
      // 打字中不抢键：Task 16 的 HUD 有滑杆与输入控件，光标停在里面时键盘归那个控件。
      // 空格落在聚焦的按钮上也让给它 —— 否则一次按键既按了按钮又亮了提示。
      const el = e.target;
      if (el instanceof HTMLElement) {
        const tag = el.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable) return;
        if (e.key === " " && tag === "BUTTON") return;
        // 弹层开着 → 键盘归弹层。判据用 `role="dialog"` 本身（无障碍本来就要挂它），不往 store 里
        // 再存一份「有没有弹窗」——那是纯视图状态，存进游戏 store 就是两处真相。
        // 两条都查是因为按下键时焦点可能根本不在弹层里：点遮罩空白处不会给 `<div>` 焦点（没挂
        // `tabindex`），那时 `e.target` 是 `body`，只有第二条挡得住。
        if (el.closest('[role="dialog"]') !== null || document.querySelector('[role="dialog"]') !== null) return;
      }
      const g = useGame.getState();
      switch (e.key) {
        case "t":
        case "T":
          g.cycleDepth(); // X-ray 的兜底：沿射线换到里面一层（Task 14 的 Picker 会立刻重算淡出）
          break;
        case "Escape":
          g.select(null); // store 里 select(null) 顺带把深度游标归零，不用再补一刀
          break;
        case " ":
          e.preventDefault(); // 不拦住空格会顺带滚页面
          g.hintNow();
          break;
        case "r":
        case "R":
          g.restart();
          break;
        case "v":
        case "V":
          g.resetView(); // 真正的相机复位在 Task 15（它订阅 viewNonce）
          break;
        case "[":
          g.setSpread(g.spread - 0.1); // setSpread 自己 clamp 到 [1.00, 2.20]
          break;
        case "]":
          g.setSpread(g.spread + 0.1);
          break;
        default:
          return; // 其余按键不吞，留给浏览器与 HUD
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

export function App() {
  // 开局引导：store 的初始棋盘是 1×1×1 的占位空盘，渲染层没有任何可看的东西；开哪一关、三项设置取
  // 什么值，全由 `bootFromSave` 按存档定（Task 19）。判据仍共用 store 的 `isBootPlaceholder`。
  //
  // **为什么是 `useLayoutEffect`**（裁定 3：设置必须在第一帧之前就位）：布局 effect 在 DOM 提交之后、
  // 浏览器绘制之前跑。硬的那条保证其实来自下面那个 `booted` 门 —— 控制面板整块在 `booted` 为真时才
  // 挂载，而 `booted` 与三项设置是同一次 `set` 翻的，所以「滑杆先按默认值画一格、再跳到存档值」这个
  // 中间态**根本没有可画的时机**；用 `useLayoutEffect` 再补一刀，是让那块 1×1×1 的占位画面也进不了
  // 第一次绘制（`booted` 是 store 订阅，在 effect 之前就翻，跟这个 hook 的选择无关）。
  //
  // **守卫在 action 里面**：`bootFromSave()` 自己判 `isBootPlaceholder`（`store.ts`），盘面还活着就
  // 整条直接返回，所以这里不需要 `if`。StrictMode（dev）的 effect 双跑走的就是那条早退 ——
  // 本轮改过的滑杆位置与打到一半的棋盘都不会被动到。顺带订正一处此前写错的事实（Task 20 评审 I3
  // 那一类）：`ErrorBoundary` **不会**「换 key 重挂 `App`」—— `main.tsx` 里没有 `key`，边界也没有
  // reset，它接住异常之后 `App` 是整棵**卸载**、由卡片顶替，这条 effect 在那之后根本不会再跑第二次。
  //
  // **`App` 里的 `useGame` 订阅到这一条为止 —— 别再添第二条**（Task 17 留下的合同，理由同
  // `Hud.tsx:178-179` 那条纪律）：`App` 一重渲染就要 reconcile `<Canvas>` 整棵 R3F 子树（宝石场 6 个
  // InstancedMesh、标记、灯光、环境全在里面）。上面这条的谓词是**布尔**，换关不会让它翻面，实际只在
  // 开局那一帧重渲染一次；换成订数组 / 对象就会每帧 reconcile。要别的 store 数据，往 `Scene` / `Hud` /
  // `Markers` 这类叶子组件里加窄订阅，让它们各自动画自己那一份；逐帧要读的就 `useGame.getState()`。
  const booted = useGame((s) => !isBootPlaceholder(s.dims));
  // 交给 `ErrorBoundary` 的那只手（`ui/ErrorBoundary.tsx` 文件头解释了为什么需要第二条入口）。
  // 它是 **context，不是订阅**：值是边界实例上绑好的箭头函数，身份恒定，所以 `App` 不会因为它重渲染
  // —— 上面那条「`App` 里只许一条 `useGame` 订阅」的合同一条都没松动（context 与 store 订阅是两回事，
  // 前者只在**值换身份**时才通知消费者）。
  const reportFatal = useFatalReporter();
  useLayoutEffect(() => {
    useGame.getState().bootFromSave();
    // 刷新/关页面之前补写一次设置。为什么只有 `spread` 指着这一条：滑杆是 60Hz 的 input 事件，
    // 逐事件同步写 localStorage 等于把存储塞进渲染循环（`setSpread` 里故意不写），所以它靠
    // 「这次补写 + 结算时的进度落盘」兜住；`tapMode` / `bloom` 是点击级事件，当场就写了。
    // `flushSettings` 读的是 `bloomPref`，所以自动降级永远借这条路径也写不进存档（裁定 2）。
    //
    // **必须解绑**（评审 Minor 2）：以前这里没有 cleanup，而 StrictMode 的 mount→cleanup→mount 会
    // 把 effect 跑两遍 —— 没有 cleanup 就摘不掉第一条监听，于是每次 `App` 挂载永久多挂一条，
    // 每条在 pagehide 各做一次同步 `localStorage` 写。会跑两遍的**只有** StrictMode 那一趟：
    // `ErrorBoundary` 并不「换 key 重挂 `App`」（`main.tsx` 里没有 key，边界也没有 reset），
    // 它接住异常之后 `App` 是整棵换成卡片，不会再挂第二次 —— 于是这件事既不会被放大，也没有
    // 「恢复后多一条」那种残留。`bootFromSave()` 自己有占位盘守卫，effect 重跑无害，
    // 所以只有这一条监听需要收尾。
    const onPageHide = (): void => {
      flushSettings();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);
  useBoardKeys();
  // 心跳在 src/state/useGameLoop.ts（spec §3 的那个文件）。把 `reportFatal` 交给它是为了让**规则抛的错**
  // 也落到同一张卡片上：`resolveBoard` 的 `chain overflow`（spec §9「不静默」那一行）出在 rAF 回调里，
  // 而 rAF 回调不经过 React 的错误边界 —— 没有这条路，它就只在控制台响一声，画面上什么都不留。
  // **`window` 的 `error` / `unhandledrejection` 监听故意不在这里**（Task 20 评审 I1 补的那条路）：
  // 那条路由 `ErrorBoundary` 自己渲的 `FatalWatchdog` 收，与 `this.props.children` 同级。挂进 `App`
  // 就正好废掉它 —— 看门狗定罪的那一刻 `App` 整棵卸载，监听跟着被摘，而它是来报告这次卸载的。
  // 机检在 `src/test/wiring.test.ts`（这里一出现那两个事件名就红）。
  useGameLoop(reportFatal);

  return (
    <div className="app">
      {/* `shadows` 是新加的（Task 17）：主光挂了 `castShadow`，那就必须开 —— `shadowMap.enabled` 为假时
          three 整个跳过阴影 pass（`WebGLShadowMap.js:94`），`shadow.map` 永远不创建，而 `castShadow`
          本身照样让材质走上采样阴影的那份代码（`WebGLLights.js:334-350` 把 `numDirectionalShadows` 加一），
          手里的纹理指针却是空的（同文件 `:255-269`：`shadow.map` 为 null 时 `shadowMap` 留成 null）。
          「拿着空阴影图采样」在不同驱动上表现不一定，但绝不是我们要的效果，所以开关跟着 `castShadow` 一起给。
          代价：布尔 true 时 R3F 把 `shadowMap.type` 设成 PCFSoft（fiber 的 configure：
          `dist/events-e51d7528.esm.js:1717-1720`），并且每帧多一次 1024² 正交阴影 pass（`shadow.autoUpdate` 默认开）。
          现在全场还没有哪个 mesh 挂 `castShadow`，而 PCF 下渲染列表只收 caster（`WebGLShadowMap.js:528`），
          所以这一趟暂时只等于一次 clear + 遍历；真正的开销从谁把宝石设成 caster 那刻才开始付。
          `camera` 那两个属性别换掉：Task 15 查明换相机实例会重建 drei 的 controls（未验证路径），保持原样。 */}
      <Canvas shadows camera={{ position: [7, 5, 7], fov: 42 }}>
        {/* 灯光 / 本地环境 / 背景渐变 / 边界盒全在 Scene 里（Task 17），它自己订 dims 与 spread。 */}
        <Scene />
        {/* Picker 必须包在宝石场外面：它把指针处理器经 GemEventsContext 交给 6 个 InstancedMesh，
            R3F 只会为挂了处理器的对象求交（spec §7.2 要的是「按距离排序的全部命中格」）。 */}
        <Picker>
          <GemField />
        </Picker>
        {/* 标记与镜头都不碰规则：标记只画 store 里已有的格号，相机只响应 viewNonce / dims。 */}
        <Markers />
        {/* 消除表现（Task 18）：光条 + 碎片。它是 `Scene` / `Markers` 的兄弟叶子，自己**零订阅**
            （减弱动效那条媒体查询除外），换层靠 useFrame 里比 `clearedNow` 的引用 —— 不靠任何父级
            重渲染驱动（Task 17 报告 §8 合同 #1）。 */}
        <ClearFx />
        {/* 后处理 + FPS 降级（Task 18）。它那条 priority 1 的 useFrame 天然跑在所有写位置的回调
            （-1 与 0）之后，所以**跑在第几个是优先级定的，不是这里的 JSX 顺序**（排序规则与被接管的
            自动渲染都写在 `Effects.tsx` 文件头），摆在标记之后只是让人一眼看到「画的东西都排它前面」。
            `bloomOn` 在 `Effects` 内部窄订阅，`App` 这里**不**添订阅（上面那条 booted 仍是唯一的一条）。 */}
        <Effects />
        <CameraRig />
      </Canvas>
      {/* DOM 层。`.hud` 整层 pointer-events: none（Task 15 报告 §6 合同 #1：R3F 与 OrbitControls
          都挂在 <Canvas> 那层 div 上，盖满画面又吃指针的 DOM 会同时废掉转镜头与拖宝石），
          只有 .controls 那一排自己开 auto。品牌名在 Hud 的左上角里。
          `booted` 这道门是给第一帧的：开局引导跑之前盘面还是那块 1×1×1 的占位盘（movesLeft = 0，
          连「告急」都是假的），不挡就会先画出一帧「分数 0 / 剩余步数 0 + 告急」的假 HUD。
          两个弹层也在这道门里面，这是**必须**的而不是顺手：`Toast` 那条 2.4s 自清的计时器归
          `Toast` 自己的 effect 管，而它挂在门里 —— 引导阶段（此刻 toast 组件还不存在）写进去的
          toast 永远没人清，会钉在画面上。所以 `store.ts` 的开局路径一条 `setToast` 都没有，
          存档坏了也静默回默认值（spec §9 只要「回落默认值」，没要求通知）。
          弹层自己关着的时候渲染 `null`（不是隐藏一个遮罩），所以门内门外都不吃画布的指针。 */}
      <div className="hud">
        {booted ? (
          <>
            {/* 背景那一整块（HUD + 控制面板）套进 `HudBackdrop`：弹层开着时它整块 `inert`，于是
                `aria-modal` 那句「背景不可达」是真的（评审 I3）。指针行为一点没变：遮罩本来就
                `pointer-events: auto` 盖满画面，而这一层从头到尾 `pointer-events: none`。
                `Toast` **故意不在这块壳里**：`inert` 不只管焦点，还整块移出无障碍树 —— 一条 `role="status"`
                的直播区域被 inert 之后，「已自动降低画质以保持流畅」在弹层开着期间就一个字也念不出来了，
                而 Minor 1 要修的正是「这条通知玩家根本收不到」。它没有任何可聚焦的东西，留在壳外
                既不会漏焦点，又保住直播语义（`z-index: 30` 让它画在遮罩上面，见 styles.css 的 .toast）。 */}
            <HudBackdrop>
              <Hud />
              <Controls />
            </HudBackdrop>
            <Toast />
            <LevelIntro />
            <ResultModal />
          </>
        ) : null}
        {/* 显卡上下文丢失卡（Task 20，spec §9）。**故意在 `booted` 那道门外面**：`booted` 讲的是
            「有没有一块能看的盘」，这张卡讲的是「还有没有画面可画」，两件事互不隶属 —— 开局引导还没跑完
            上下文就被收回（显存不够、驱动重置）是完全可能的，那时门里什么都还没挂载。
            它关着的时候渲染 `null`，所以门内门外都不吃画布的指针。丢卡片的理由与为什么监听挂在
            `document` 的捕获阶段，都写在 `ui/ContextLost.tsx` 文件头。 */}
        <ContextLost />
      </div>
    </div>
  );
}
