import { describe, it, expect } from "vitest";
// 只 import 纯算式那三个：本仓库的测试跑在 `environment: "node"`，`FocusTrap` 组件本体要 DOM 才测得动，
// 而它的**外壳语义**（role/aria-modal）由 `render.test.tsx` 用 renderToStaticMarkup 钉。
import { isInnermostTrap, nextFocusIndex, shouldRestoreFocus } from "../../ui/FocusTrap";

/**
 * 弹层里 `Tab` / `Shift+Tab` 那个环的算术（Task 19 评审 I3）。
 *
 * 本仓库的测试跑在 `environment: "node"`（没有 jsdom），所以这里钉不了「焦点真的停在某格上」——
 * 那一半是浏览器行为（`task-19-report.md` 的 fix round 1 有 CDP 实测）。留在这儿钉的是**最容易错、
 * 又最难靠眼看发现**的那部分：环的边界。错一格的表现为「按到最后一格再按回不到第一个」或
 * 「Shift+Tab 从第一格跳到中间」，人在屏幕上要按很多次才看得出来，而这三行算术一眼看不出来。
 */
describe("nextFocusIndex（弹层内的 Tab 环）", () => {
  it("没有可聚焦元素时给 -1 —— 调用方据此**不抢**这个按键", () => {
    expect(nextFocusIndex(0, 0, false)).toBe(-1);
    expect(nextFocusIndex(0, -1, true)).toBe(-1);
    expect(nextFocusIndex(-3, 1, false)).toBe(-1); // 脏 count 也不能算出个下标去越界
  });

  it("焦点不在这屏里（-1，换页那一刻就是这样）→ 前进落第一格、后退落最后一格", () => {
    expect(nextFocusIndex(3, -1, false)).toBe(0);
    expect(nextFocusIndex(3, -1, true)).toBe(2);
    expect(nextFocusIndex(1, -1, true)).toBe(0); // 只有一格时两个方向都是它
  });

  it("正反都成环：末尾再按回开头，开头 Shift+Tab 回末尾", () => {
    expect(nextFocusIndex(3, 0, false)).toBe(1);
    expect(nextFocusIndex(3, 1, false)).toBe(2);
    expect(nextFocusIndex(3, 2, false)).toBe(0); // ←  wrap：漏掉 `% count` 就是这里出 3
    expect(nextFocusIndex(3, 0, true)).toBe(2); // ←  wrap：漏掉 `+ count` 就是这里出 -1
    expect(nextFocusIndex(3, 2, true)).toBe(1);
  });

  it("只有一格时两个方向都留在原地（结算卡在最后一关禁用「下一关」就是这个形状）", () => {
    expect(nextFocusIndex(1, 0, false)).toBe(0);
    expect(nextFocusIndex(1, 0, true)).toBe(0);
  });

  it("走满一圈：每格恰好一次、不重不漏（关卡表解锁到第 6 关时的六格）", () => {
    const count = 6;
    const seen: number[] = [];
    let cur = 0;
    for (let i = 0; i < count; i++) {
      cur = nextFocusIndex(count, cur, false);
      seen.push(cur);
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 0]);
    const back: number[] = [];
    cur = 0;
    for (let i = 0; i < count; i++) {
      cur = nextFocusIndex(count, cur, true);
      back.push(cur);
    }
    expect(back).toEqual([5, 4, 3, 2, 1, 0]);
  });
});

/**
 * 关掉弹层那一刻的焦点归还（Task 19 评审 N1）。
 *
 * 这里的「元素」是 `{ isConnected }` 这样的普通对象 —— 那正是 `shouldRestoreFocus` 声明的形状。
 * **故意不造假 DOM**：判据的全部内容就是「还不还」这一个布尔，把它写成只依赖 `isConnected` 之后，
 * 它在 node 里就是可钉的；造一个 `focus()` 计数器的假元素只会钉住假 DOM 的行为。
 * 真正的 `focus()` 调用那一半是浏览器行为，由 CDP 实测钉（见 task-20-report.md）。
 */
describe("shouldRestoreFocus（弹层关闭时焦点归还）", () => {
  const el = (isConnected: boolean) => ({ isConnected });

  it("打开前焦点在 body 上（opener 为 null）→ 什么都不做，不硬造一个焦点", () => {
    expect(shouldRestoreFocus(null, false)).toBe(false);
    expect(shouldRestoreFocus(null, true)).toBe(false);
  });

  it("原先那一格已经跟着上一页卸载 → 不还（focus() 一个不在文档里的节点是空操作，明说不做更好读）", () => {
    // 真实场景：结算卡里按「关卡表」→ 焦点在 `关卡表` 按钮上 → 换页；最后整张卡卸载，
    // 那个按钮早就没了。
    expect(shouldRestoreFocus(el(false), false)).toBe(false);
    expect(shouldRestoreFocus(el(false), true)).toBe(false);
  });

  it("焦点还在卡里 / 掉到了 body（`focusLeftTheTrap` 为假）→ 归还", () => {
    // 「掉到 body」是这条判据存在的理由：卡片连人带着焦点一起被卸载，浏览器把人丢回 body，
    // 下一次 Tab 从文档最头上数起。
    expect(shouldRestoreFocus(el(true), false)).toBe(true);
  });

  it("关闭那一刻焦点已经自己走到弹层外面 → 不抢玩家选的位置", () => {
    expect(shouldRestoreFocus(el(true), true)).toBe(false);
  });

  it("正反两向合起来是一张完整的表：只有「有 opener + 还活着 + 没走开」那一格才 focus", () => {
    const table = [null, el(false), el(true)].map((o) => [shouldRestoreFocus(o, false), shouldRestoreFocus(o, true)]);
    expect(table).toEqual([
      [false, false],
      [false, false],
      [true, false],
    ]);
  });
});

/**
 * 叠层时的让路判据（Task 19 评审 N4）。今天三个弹层互斥，这条只在程序改状态时才有两个陷阱同时在场；
 * 钉它是因为「两条键处理器都跑」的表现（每次 Tab 走两格）在浏览器里极难归因。
 */
describe("isInnermostTrap（叠层时只有最内层管 Tab）", () => {
  it("登记顺序的末尾那个说话算", () => {
    expect(isInnermostTrap(["A"], "A")).toBe(true);
    expect(isInnermostTrap(["A", "B"], "B")).toBe(true); // 后挂载的是更内层
    expect(isInnermostTrap(["A", "B"], "A")).toBe(false); // 外层让路
    expect(isInnermostTrap(["A", "B", "C"], "A")).toBe(false);
    expect(isInnermostTrap(["A", "B", "C"], "C")).toBe(true);
  });

  it("空栈不许让谁「算最内层」（销号销空了之后没人拦 Tab，浏览器自己走）", () => {
    expect(isInnermostTrap([], "A")).toBe(false);
  });

  it("模拟一次完整的进出：B 弹出 → B 接管；B 关掉 → A 重新接管", () => {
    const stack: string[] = [];
    stack.push("A");
    expect(isInnermostTrap(stack, "A")).toBe(true);
    stack.push("B");
    expect(isInnermostTrap(stack, "A")).toBe(false);
    expect(isInnermostTrap(stack, "B")).toBe(true);
    stack.splice(stack.indexOf("B"), 1); // 组件那边就是这个写法（按身份摘，不是 pop）
    expect(isInnermostTrap(stack, "A")).toBe(true);
  });
});
