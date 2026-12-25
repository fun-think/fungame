/**
 * 弹层背后的那一整块 HUD —— 弹层开着时把它设成 `inert`（Task 19 评审 I3 的背景那一半）。
 *
 * ## 为什么需要这一层，而且为什么要单独成一个组件
 *
 * `aria-modal="true"`（`FocusTrap.tsx`）说的是「背景此刻不可达」。DOM 顺序是「背景 → 弹层」，所以没有
 * 这一层时，从结算卡按 `Shift+Tab` 会一路走出遮罩落到控制面板的「泛光」→「点选模式」→
 * **「重开」**（`Controls.tsx:80`），回车就在玩家还没看清星级的时候把那一关重开了。焦点陷阱管
 * 「从卡里 Tab 出不去」，`inert` 管「背景压根不在 Tab 序里、也不在读屏的可达树里」——
 * 只做前者，用读屏 + 硬件键盘的玩家仍然能被浏览器自己的顺序带出去。
 *
 * **`Toast` 不在这块壳里**（`App.tsx` 里它就排在壳外面一格）：`inert` 不只管焦点，还把整棵子树移出
 * 无障碍树 —— 一条 `role="status"` 的直播区域被 inert 之后，「已自动降低画质以保持流畅」在弹层开着
 * 期间一个字也念不出来，而那正是评审 Minor 1 要修的「玩家收不到这条通知」。它没有任何可聚焦的东西，
 * 留在壳外既不漏焦点，也保住直播语义。
 *
 * 为什么不写在 `App` 里：`App` 的 `useGame` 订阅**只许一条**（`App.tsx` 里那条 Task 17 合同 —— `App`
 * 一重渲染就要 reconcile 整棵 `<Canvas>` 子树）。于是「有没有弹层占屏」这条订阅住在这个叶子里，
 * 跟 `LevelIntro` / `ResultModal` 自己订自己那两个字段同一个做法。`children` 是 `App` 传下来的**同一批
 * 元素对象**，`App` 不重渲染 → React 在这一层短路掉整棵子树，翻 `inert` 这一次不会重画 HUD 与控制面板。
 *
 * ## `inert` 在 React 19 里是布尔属性（本机安装版本核对过，不是凭印象）
 *
 * - `node_modules/@types/react/index.d.ts:2948` —— `inert?: boolean | undefined;`
 * - `node_modules/react-dom/cjs/react-dom-client.development.js:21901` —— `case "inert":` 落进布尔属性
 *   那一组（同组里就是 `disabled` / `hidden` / `open`），到 `:21932-21935` 落地：
 *   `value && typeof value !== "function" && typeof value !== "symbol" ? setAttribute(key, "") : removeAttribute(key)`
 *
 * 所以 `inert={false}` 是**摘掉属性**（旧写法 `inert={undefined}` 也能过，但 `false` 才是这条分支的正主；
 * 传空串 `inert=""` 反而会当场吃一句 `console.error`，同一个文件 `:21902-21910`）。
 */
import { type ReactNode } from "react";
import { useGame } from "../state/store";

export function HudBackdrop({ children }: { children: ReactNode }) {
  const modalOpen = useGame((s) => s.modalOpen);
  return (
    // `display: contents`（CSS `.hud-bg`）：这一层只是个记账用的壳，不许生成盒子 —— 里面的
    // `.hud-cluster` / `.controls` 全是相对 `.hud` 绝对定位的，多一个定位父就等于把整层 HUD 重排一遍，
    // 而 `display: contents` 连层叠上下文都不生成（toast 的 `z-index: 30` 因此仍与遮罩的 20 同级可比）。
    // inert 是否吃得进一个没有盒子的元素，是**在真浏览器里量过的**（`task-19-fix-report.json`）：
    // `getComputedStyle(.hud-bg).display === "contents"` 的同时，脚本对 `#ctl-spread` 与「重开」按钮调
    // `.focus()` 都被拒（焦点原地不动），Tab 也走进不来。
    <div className="hud-bg" inert={modalOpen}>
      {children}
    </div>
  );
}
