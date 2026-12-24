import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * **只有读文件才能查得到的界面不变量**（Task 20）。
 *
 * 本仓库的测试跑在 `environment: "node"`（没有 jsdom，也没有 DOM 全局），所以有两类东西一直没人管：
 *
 * 1. **弹层与棋盘之间那道屏障其实是一条 CSS**（`.scrim` 的 `pointer-events: auto` + `z-index`）。
 *    Task 20 已经把同一条规则也写进了规则层（`store.ts` 的 `canAcceptBoardInput` 现在认 `modalOpen`，
 *    `store.test.ts` 钉着），所以**状态**不再依赖 CSS；但**卡片本身能不能点**仍然只有这条规则说了算，
 *    而它一改（比如有人为了「让某个按钮好点」把 `pointer-events` 换成 `none`）全测试照绿、
 *    玩家却按不动「开始」—— 于是把这行声明钉在这里。
 *    两条判据是互补的，不是重复：规则层那道挡住「棋盘在遮罩背后被改」，这一条挡住「弹层自己失灵」。
 * 2. **`FocusTrap` 少写一个 `onEscape` 是静默的**：读屏用户走进一张没有出口的卡里，测试全绿。
 *    所以扫一遍每一处 `<FocusTrap>`：要么带 `onEscape=`，要么在紧挨着它的上方写上
 *    `键盘出口豁免：` 加自己的理由 —— 豁免必须是**主动写下来的决定**，不能是漏写。
 *
 * 这两条都写成「读源码 + 读 CSS」而不是行为测试：行为的那一半要 DOM（`render.test.tsx` 用
 * `react-dom/server` 能钉的是结构，不是指针命中），而这里钉的是**声明**，声明写错就是错，
 * 不需要浏览器也判得出来。
 */

const SRC = fileURLToPath(new URL("../../", import.meta.url));
const STYLES = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

/** `src` 目录下所有 `.tsx`（跳过 `src/test`：那里的字符串是测试文本，不是界面代码）。 */
function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "test") tsxFiles(full, out);
    } else if (entry.name.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

/**
 * 取一条顶层规则的整个声明块。选择器必须**独占行首**，所以查 `.hud` 不会匹到 `.hud-bg`，
 * 查 `.scrim` 不会匹到 `.card .scrim` 那种类组合。
 */
function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, "m").exec(STYLES);
  expect(m, `styles.css 里找不到顶层规则「${selector}」（它被挪进嵌套块或改名了？）`).not.toBeNull();
  return m![1];
}

describe("CSS 里那几行 Load-bearing 的声明（弹层屏障与层叠）", () => {
  it(".scrim 吃指针、盖满画面、压在 HUD 上面 —— 它就是「弹层开着时棋盘点不动」那句话", () => {
    const b = ruleBody(".scrim");
    expect(b).toMatch(/pointer-events:\s*auto/);
    expect(b).toMatch(/position:\s*absolute/);
    expect(b).toMatch(/inset:\s*0/);
    expect(b).toMatch(/z-index:\s*20/);
  });

  it(".hud 整层一个指针事件都不吃（否则转镜头与拖宝石一起失灵，Task 15 报告 §6 合同 #1）", () => {
    const b = ruleBody(".hud");
    expect(b).toMatch(/pointer-events:\s*none/);
    expect(b).toMatch(/position:\s*absolute/);
    expect(b).toMatch(/inset:\s*0/);
  });

  it(".hud-bg（挂着 inert 的那块壳）不生成盒子，也不许自己接指针", () => {
    const b = ruleBody(".hud-bg");
    // `display: contents` 是 `HudBackdrop.tsx` 里量过的：这一层要存在但不能有盒子，
    // 否则里面的 .hud-cluster / .controls 全是相对 .hud 绝对定位的，等于整层 HUD 重排一遍。
    expect(b).toMatch(/display:\s*contents/);
  });

  it("toast 压在遮罩上面（30 > 20）且不接指针 —— 「已自动降低画质」在弹层开着时也看得见", () => {
    const b = ruleBody(".toast");
    expect(b).toMatch(/pointer-events:\s*none/);
    const toastZ = Number(/z-index:\s*(\d+)/.exec(b)?.[1] ?? -1);
    const scrimZ = Number(/z-index:\s*(\d+)/.exec(ruleBody(".scrim"))?.[1] ?? -1);
    expect(toastZ).toBeGreaterThan(scrimZ);
  });
});

describe("每一处 <FocusTrap> 都给出能按下去的键盘出口", () => {
  const EXEMPT = "键盘出口豁免";
  const files = tsxFiles(SRC).map((f) => [f, readFileSync(f, "utf8")] as const);

  /** 这一处 `<FocusTrap>` 是真 JSX 还是注释里的散文？本仓库的注释一律 ` * ` / `//` 开头，看行首就够。 */
  const isComment = (src: string, at: number): boolean => {
    const lineStart = src.lastIndexOf("\n", at) + 1;
    const head = src.slice(lineStart, at).trimStart();
    return head.startsWith("*") || head.startsWith("//") || head.startsWith("/*");
  };

  const traps = files
    .flatMap(([f, src]) => [...src.matchAll(/<FocusTrap\b[^>]*/g)].map((m) => ({ file: f, tag: m[0], at: m.index ?? 0, src })))
    .filter((t) => !isComment(t.src, t.at));

  it("扫到了该扫的数量（这一条是防「扫描本身失灵」：一处都扫不到 = 正则或目录写错了）", () => {
    // LevelIntro 1 处 + ResultModal 2 处（结算页 / 关卡表页）+ ContextLost 1 处
    expect(traps.length).toBeGreaterThanOrEqual(4);
    expect(new Set(traps.map((t) => t.file)).size).toBeGreaterThanOrEqual(3);
  });

  it("要么带 onEscape=，要么在紧邻上方写明「键盘出口豁免：」+ 理由", () => {
    for (const t of traps) {
      const hasEscape = /onEscape=/.test(t.tag);
      // 只看它前面那 700 个字符：豁免必须**贴着**这一处写，写在文件另一头不算（复制粘贴时会跟着走）
      const exempt = t.src.slice(Math.max(0, t.at - 700), t.at).includes(EXEMPT);
      expect(hasEscape || exempt, `${t.file.slice(SRC.length)}: <FocusTrap …> 既没有 onEscape，也没写「${EXEMPT}」`).toBe(true);
    }
  });

  it("没有任何一处用正数 tabIndex 把 Tab 顺序钉死（Tab 顺序 = DOM 顺序，Review Focus #6）", () => {
    const offenders = files
      .filter(([, src]) => /tabIndex\s*=/.test(src))
      .map(([f]) => f.slice(SRC.length));
    expect(offenders).toEqual([]);
  });

  it("界面层不许出现外部资源引用（零外部请求这条硬约束，错误卡与丢上下文卡都只许 DOM + CSS）", () => {
    const offenders: string[] = [];
    for (const [, src] of files) {
      for (const m of src.matchAll(/(?:https?:)?\/\/[^\s"'`)]+/g)) {
        // 注释里的网址（文档出处）不算，只看出现在 JSX/字符串位置的那些：这里更严一点，直接列出来人工过目
        if (/^https?:\/\//.test(m[0])) offenders.push(m[0]);
      }
      if (/<img\b|<link\b|@import|url\(\s*["']?https?:/i.test(src)) offenders.push("外部资源标签/URL 引用");
    }
    expect(offenders).toEqual([]);
  });
});
