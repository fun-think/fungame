/**
 * 弹层外壳 —— `role="dialog"` + `aria-modal="true"` + 焦点陷阱 + 「打开即把焦点交给主操作」。
 *
 * ## 为什么是「一个外壳组件」而不是各弹层自己写一遍（Task 19 评审 I3）
 *
 * `aria-modal="true"` 是一句**承诺**：「背景此刻不可达，读屏用户不必管它」。承诺说了而没做，比不声明更糟
 * —— 读屏软件会真的不再播报背景，于是只用键盘的玩家既听不到背景、又走不进弹层，两头落空。
 * 改之前三个弹层各自挂着 `aria-modal`，Tab 却能一路走到控制面板的「重开」（`Controls.tsx:80`），
 * 回车就把刚结算的那一关重开了 —— 玩家还没看清星级与分数。于是：
 *
 * 1. **承诺与实现住在同一个地方**：`aria-modal` 与陷阱写在一个组件里，就不存在「哪个弹层忘了」这种洞。
 *    以后谁加第四个弹层，套上 `FocusTrap` 就自动是对的。
 * 2. **背景那一半在 `App.tsx` 的 `HudBackdrop`**（弹层开着时给背景整块挂 `inert`）。两半是同一个语义的
 *    两侧：陷阱管「Tab 走不出弹层」，`inert` 管「背景压根不在 Tab 序里」——少任何一侧都能绕过去。
 * 3. 有了 `inert` 陷阱仍然留着：`inert` 只保证走不出去，陷阱还负责**自己回头**。换页时上一页被聚焦的
 *    那格随上一页一起卸载，浏览器会把焦点丢回 `body`；此后按 Tab 由这里把焦点接回弹层里
 *    （浏览器只顺着文档顺序走，不会替你把焦点送回对话框）。
 * 4. **关掉的那一刻把焦点还给打开前的那一格**（Task 19 评审 N1）。第 3 条管的是「卡片还开着时掉到
 *    `body`」，这一条管「卡片没了之后也掉到 `body`」：玩家正在控制面板第 5 格上按出弹层，关掉之后
 *    焦点回 `body`，下一次 Tab 从文档最头上重新数起 —— 五次 Tab 白按。判据是纯函数
 *    `shouldRestoreFocus`（原先那格已经卸载、或玩家自己把焦点带走了，都不抢）。
 *    两件容易搞错的事，都是 `task-20-report.md` §Step 4 量出来的：
 *    - **归还的时机是「整个弹层卸载」**，不是「换页」。多页弹层（结算页 ⇄ 关卡表页）复用同一条
 *      `FocusTrap` fiber，换页时焦点落到**新页的主操作**上（`Esc` 回结算页 = 「下一关」），不落回
 *      「打开关卡表的那一格」—— 那一格还看得见，而主操作才是此刻最可能要按的东西。
 *    - **opener 在首次渲染时就记下**，不放在 effect 里：effect 那一趟里，后面那条已经把焦点交给卡片的
 *      主操作了，抓到的是弹层自己那一格。
 *    - **归还没排到下一帧就不生效**：`modalOpen` 变假 → `HudBackdrop` 从 `.hud-bg` 上摘 `inert` 是另一条
 *      effect，跑在陷阱 cleanup **之后**，而 `inert` 子树里 `focus()` 是空操作。当场还是空手而归
 *      （`task-20-report.md` §Step 4 有正反两次的实测：当场还 → 焦点停在 `body`；下一帧还 → 回到那一格）。
 * 5. **同时挂着几个陷阱时只有最内层管 `Tab`**（Task 19 评审 N4）。今天三个弹层互斥，两个陷阱同时
 *    在场只在程序改状态时出现；但两条键处理器都挂在 `document` 捕获上，都会跑，「都拦、都发一次
 *    `focus()`」的实际表现是每次 Tab 走两格。判据 `isInnermostTrap` 也是纯函数。
 *
 * ## 「每个弹层都得有能按下去的出口」这条现在有机检
 *
 * 少写一个 `onEscape` 是**静默的**：测试全绿，读屏用户走进来出不来。`src/test/ui/invariants.test.ts`
 * 会扫 `src/ui/*.tsx` 里每一处 `<FocusTrap>`，要么带 `onEscape=`，要么在上方写上
 * `键盘出口豁免：` 把自己的理由写明（豁免必须是主动写下的决定，不许是漏写）。
 *
 * 键盘出口一条不许少（本文件的硬要求）：每个用 `FocusTrap` 的弹层都必须有能按下去的出口 ——
 * `Esc` 由 `onEscape` 交给调用方（目标卡 = 开始、关卡表 = 返回、结算卡故意没有 `Esc`，因为结算是一局的
 * 句号，不该被一次按键抹掉），而它三个按钮本身都在陷阱里，Tab + Enter 就能走掉。
 *
 * ## 初始焦点为什么不用 `autoFocus`
 *
 * `autoFocus` 只在**挂载**那一刻起作用，而结算卡与关卡表复用同一个 `FocusTrap` 实例（同一次提交里同一棵树
 * 上的同类型元素，React 复用 fiber），换页那一刻早就过了挂载那次机会 —— 焦点会留在 `body` 上。
 * 现在由 `useEffect`（依赖 `titleId`，每张卡一个）负责：认 `data-autofocus` 那一格，没有就退到第一个
 * 可聚焦元素。顺带躲开 `autoFocus` 的第二个老坑（同一次挂载里两格都写着 `autoFocus` 时 React 挨个 focus，
 * 最终落在哪个上取决于挂载顺序）。
 */
