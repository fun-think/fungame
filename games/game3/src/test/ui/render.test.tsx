import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Controls } from "../../ui/Controls";
import { Hud } from "../../ui/Hud";
import { LevelTable, ResultModal } from "../../ui/ResultModal";
import { LevelIntro } from "../../ui/LevelIntro";
import { Toast } from "../../ui/toast";
import { HudBackdrop } from "../../ui/HudBackdrop";
import { FocusTrap } from "../../ui/FocusTrap";
import {
  ERROR_CARD_ACTION,
  ERROR_CARD_TITLE,
  ErrorBoundary,
  ErrorCard,
  errorCardMessage,
} from "../../ui/ErrorBoundary";
import { CONTEXT_LOST_ACTION, CONTEXT_LOST_TITLE, ContextLostCard } from "../../ui/ContextLost";
import { LEVELS, levelById } from "../../game/levels";

/**
 * DOM 层的**结构**冒烟（Task 16）。不是 jsdom 测试 —— 用 `react-dom/server` 在 node 里静态渲染，
 * 不开浏览器、不加 dev 依赖（`react-dom` 本来就是 dependency）。
 *
 * **只测结构，不测状态**：zustand v5 的服务端快照是 `selector(api.getInitialState())`
 * （`node_modules/zustand/esm/react.mjs:9`，CJS 那份是 `node_modules/zustand/react.js:11`，
 * `useStore` 交给 `useSyncExternalStore` 的第三个实参），所以 `renderToStaticMarkup` 永远渲染
 * **初始 state**，测试里怎么 `startLevel` / `setState` 都改变不了它。**这条直接限制了这里能钉什么**：
 * 「弹层开着时背景整块 `inert`」那种运行时行为在这里只能钉反面（没弹层时不许有 `inert`），
 * 正面由 `store.test.ts` 钉 `modalOpen` 本身 + 浏览器实测钉 DOM。带状态的行为由
 * `format.test.ts`（纯函数）+ `store.test.ts`（状态机）钉，视觉与交互由人工验收钉。
 *
 * 这里钉的是 Review Focus #6 那半条能被机器检查的部分：控件全是真 `<button>` / `<input>`、
 * 每个都带 `aria-label`、滑杆的区间与 `SPREAD_MIN/MAX` 同源、没有任何 `tabIndex`（`Tab` 顺序就是
 * DOM 顺序，不许有人拿正数把它钉死）。状态相关的断言（第几关、进度）在这里一律不可用。
 *
 * 因此本文件**故意不做任何 fixture**：以前有一句 `beforeAll(startLevel(1, 42))`，看起来像准备工作，
 * 实际对任何断言都没有影响（SSR 读的就是初始 state，而初始 state 恰好也是第 1 关）—— 一句假装在
 * 干活的代码比没有代码更糟，删了。下面的断言全部按「初始 state」写：levelId 1、`emptyTally(4)`、
 * `spread` 1.35、`tapMode` false、`toast` null。
 */