import { type ReactNode, useEffect, useRef } from "react";

/**
 * 会被 `Tab` 停下来的东西。`disabled` 的控件不算 —— 关卡表里锁着的关卡格用的就是真 `disabled`
 * （Task 19 的裁定：不可操作的控件不该占焦点位），它们必须由陷阱排除，否则解锁到第 2 关的那一页
 * 有六格按钮、只有两格点得动，玩家要按六次 Tab 才绕一圈。
 */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 环形焦点顺序（纯算术，`src/test/ui/focusTrap.test.ts` 直接钉它 —— 环的边界最容易写错，又最难靠眼看
 * 在浏览器里发现：错一格就是「按到最后一格再按回不到第一个」）。
 *
 * - `count <= 0` → `-1`：这一屏没有任何可聚焦的东西，调用方据此**不抢**这个按键。
 * - `current < 0`（焦点此刻不在这一屏里；典型场景是刚换页、原先那格随上一页卸载了）→ 前进落第一格、
 *   后退落最后一格，也就是「把玩家接回弹层里」那一边。
 * - 否则 `(current ± 1 + count) % count`：走到末尾再按回到开头，`Shift+Tab` 反着走同样成环。
 */
export function nextFocusIndex(count: number, current: number, shift: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return shift ? count - 1 : 0;
  return (current + (shift ? -1 : 1) + count) % count;
}

/** `shouldRestoreFocus` 只需要问这一件事，所以按这一件事声明形状（不是 `HTMLElement`，才钉得住）。 */
export interface FocusTarget {
  readonly isConnected: boolean;
}

/**
 * 弹层关闭时**要不要**把焦点还给「打开它的那一格」（Task 19 评审 N1）。
 *
 * 不还的代价是看得见的：卡片一卸载，焦点掉到 `body`，下一次 `Tab` 从文档最头上重新数起 —— 玩家刚在
 * 控制面板第 5 格，关掉一张卡之后要重新按五次。但「还」也不能无条件：
 *
 * - `opener === null`：打开卡片那一刻焦点本来就在 `body` 上（结算卡是游戏自己弹的，不是玩家点开的），
 *   没有东西可还 —— 硬造一个「 focusing 第一格」反而是抢焦点。
 * - `!opener.isConnected`：原先那一格已经跟着上一页一起卸载（关卡表里点「下一关」：`关卡表` 按钮在
 *   结算卡里，整张卡随之卸载），或者玩家本来就 devtools 里把 DOM 拆了。此时 `focus()` 是空操作，
 *   但把判断写在这里比让浏览器默默吞掉更明白。
 * - `focusLeftTheTrap`：关闭那一刻焦点已经**自己走到弹层外面**的某一格（读屏用户手动点了背景里
 *   还活着的东西、或另一个组件主动 focus 了），那不是「掉下来了」，是玩家选的位子，别抢。
 *   掉到 `body` 不算走开 —— 那正是本条要修的那种掉落。
 */
export function shouldRestoreFocus(opener: FocusTarget | null, focusLeftTheTrap: boolean): boolean {
  if (opener === null) return false;
  if (!opener.isConnected) return false;
  return !focusLeftTheTrap;
}

/**
 * 同时挂着好几个陷阱时，谁的 `Tab` 说话算（Task 19 评审 N4）。
 *
 * 判据是「**登记顺序的最后一个是哪一个**」：后来的那个是更内层的那一层（A 弹出 B，B 后挂载），
 * 于是最内层赢。外层必须**整体让路**而不是「两个人都把手 `preventDefault()` 掉再各自发一次 `focus()`」
 * —— 那种写法看起来「反正焦点最后落在谁手里都一样」，实际是每次 `Tab` 走两格。
 * 今天三个弹层互斥，两个陷阱同时在场只在程序改状态时出现；这条判据是把「以后允许叠弹层」这件事
 * 提前钉住的代价最小的一种写法（纯函数，`focusTrap.test.ts` 直接钉它）。
 */
export function isInnermostTrap<T>(stack: readonly T[], root: T): boolean {
  return stack.length > 0 && stack[stack.length - 1] === root;
}

function focusablesIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
}

/**
 * 此刻聚焦着的那个元素（`body` 算「没有」）。
 *
 * 第一行那个 `typeof` 不是摆设：`render.test.tsx` 用 `renderToStaticMarkup` 在服务端渲染过这张卡，
 * 那里既没有 `document` 也没有 `HTMLElement`，而 `x instanceof HTMLElement` 连**右操作数**都要取值，
 * 少这一行 SSR 直接 `ReferenceError: HTMLElement is not defined`（第一版就是这么红的）。
 */
function currentFocus(): HTMLElement | null {
  if (typeof HTMLElement === "undefined") return null;
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * 当前在场的陷阱，按挂载顺序（**末尾 = 最内层**）。见 `isInnermostTrap`。
 * 模块级而不是 context：它管的是一对 DOM 键处理器之间的让路，而让路这件事发生在 React 之外
 * （document 的捕获阶段），套一层 provider 只会让「谁登记了」这件事多一处要看的地方。
 * 与 `store.ts` 的 `openModals` 同一类：模块级、只由本模块的 effect 增删、整页一份。
 */
const traps: HTMLElement[] = [];

/**
 * @param titleId 卡片标题的 id（`aria-labelledby`）。它同时是「现在是哪一页」的标识：结算页与关卡表页
 * 换页时 `titleId` 变，`useEffect` 才重跑、把焦点交给新页的主操作（见文件头最后一段）。
 * @param onEscape `Esc` 算什么由调用方定（见上面「键盘出口」那条）。
 * @param onBackdrop 点遮罩空白处（目标卡拿它当「开始」）。只有点到遮罩本身才算，点到卡片里面不算。
 */
export function FocusTrap({
  titleId,
  onEscape,
  onBackdrop,
  children,
}: {
  titleId: string;
  onEscape?: () => void;
  onBackdrop?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  /**
   * 打开这张卡**之前**聚焦着的那一格（评审 N1 的归还目标）。`null` = 那一刻焦点在 `body` 上，没东西可还；
   * `undefined` = 还没记（只有首次渲染这一趟会走下面那个 `if`）。
   *
   * **记的时机是首次渲染，不是 effect**，两个理由都是实测出来的（`task-20-report.md` §Step 4）：
   * - effect 里抓太晚：同一趟 effect 里后面那条就会把焦点交给卡片里的主操作，声明顺序只在第一遍可靠；
   * - StrictMode（dev）会把 effect **再跑一遍**，第二遍抓到的是弹层自己那一格 → 那一格跟着卡片一起卸载
   *   → `isConnected` 为假 → 永远不归还。上一版就是这样，量到的结果是关掉卡片后焦点掉回 `body`。
   * 渲染期只**读** `document.activeElement`（不写），读法见 `currentFocus`（服务端没有 DOM，那里挡了一眼）。
   */
  const openerRef = useRef<HTMLElement | null | undefined>(undefined);
  if (openerRef.current === undefined) openerRef.current = currentFocus();

  // 只在卸载这一趟里归还（**不跟着 `titleId`**）：换页是「同一个弹层换了内容」，不是关掉 ——
  // 跟着 titleId 走的话每次换页都先把焦点甩回背景一次再抓回来，读屏会念两句。
  // 实测（`task-20-report.md` §Step 4：结算卡 → 关卡表 → `Esc`）：换页之后焦点落在**新页的主操作**上
  // （关卡表页 = 「返回」，回到结算页 = 「下一关」），不是落在「打开关卡表的那一格」上。
  // 这是有意的：那一格还在卡片里、还在屏幕上，而新页的主操作是玩家此刻最可能要按的东西；
  // 真正需要归还的是整个弹层消失那一次（下面这条 cleanup）。
  // `root` 在挂载这一刻抓下来 —— 卸载时的 `ref.current` 可能已经被 React 摘成 `null` 了。
  useEffect(() => {
    const root = ref.current;
    return () => {
      // StrictMode 的那次「假卸载」DOM 是留着的，真卸载才会摘走。只认真卸载才归还，
      // 否则 dev 下每次挂载都会先把焦点甩回背景一次（读屏念两句，还会把下面那条判据的来源搅浑）。
      if (root === null || root.isConnected) return;
      // 此刻这一棵子树已经摘掉了：浏览器在焦点所在节点被移除时会把焦点退回 `body`，
      // 所以「掉到 body」正是本条要接住的那种掉落，不能算「玩家自己走开了」。
      const active = document.activeElement;
      const dropped = active === null || active === document.body || active === document.documentElement;
      const insideTrap = active instanceof HTMLElement && root.contains(active);
      const opener = openerRef.current;
      // `opener` 有可能正是这个陷阱自己上一趟 focus 过的元素（多页弹层复用同一条 fiber），那时它已经
      // 跟着上一页一起断开 → `shouldRestoreFocus` 第二条把它挡掉。
      if (opener === null || opener === undefined) return;
      if (!shouldRestoreFocus(opener, !(dropped || insideTrap))) return;
      // **下一帧**才还，不当场还。当场还是空操作：`modalOpen` 变假 → `HudBackdrop` 摘掉 `.hud-bg` 的
      // `inert` 是**另一条 effect**，排在陷阱的 cleanup 之后，而 inert 子树里的元素 `focus()` 什么都不做。
      // 实测（`task-20-report.md` §Step 4）：cleanup 跑的那一刻 `bgInert` 仍是 `true`，当场 focus 必然空手而归。
      // 下一帧 inert 必已摘掉（React 在 paint 之前就把那次提交做完了），一帧的延迟玩家看不出来。
      requestAnimationFrame(() => {
        // 只把焦点从「无家可归」那里接回来：这一帧里要是玩家自己点到 / Tab 到了别的真元素，那是他选的位子。
        const now = document.activeElement;
        if (now === null || now === document.body || now === document.documentElement) opener.focus();
      });
    };
  }, []);

  useEffect(() => {
    const root = ref.current;
    if (root === null) return;
    // 登记进「在场陷阱」这一列，登记顺序 = 嵌套顺序，末尾那个是最内层（评审 N4）。
    traps.push(root);
    // 打开（或换页）那一刻：焦点交给标了 `data-autofocus` 的那一格，没标就退到第一个可聚焦元素。
    // 读屏用户听到的第一句因此永远是主操作，不是卡片里的一段说明文字。
    const primary = root.querySelector<HTMLElement>("[data-autofocus]:not([disabled])");
    (primary ?? focusablesIn(root)[0] ?? null)?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || e.ctrlKey || e.metaKey || e.altKey) return; // 组合键留给浏览器与系统
      // 两个陷阱同时在省时**只有最内层那一个**管 `Tab`（评审 N4）。判据要在任何 `preventDefault()`
      // 之前问：外层让路就让它彻底不让，别留下「两个人各 preventDefault 一次、各 focus 一次」的
      // 那种每次 Tab 走两格的行为。
      if (!isInnermostTrap(traps, root)) return;
      const items = focusablesIn(root);
      // `activeElement` 不是 `HTMLElement`（换页那一刻它是 `body`，理论上还可能是 SVG 元素）→ 当作「不在
      // 这一屏里」，也就是 -1，`nextFocusIndex` 因此把人接回第一格 / 最后一格。
      const active = document.activeElement;
      const current = active instanceof HTMLElement ? items.indexOf(active) : -1;
      const next = nextFocusIndex(items.length, current, e.shiftKey);
      if (next < 0) return; // 一屏都没有可聚焦的东西：不抢按键，留给浏览器
      e.preventDefault();
      items[next].focus();
    };
    // **document 的捕获阶段**，不是这张卡上：焦点掉到弹层外面时（换页那一格被卸载、`body` 接手），
    // 按键事件的 target 是 `body`，根本不会经过这张卡，只挂卡上就接不到那一次 Tab。
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      // 退场就销号。按身份摘而不是 `pop()`：换页时两条 effect 的先后顺序不由我们定，
      // 万一哪天有两个陷阱同一次提交里换页，`pop()` 会摘错别人的那个（`indexOf` 找错就是 -1， splice 无事发生）。
      const at = traps.indexOf(root);
      if (at >= 0) traps.splice(at, 1);
    };
  }, [titleId]);

  return (
    <div
      ref={ref}
      className="scrim"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onPointerDown={(e) => {
        // `target === currentTarget` 才算点到遮罩空白处：点到卡片里面任何一格都不会触发。
        if (e.target === e.currentTarget) onBackdrop?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onEscape?.();
      }}
    >
      {children}
    </div>
  );
}