describe("Controls 的可访问性结构", () => {
  const html = () => renderToStaticMarkup(<Controls />);

  // Task 19 加了「泛光」复选框（裁定 1），可聚焦元素从 5 个变 6 个：这一排的控件表是
  // 滑杆 / 复位视角 / 提示 / 重开 / 点选模式 / 泛光。再加控件就是要在这里 +1，同时 Review Focus #6
  // 那条「每个都要有可访问名」的断言自动跟着管到它。
  it("三个按钮 + 滑杆 + 两个复选框，全是真控件且都带 aria-label", () => {
    const h = html();
    expect(h.match(/<button /g)?.length).toBe(3);
    expect(h.match(/type="range"/g)?.length).toBe(1);
    expect(h.match(/type="checkbox"/g)?.length).toBe(2);
    // 可聚焦的东西一共 6 个：button×3 + input×3，逐个都要有可访问名
    const focusables = [...h.matchAll(/<(button|input)\b[^>]*>/g)].map((m) => m[0]);
    expect(focusables.length).toBe(6);
    for (const el of focusables) expect(el).toContain("aria-label=");
    // 不许有人用正数 tabindex 把 Tab 顺序钉死（0 / 省略才跟着 DOM 顺序走）
    expect(h).not.toMatch(/tabindex="[1-9]/);
  });

  it("按钮一律 type=button，免得将来被塞进 form 时变成提交按钮", () => {
    for (const el of [...html().matchAll(/<button\b[^>]*>/g)].map((m) => m[0])) {
      expect(el).toContain('type="button"');
    }
  });

  it("滑杆区间与 store 的夹紧常量同源，值来自 spread", () => {
    const h = html();
    expect(h).toContain('min="1"'); // SPREAD_MIN
    expect(h).toContain('max="2.2"'); // SPREAD_MAX
    expect(h).toContain('step="0.05"');
    expect(h).toContain('value="1.35"'); // 初始 spread（SSR 读的就是初始 state）
    // 快捷键提示写在 aria-keyshortcuts 上，与 App.useBoardKeys 的实际绑定一致
    expect(h).toContain('aria-keyshortcuts="V"');
    expect(h).toContain('aria-keyshortcuts="Space"');
    expect(h).toContain('aria-keyshortcuts="R"');
  });
});

describe("HUD / Toast 的渲染结构", () => {
  it("HUD 三块 + 关卡行 + 每条目标一根进度条", () => {
    const h = renderToStaticMarkup(<Hud />);
    expect(h).toContain("CUBEFALL / 立方坠落");
    const first = levelById(1);
    expect(h).toContain(`第 ${first.id} 关 / 共 ${LEVELS.length} 关 · ${first.name}`);
    // SSR 恒定渲染初始 state（第 1 关）：目标条数 + 顶部中间那根三星门标条
    expect(h.match(/role="progressbar"/g)?.length).toBe(first.targets.length + 1);
    expect(h.match(/<section /g)?.length).toBe(3);
    expect(h).not.toContain("undefined");
    expect(h).not.toContain("NaN");
  });

  it("每条进度条都有可访问名与数值（role=progressbar 没名字就是读屏里的哑元素）", () => {
    for (const el of [...renderToStaticMarkup(<Hud />).matchAll(/<div class="bar"[^>]*>/g)].map((m) => m[0])) {
      expect(el).toContain('role="progressbar"');
      expect(el).toContain('aria-label="');
      expect(el).toMatch(/aria-valuenow="\d+"/);
    }
  });

  it("目标进度条的可访问名是 objectiveView 那句整句（含「已消/需求」，不是「标签+进度」）", () => {
    // 色块 aria-hidden、第 6 关的三种宝石名只存在于 `ObjectiveView.aria` 里，所以这句要是没接到
    // `Bar` 上，读屏用户听到的就只有「每种各消除进度 40%」——不知道是哪三种。
    // 第 1 关初始 state（emptyTally(4)）→ 已消 0 / 需求 25。
    expect(renderToStaticMarkup(<Hud />)).toContain('aria-label="消除任意方块 0/25"');
  });

  it("toast 为空时什么都不渲染（不许留一个空盒子挡画面）", () => {
    expect(renderToStaticMarkup(<Toast />)).toBe("");
  });

  // 评审 I3 的背景那一半（`HudBackdrop`）。SSR 只能渲染初始 state，所以这里钉的是**反面**：
  // 「没有弹层占屏时不许有 inert」—— 谁把它写成常驻属性，控制面板整排就从 Tab 序里消失，这条立刻红。
  // 「弹层开着时确实有 inert」那一半是运行时行为，由浏览器实测钉（task-19-report.md 的 fix round 1）。
  it("背景壳在没有弹层占屏时不带 inert，也照样把子内容渲染出来", () => {
    const h = renderToStaticMarkup(
      <HudBackdrop>
        <Controls />
      </HudBackdrop>,
    );
    expect(h).not.toContain("inert");
    expect(h).toContain('class="hud-bg"');
    expect(h).toContain("ctl-spread"); // 这层壳不许吃掉任何东西
  });
});

describe("关卡表的结构与锁（Task 19）", () => {
  // `LevelTable` 是纯展示组件（props 进，不订 store），所以它是这三个弹层里唯一能被 SSR 钉住的一块。
  // `ResultModal` / `LevelIntro` 关着的时候返回 null，这条同样测得到：见下面那两条。
  const table = (unlocked: number, stars: Record<number, number> = {}, cur = 1) =>
    renderToStaticMarkup(
      <LevelTable unlocked={unlocked} stars={stars} cur={cur} onPick={() => {}} onBack={() => {}} />,
    );

  it("六个关卡格 + 一个返回，全是 type=button；关卡格各自带 aria-label", () => {
    const btns = [...table(2).matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
    // 六个关卡格 + 卡片底部那个「返回」。返回**不需要** aria-label —— 「返回」两个字的文本就是
    // 它的可访问名；关卡格反过来很需要，因为格内文字是碎开的（编号 / 名称 / 星或锁），只读文本
    // 拼不出一句完整的话。
    expect(btns.length).toBe(LEVELS.length + 1);
    const cells = btns.filter((el) => el.includes("lv-btn"));
    expect(cells.length).toBe(LEVELS.length);
    for (const el of cells) {
      expect(el).toContain('type="button"');
      expect(el).toContain('aria-label="');
    }
    expect(table(2)).not.toMatch(/tabindex="[1-9]/);
  });

  it("没解锁的一律 disabled，并画着锁 + 写着「未解锁」（不只靠颜色）", () => {
    const locked = LEVELS.length - 2;
    const h = table(2);
    expect(h.match(/disabled=""/g)?.length).toBe(locked);
    expect(h.match(/class="lock"/g)?.length).toBe(locked); // 纯 CSS 画的锁，无图片无图标字体
    expect(h.match(/class="lv-state">未解锁</g)?.length).toBe(locked);
    expect(h).toContain("第 1 关 初见立方，0 星"); // 已解锁但没星记录 → 明写 0 星，不给空串
    expect(h).toContain("第 3 关 外壳，未解锁"); // 锁着的按钮 aria-label 自己说清为什么点不动
  });

  it("解锁到最后一关时一个都不禁用；当前关带 aria-current", () => {
    expect(table(LEVELS.length)).not.toContain("disabled");
    const h = table(3, { 1: 3 }, 3);
    expect(h.match(/aria-current="true"/g)?.length).toBe(1);
    expect(h).toContain('class="lv-btn cur"');
    // unlocked 比关卡表还长（脏存档）也不会漏出什么怪东西：组件自己夹在 LEVELS.length
    // （store 那边 parseSave 已经夹过，这里是弹层自己的第二道）
    expect(table(999)).not.toContain("disabled");
  });

  // 评审 I3 的静态那一半：`aria-modal` 那句承诺现在由 `FocusTrap` 与焦点陷阱一起给（浏览器里
  // Tab / Shift+Tab 走不出去、背景 inert，见 task-19-report.md 的 fix round 1）。这里钉得住的是
  // 「每张卡都真的挂上了对话框语义」与「初始焦点标在哪一格」。
  it("关卡表是一张 aria-modal 对话框，初始焦点标记只在「返回」上，不在任何一个关卡格上", () => {
    const h = table(2);
    expect(h).toContain('role="dialog"');
    expect(h).toContain('aria-modal="true"');
    expect(h.match(/aria-labelledby="table-title"/g)?.length).toBe(1);
    // 有且只有一格带 `data-autofocus`：两格都标的话初始焦点取决于 DOM 顺序（`FocusTrap` 取第一个匹配）
    const marked = [...table(2).matchAll(/<button\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((el) => el.includes("data-autofocus"));
    expect(marked.length).toBe(1);
    // 落在「返回」上。落在关卡格上 = 一进关卡表就可能一个回车误开另一关。
    expect(marked[0]).not.toContain("lv-btn");
  });

  it("两个弹层在「没有打开」这个状态下渲染空字符串 —— 遮罩不常驻，画布的指针才不会被吃掉", () => {
    // SSR 只跑渲染、不跑 effect：`ResultModal` 因为初始 status 是 playing 而闭着，
    // `LevelIntro` 因为那个「要不要弹」的决定写在 effect 里而还没弹。两者都必须是一片空白 ——
    // 一个 `display: none` 的常驻遮罩在这里过得去这条，却会把转镜头与拖宝石一起废掉。
    expect(renderToStaticMarkup(<ResultModal />)).toBe("");
    expect(renderToStaticMarkup(<LevelIntro />)).toBe("");
  });
});

/* ------------------------------------------------------------------ 画面上的文字（Task 20 item D）
 *
 * `9f1d06e` 那次浏览器验收看见目标卡里印着三行蓝色的源码注释 —— 它们是 JSX **子节点**位置的 `//`
 * 注释（没包在花括号里），React 老老实实当文字渲染了出来。当时 391 条测试全绿，因为这个文件里的
 * 每一条断言问的都是「该有的标签在不在」，没有一条问「**多出来的文字是什么**」。
 * 下面这一组就是把那一类 bug 钉住：把渲染结果按「看得见的文字」过一遍，注释标记与标识符一律不许出现。
 */

/** 只留**画面上看得见**的文字：标签连同属性整段换成换行（aria-label 里的内容不是「画面上的字」）。 */
function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "\n")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s !== "")
    .join("\n");
}

/**
 * 允许出现在画面上的拉丁字母词（其余任何拉丁词都说明有注释漏进了子节点）。
 * `CUBEFALL` 是品牌角标，`GPU` 是丢上下文卡里那句「GPU 上下文」，`D` 是「3D 画面」里的第三个字符
 * —— 判据只看「有没有拉丁词」，分不清品牌名和变量名，所以这张白名单就是它的全部宽容度：
 * 想加词，先想清楚那句话是不是给人看的。
 */
const LATIN_ALLOWED = new Set(["CUBEFALL", "GPU", "D"]);

const frames: ReadonlyArray<readonly [string, () => string]> = [
  ["Hud", () => renderToStaticMarkup(<Hud />)],
  ["Controls", () => renderToStaticMarkup(<Controls />)],
  // `stars` 是必填的 `Record<number, number>`：漏了它 `LevelTable` 会在 SSR 里抛（`stars[lv.id]`），
  // 第一次就栽在这儿 —— 记录一下，别把「渲染抛错」当成「断言写错了」。
  ["LevelTable（解锁 2 关，一星没有）", () => renderToStaticMarkup(<LevelTable unlocked={2} stars={{}} cur={1} onPick={() => {}} onBack={() => {}} />)],
  ["LevelTable（解锁到第 6 关，带星级）", () => renderToStaticMarkup(<LevelTable unlocked={6} stars={{ 1: 3, 2: 1, 3: 2 }} cur={4} onPick={() => {}} onBack={() => {}} />)],
  ["ErrorCard", () => renderToStaticMarkup(<ErrorCard error={new Error("连锁超过了四十层")} onRetry={() => {}} />)],
  ["ContextLostCard", () => renderToStaticMarkup(<ContextLostCard onRestore={() => {}} />)],
  [
    "HudBackdrop(Hud + Controls)",
    () => renderToStaticMarkup(
      <HudBackdrop>
        <Hud />
        <Controls />
      </HudBackdrop>,
    ),
  ],
];

describe("画面上不许出现源码注释或标识符（9f1d06e 那一类回归）", () => {
  it("每一帧都有内容（否则下面的断言会因为「什么都没渲染」而空过）", () => {
    for (const [name, fn] of frames) {
      expect(visibleText(fn()).length, `${name} 渲染不出任何文字`).toBeGreaterThan(0);
    }
  });

  it("没有注释标记：`//`、`/*`、`*/` 一个都不许出现在文字里", () => {
    for (const [name, fn] of frames) {
      const text = visibleText(fn());
      for (const marker of ["//", "/*", "*/", "<!--"]) {
        expect(text.includes(marker), `${name} 的画面文字里出现了注释标记 ${marker}：\n${text}`).toBe(false);
      }
    }
  });

  it("没有标识符：看得见的拉丁字母词只许是品牌名那一类（注释里的 `objectiveView` 就是这么露馅的）", () => {
    for (const [name, fn] of frames) {
      const text = visibleText(fn());
      const stray = [...text.matchAll(/[A-Za-z][A-Za-z0-9]*/g)]
        .map((m) => m[0])
        .filter((t) => !LATIN_ALLOWED.has(t));
      expect(stray, `${name} 的画面文字里混进了标识符 ${JSON.stringify(stray)}：\n${text}`).toEqual([]);
    }
  });

  it("反向自证：把 `9f1d06e` 那一行原文喂给判据，它必须报出来", () => {
    // 这一条是给上面两条上保险：如果哪天 `visibleText` 写错把文字全剥光了，前两条会永远「通过」。
    const bug = "<li><div>消除任意方块</div>// aria 用 objectiveView 给的整句</li>";
    const text = visibleText(bug);
    expect(text.includes("//")).toBe(true);
    expect(/[A-Za-z][A-Za-z0-9]*/.test(text.replace("CUBEFALL", ""))).toBe(true);
  });
});

describe("Task 20 的两张卡与共用外壳", () => {
  it("错误卡：出错了 + message + 刷新重试，`role=alertdialog` 且带可访问名", () => {
    const h = renderToStaticMarkup(<ErrorCard error={new Error("chain overflow: 连锁超过 40 层")} onRetry={() => {}} />);
    expect(h).toContain('role="alertdialog"');
    expect(h).toContain('aria-modal="true"');
    expect(h).toContain('aria-labelledby="fatal-title"');
    expect(h).toContain('aria-describedby="fatal-detail"'); // 那句 message 得能被读出来
    expect(h).toContain(`>${ERROR_CARD_TITLE}<`);
    expect(h).toContain("chain overflow: 连锁超过 40 层");
    expect(h).toContain(`>${ERROR_CARD_ACTION}<`);
    // 零外部请求：卡片只许 DOM + CSS
    expect(h).not.toMatch(/<img\b|<link\b|src="/);
  });

  it("非 Error 的 throw 不许被印成 [object Object] 或 undefined", () => {
    expect(errorCardMessage(new Error("就是这句"))).toBe("就是这句");
    expect(errorCardMessage("字符串抛错")).toBe("字符串抛错");
    expect(errorCardMessage({ nope: 1 })).not.toContain("[object");
    expect(errorCardMessage(undefined)).not.toContain("undefined");
    expect(errorCardMessage(null)).not.toContain("null");
  });

  it("边界在没有异常时是完全透明的（不吞 children，也不许预先挂上卡片）", () => {
    // 这一条不是废话：边界曾经把「没接住过」写成 `state.error === null`、渲染判据写成
    // `state === null`，两边都成立 ⇒ **首帧就是错误卡**。typecheck 抓不到（`state === null` 在
    // `ErrorState | null` 那个局部标注下合法），只有「正常路径必须还是 children」能抓。
    expect(renderToStaticMarkup(
      <ErrorBoundary>
        <p>children 原样</p>
      </ErrorBoundary>,
    )).toBe("<p>children 原样</p>");
  });

  it("服务端渲染**不跑**错误边界：抛错直接穿出 renderToStaticMarkup（「接住之后变卡片」只能在浏览器里验）", () => {
    // 实测（react-dom 19 的 legacy server renderer）：child 抛错时 `getDerivedStateFromError` 根本不被调用，
    // 错误一路穿出 `renderToStaticMarkup`。所以「抛错 ⇒ 卡片」这一半在 node 里钉不了，只能钉边界**不越权**
    // 的那一半；卡片那一半由 CDP 在真浏览器里验（task-20-report.md 的 Step 4）。
    function Boom(): never {
      throw new Error("链路过深"); // 组件名必须大写开头，否则 TS 把它当 `<boom>` 这种原生标签
    }
    expect(() => renderToStaticMarkup(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )).toThrow("链路过深");
  });

  it("丢上下文卡：显卡上下文丢失 + 恢复，是一张 dialog，初始焦点只在「恢复」上", () => {
    const h = renderToStaticMarkup(<ContextLostCard onRestore={() => {}} />);
    expect(h).toContain('role="dialog"');
    expect(h).toContain('aria-modal="true"');
    expect(h).toContain('aria-labelledby="ctxlost-title"');
    expect(h).toContain(`>${CONTEXT_LOST_TITLE}<`);
    expect(h).toContain(`>${CONTEXT_LOST_ACTION}<`);
    const marked = [...h.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]).filter((el) => el.includes("data-autofocus"));
    expect(marked.length).toBe(1); // 两格都标的话初始焦点取决于 DOM 顺序（FocusTrap 文件头那条纪律）
    expect(h).not.toMatch(/<img\b|<link\b|src="/);
  });

  it("dialog 语义由 `FocusTrap` 外壳给，不由各个弹层自己抄一遍", () => {
    const h = renderToStaticMarkup(
      <FocusTrap titleId="t">
        <button type="button" data-autofocus="">
          好
        </button>
      </FocusTrap>,
    );
    expect(h).toContain('class="scrim"');
    expect(h).toContain('role="dialog"');
    expect(h).toContain('aria-modal="true"');
    expect(h).toContain('aria-labelledby="t"');
  });
});
