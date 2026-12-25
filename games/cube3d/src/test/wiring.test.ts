import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * **接线**的机检（Task 20 评审 I2：算式全被钉住，接线删掉却 431 条全绿）。
 *
 * 评审量的那一格：把 `Effects.tsx` 里那两条 DOM 半边（`visibilitychange` 监听 + 采样点上的
 * `document.visibilityState`）与 `useGameLoop.ts` 的 `try/catch` 一起删掉，全套测试照绿 ——
 * 没有任何测试 import `Effects.tsx`，而 `fxLogic.test.ts` 那条页签往返的用例是**手动**调
 * `invalidatePerfWatch` 的，它钉的是算术，证明不了生产里真有人调它。本轮新加的看门狗
 * （`ui/ErrorBoundary.tsx` 的 `FatalWatchdog`）如果只留纯判据，会一模一样地再犯一次。
 *
 * ## 为什么是「读源码」而不是「挂载组件看效果」
 *
 * 本仓库的测试跑在 `environment: "node"`（`vite.config.ts`），没有 jsdom。要验「监听真的挂上了、
 * 卸载时真的摘了」得真渲染 + 真 DOM，而 `Effects.tsx` 那条探针还得有 WebGL 上下文 ——
 * 造一个假 DOM 只能钉住一个假页面（评审指令里那句「不许在 node 里造假 DOM」）。所以这里钉的是
 * **声明与拓扑**：谁挂了哪条监听、有没有成对摘掉、调用点是不是唯一、看门狗挂在哪一棵子树外面。
 * 「声明被删/被改名」立刻红；「摘了但摘错对象」那种只有运行时才暴露的，留在浏览器实测与验收清单里
 * （见本轮报告的 Follow-up §I2）。
 *
 * ## 每一条都做过变异验证，而且**不许有空转的断言**
 *
 * 三条判据里最容易被写坏的是「扫不到东西就等于全绿」，所以每条 `blockAround` 都带「找不到就红」的
 * 前置断言，末尾还有一条数量下限的防失灵条。此外本轮逐条真删过源码跑红：
 * 摘掉 `visibilitychange` 那两行 + 隐藏帧那一段 → 本文件红；把 `g.tick(dt)` 移出 `try` → 红；
 * 删掉 `isFatalHalted()` 那一句 → 红；删掉两条 `window.addEventListener` → 红。
 *
 * ### 「删掉被测接线必须红」是逐条查过的（上一轮 Important 2）
 *
 * 上一轮抓到一条**空转**的断言：`expect(b.indexOf("markFatalHalted()")).toBeLessThan(b.lastIndexOf("report("))`
 * —— 把 `markFatalHalted()` 整句删掉时 `indexOf` 是 `-1`，`-1 < k` 恒真，于是标题写着「定罪后先按闩再上报」
 * 的那条**照样绿**。本文件里所有 `A.indexOf(x) < B.indexOf(y)` 形状的比较现在都满足两条纪律：
 *
 * 1. 被比的两个索引里，**任何一个变成 `-1`（接线没了）都必须让那条断言红**。做法是要么先
 *    `expect(at).toBeGreaterThanOrEqual(0)`（`:110` / `:84` 那种），要么被比的那一侧本身就是
 *    `blockAround` 的 needle / 前一条 `toMatch` 已经钉住的东西 —— 少了它，红的是那一条，不会静默。
 * 2. 顺序断言不许只靠 `-1` 蒙对：闩那一条现在既钉形状（`if (markFatalHalted()) {`），
 *    也钉「先按闩、再 `report(`」的次序，两条都会因为**删除**而红。
 *
 * ### 改名会把哪几条弄红（读源码机检本身的价，上一轮 Minor 8）
 *
 * 机检钉的是**字面**，所以「行为一字未动、只是改名/换行」也会红。这一轮实测（在 HEAD 的孤立拷贝里改）：
 * `isFatalHalted` 改名 → 2 条红（停表闩那条 + 末尾的防失灵条）；`markFatalHalted` 改名 → 3 条红
 * （`useGameLoop` 的 `if (r)` 那条、看门狗那条、末尾的防失灵条）；`onError` / `onRejection` 改名，或把
 * `window.addEventListener("error", onError)` 拆成多行 → 看门狗那一组 3 条全红。**这些红不是回归**，
 * 是机检的固有灵敏度：确认过接线还在，就照改名把它们一起更新，别当成真坏掉了。
 * （`fatalSignatureOf` 这个名字也是被钉的字面之一。它现在返回的是 `site`（抛出位置）而不是旧的 message
 * 签名，名字里的「Signature」读作「根因键」；真要改名，得连这条文件与 `ErrorBoundary.tsx` 一起改。）
 *
 * ## 否定式机检一律扫 `codeOnly()` 之后的代码（Task 21 评审 M4）
 *
 * 「某个名字不许出现在这个文件里」这类否定式，扫原始字节就等于把解释这条禁令的那句注释一起禁掉 ——
 * 那个文件从此不准在任何散文里提到那个名字，说明都写不下去（Task 21 那一版就踩了：`Picker.tsx`
 * 被禁止提到轴向常量，而它自己的注释正需要说「这里只读一格，不比轴向」）。
 * 本文件的否定式因此一律先过 `codeOnly()`：禁的是**标识符与分支**，不禁散文。肯定式共用同一份文本，
 * 免得注释里提一句 API 名就把「接线还在」喂成假绿。
 *
 * ## 机检**钉不住**的东西（不要误以为它证明了行为）
 *
 * 本文件只看字节，所以「`main.tsx` 里有 `<ErrorBoundary>`」只证明**接线还在**，不证明：边界真的接得住一次
 * 渲染期抛错、`FatalContext` 里那只手真的传到了 `useGameLoop`、看门狗定罪后卡片真的挂上而 `tick` 真的停。
 * 前半由 `src/test/ui/*.test.tsx` 那批纯函数用例覆盖形状，真正的「挂上去、抛一次、看卡片」只有浏览器能验
 * （`task-20-report.md` 的浏览器那几节，与本轮收尾那四组读数）。
 *
 * 放在 `src/test/` 根而不是某个子目录：它跨 `state/` `three/` `ui/` 三层，钉的是**层与层之间的接线**。
 */

const SRC = fileURLToPath(new URL("../", import.meta.url));
const read = (rel: string): string => readFileSync(join(SRC, rel), "utf8");
const rel = (abs: string): string => abs.slice(SRC.length).replace(/\\/g, "/");

const MAIN = read("main.tsx");
const EFFECTS = read("three/Effects.tsx");
const LOOP = read("state/useGameLoop.ts");
const BOUNDARY = read("ui/ErrorBoundary.tsx");
const APP = read("App.tsx");

/** `src` 下所有生产源码（跳过 `src/test`：那里的字符串是测试文本，不是接线）。 */
function prodFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "test") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) prodFiles(full, out);
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}
const FILES = prodFiles(SRC);

/**
 * 某个名字在生产代码里的**调用点**（`name(`），返回所在文件（相对 `src/`）。
 * 三样都不算调用点：import（那条只是引荐）、`export function` 的声明本身、注释里的散文
 * （`fxLogic.ts` 会写「`markDegraded()` 第二次起返回 `false`」，那不是「有人在用」）。
 */
function callSites(name: string): string[] {
  const out: string[] = [];
  for (const f of FILES) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(new RegExp(`(?<![.\\w])${name}\\(`, "g"))) {
      const at = m.index ?? 0;
      const lineStart = src.lastIndexOf("\n", at) + 1;
      const head = src.slice(lineStart, at).trimStart();
      if (head.startsWith("*") || head.startsWith("//") || head.startsWith("/*")) continue;
      if (/(?:export\s+)?(?:async\s+)?function\s+$/.test(src.slice(Math.max(0, at - 24), at))) continue;
      out.push(rel(f));
    }
  }
  return out;
}

/**
 * 取包住 `needle` 的那一整块（从它前面最近的 `open` 到 `needle` 之后第一个匹配 `endRe` 的行）。
 * **找不到 `needle` 或它不在 `open` 里就直接红** —— 静默返回空串会把「接线被删」变成「断言全部通过」。
 * 调用点一律写成 `it` 里面的一个函数调用（不是 describe 体的模块级常量）：否则一次删除会在
 * **收集阶段**就把整个文件掀掉，看不出到底哪一条判据被踩到。
 */
function blockAround(src: string, open: string, needle: string, endRe: RegExp): string {
  const at = src.indexOf(needle);
  expect(at, `源码里找不到「${needle.slice(0, 60)}」—— 接线被挪走或改名了？`).toBeGreaterThanOrEqual(0);
  const start = src.lastIndexOf(open, at);
  expect(start, `「${needle.slice(0, 40)}」不在任何 ${open} 里面`).toBeGreaterThanOrEqual(0);
  const rest = src.slice(at);
  const end = rest.search(endRe);
  return src.slice(start, end < 0 ? src.length : at + end);
}

/**
 * 剥掉注释，只留代码（块注释与行注释各换成一个空格，行尾注释后面的换行保留）。
 *
 * 给**否定式**机检用（Task 21 评审 M4）：`expect(源码).not.toMatch(/某个 API 名/)` 扫整个文件字节时，
 * 连解释这条禁令的注释都一起 ban 了 —— 那个文件从此不许在任何散文里提到那个名字，说明写不下去。
 * 剥完之后禁的是**标识符与分支**，正是结构规矩真正要禁的东西。
 *
 * 肯定式也走同一份文本：注释里提一句 API 名不该把一条「接线还在」的断言喂成假绿。
 * 方向安全：这两条替换只会多删不会多留（本仓库生产源码里没有「字符串字面量里含两个连续斜杠」的地方，
 * grep 过是零命中），所以漏剥只会让否定式**误红**，不会漏红。
 */
function codeOnly(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}
const codeOf = (path: string): string => codeOnly(read(path));

const visibilityEffect = (): string =>
  blockAround(EFFECTS, "useEffect(", 'document.addEventListener("visibilitychange", onVisibility)', /^\n\s*\}, \[[^\]]*\]\);/m);
const hiddenFrame = (): string =>
  // 取完整的 `if (...)` 而不是裸的属性名：文件头的散文里也写了 `document.visibilityState`
  blockAround(EFFECTS, "useFrame(", 'if (document.visibilityState !== "visible") {', /^\n\s*\}\);/m);
const loopFrame = (): string =>
  blockAround(LOOP, "const frame = (now: number): void => {", "g.tick(dt)", /^\n\s*\};/m);
const watchdogEffect = (): string =>
  // 同理取完整的调用式：文件头也提到了 `window.addEventListener("error", …)`
  blockAround(BOUNDARY, "useEffect(", 'window.addEventListener("error", onError)', /^\n\s*\}, \[[^\]]*\]\);/m);
const boundaryRender = (): string =>
  blockAround(BOUNDARY, "override render(): ReactNode {", "<FatalWatchdog />", /^\n\s*\}\n\}/m);

describe("Effects.tsx：FPS 探针的 DOM 那半边（评审 I2 点名的第一条）", () => {
  it("visibilitychange 挂上了、也在同一个 effect 的 cleanup 里成对摘掉", () => {
    const b = visibilityEffect();
    expect(b).toMatch(/document\.addEventListener\("visibilitychange",\s*onVisibility\)/);
    expect(b).toMatch(/return \(\) => document\.removeEventListener\("visibilitychange",\s*onVisibility\)/);
    expect(b.indexOf("addEventListener")).toBeLessThan(b.indexOf("removeEventListener"));
  });

  it("那条 handler 真的调 `invalidatePerfWatch`（挂个空函数是最容易写错的假接线）", () => {
    const b = visibilityEffect();
    expect(b.slice(0, b.indexOf("addEventListener"))).toMatch(/const onVisibility = \(\): void => \{[\s\S]*?invalidatePerfWatch\(/);
  });

  it("采样点上还有一句「隐藏期间的帧不配进窗」，作废之后立刻早退", () => {
    const b = hiddenFrame();
    expect(b).toMatch(/if \(document\.visibilityState !== "visible"\) \{[\s\S]{0,160}?invalidatePerfWatch\([\s\S]{0,80}?return;\s*\}/);
  });

  it("`invalidatePerfWatch` 在生产代码里只有 Effects.tsx 那两个调用点（页签往返 + 隐藏帧），别处没人偷偷调", () => {
    expect(callSites("invalidatePerfWatch")).toEqual(["three/Effects.tsx", "three/Effects.tsx"]);
  });

  it("`markDegraded` 只有一个生产者（两条路都写降级，改档时只改得动一条就是坑）", () => {
    expect(callSites("markDegraded")).toEqual(["three/Effects.tsx"]);
  });
});

describe("useGameLoop.ts：心跳抛错那条通道（评审 I2 点名的第二条）", () => {
  it("`tick` 被 try 包着，catch 把异常交给上报句柄，并且**不再排下一帧**", () => {
    const b = loopFrame();
    expect(b).toMatch(/try\s*\{[^}]*g\.tick\(dt\)/);
    expect(b).toMatch(/\}\s*catch\s*\(\w+\)\s*\{[\s\S]*?report\.current/);
    // 停表 = catch 里那条 return 排在最后一次 `requestAnimationFrame(frame)` 之前
    const stop = b.search(/\}\s*catch[\s\S]*?return;/);
    expect(stop).toBeGreaterThanOrEqual(0);
    expect(stop).toBeLessThan(b.lastIndexOf("requestAnimationFrame(frame)"));
  });

  it("帧回调第一句就查停表闩（看门狗定罪到卡片挂上之间那几帧不许再 tick）", () => {
    const b = loopFrame();
    expect(b).toMatch(/if \(isFatalHalted\(\)\) return;/);
    expect(b.indexOf("isFatalHalted()")).toBeLessThan(b.indexOf("g.tick(dt)"));
  });

  it("闩只在「卡片确实会出现」时按（`if (r)` 那一支里），没有边界在场时不许悄悄停表", () => {
    const b = loopFrame();
    expect(b).toMatch(/if \(r\) \{[\s\S]{0,240}?markFatalHalted\(\);[\s\S]{0,120}?r\(error\);/);
    const elseAt = b.indexOf("else console.error"); // 那条 else 只是留话，从它到帧回调结尾都不许碰闩
    expect(elseAt).toBeGreaterThanOrEqual(0);
    expect(b.slice(elseAt)).not.toMatch(/markFatalHalted\(/);
  });
});

describe("ErrorBoundary.tsx：接住 React 看不见的异常那条路（本轮 I1）", () => {
  it("error 与 unhandledrejection 两条都挂上、也都成对摘掉", () => {
    const b = watchdogEffect();
    expect(b).toMatch(/window\.addEventListener\("error", onError\)/);
    expect(b).toMatch(/window\.addEventListener\("unhandledrejection", onRejection\)/);
    expect(b).toMatch(/return \(\) => \{[\s\S]*?window\.removeEventListener\("error", onError\);[\s\S]*?window\.removeEventListener\("unhandledrejection", onRejection\);/);
  });

  it("监听**不带 capture**（带了就会收到不冒泡的资源加载失败，那不是「游戏坏了」）", () => {
    expect(watchdogEffect()).not.toMatch(/addEventListener\("(?:error|unhandledrejection)",[^)]*,\s*true\s*\)/);
  });

  it("处理器走那一份纯判据（归因 → 记账 → 定罪），定罪后先按闩再上报", () => {
    const b = watchdogEffect();
    expect(b).toMatch(/fatalSignatureOf\(signal\)/);
    // 记账的键是**抛出位置**（`call.site`）而不是旧的 message 签名：换成 message 就退回上一轮 Important 1
    expect(b).toMatch(/noteFatal\(ledger, call\.site, performance\.now\(\)\)/);
    // 上一轮 Important 2 抓到的那条空转断言：`indexOf` 在被删时是 -1，`-1 < k` 恒真。现在两条都会红 ——
    // 形状这一条要求 `if (markFatalHalted()) {` 真的在（注释里提一句这个名字骗不过它），
    // 次序这一条先把索引断成「找到了」再比。
    expect(b).toMatch(/if \(markFatalHalted\(\)\) \{/);
    const at = b.indexOf("markFatalHalted()");
    expect(at, "按闩那一句不在处理器里了 —— 定罪到卡片挂上之间那几帧又会照常 tick").toBeGreaterThanOrEqual(0);
    const reportAt = b.lastIndexOf("report(");
    expect(reportAt, "上报那一句不在处理器里了 —— 定罪的页面不会长成卡片").toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(reportAt);
  });

  it("看门狗的定义与渲染都只在 ErrorBoundary.tsx 里（不在被边界换掉的那一棵里）", () => {
    // 只认**接线形状**：定义（`function FatalWatchdog`）与渲染（`<FatalWatchdog`）。
    // `App.tsx` 的注释里也提到这个名字 —— 那是解释；把监听挂进 `App` 才是事故，机检挡的是后者。
    const wired = /(?:function\s+FatalWatchdog|<FatalWatchdog\b)/;
    expect(FILES.filter((f) => wired.test(readFileSync(f, "utf8"))).map(rel)).toEqual(["ui/ErrorBoundary.tsx"]);
    // render() 里它排在 `{this.state.caught ?` **之前** ⇒ 卡片换上来时它是兄弟节点，不会被一起摘掉
    const b = boundaryRender();
    expect(b.indexOf("<FatalWatchdog />")).toBeLessThan(b.indexOf("{this.state.caught ?"));
  });

  it("`App.tsx` 里一个 `window` 的 error / unhandledrejection 监听都没有（挂错地方 = 定罪那一刻自己被摘掉）", () => {
    expect(APP).not.toMatch(/addEventListener\(\s*"(?:error|unhandledrejection)"/);
    expect(APP).toMatch(/addEventListener\("pagehide"/); // 这两条跟着 `App` 卸载是**对的**，用来防「整句扫空也算过」
  });

  it("整条路只有一张卡：全仓库渲染 `<ErrorCard` 的文件只有 ErrorBoundary.tsx", () => {
    expect(FILES.filter((f) => /<ErrorCard\b/.test(readFileSync(f, "utf8"))).map(rel)).toEqual(["ui/ErrorBoundary.tsx"]);
  });
});

describe("组合根 `src/main.tsx`：整条兜底路的总开关（上一轮 Important 3：删掉它 499 条全绿）", () => {
  /**
   * 为什么这一组必须存在：`main.tsx` 里那一层 `<ErrorBoundary>` 是**四条入口共用的总闸** ——
   * 删掉它，`useFatalReporter()` 退回 `logFatalOutsideBoundary`（只写控制台）、看门狗连挂载的机会都没有、
   * `useGameLoop` 里 `if (r)` 那一支永远不走（闩也不按），于是 Task 20 那一整轮成果一次归零，
   * 而全套测试与 `tsc` 都不红（只有 `noUnusedLocals` 会在**留着 import** 时顺手报一句）。
   */
  it("`<App />` 被包在 `<ErrorBoundary>` 里面，不是并排、也不是包住别的", () => {
    // 形状（含换行与缩进）+ 三条索引，两个方向都钉：整块删掉 → 三条索引全红；只把 `<App />` 挪到边界外 →
    // 次序红；把 children 换成别的组件 → 形状红。
    expect(MAIN).toMatch(/<ErrorBoundary>\s*<App \/>\s*<\/ErrorBoundary>/);
    const open = MAIN.indexOf("<ErrorBoundary>");
    expect(open, "<ErrorBoundary> 没了 —— 四条入口一起失效，而其它测试一条都不会红").toBeGreaterThanOrEqual(0);
    const app = MAIN.indexOf("<App />");
    expect(app, "<App /> 不在渲染里了").toBeGreaterThanOrEqual(0);
    const close = MAIN.lastIndexOf("</ErrorBoundary>");
    expect(close).toBeGreaterThan(app); // `<App />` 必须在开合之间
    expect(open).toBeLessThan(app);
  });

  it("边界是从 `ui/ErrorBoundary` 引进来的那个，而且确实交给了 `createRoot(...).render(...)`", () => {
    expect(MAIN).toMatch(/import \{ ErrorBoundary \} from "\.\/ui\/ErrorBoundary";/);
    // `<ErrorBoundary>` 必须出现在 render( 之后，否则它只是躺在文件里没被挂上
    const renderAt = MAIN.search(/createRoot\([^)]*\)\.render\(/);
    expect(renderAt, "没找到 createRoot(...).render( —— 整棵树根本没挂").toBeGreaterThanOrEqual(0);
    expect(renderAt).toBeLessThan(MAIN.indexOf("<ErrorBoundary>"));
  });

  it("`App.tsx` 把 `useFatalReporter()` 那只手交给了 `useGameLoop`（②号通道：规则抛的错也要长卡片）", () => {
    // 上一轮实测：`useGameLoop(reportFatal)` 改成 `useGameLoop()` 时全套 499 条全绿，只有 `tsc` 因残留
    // 未用变量报一句 TS6133（而 `tsc` 不在测试里）。现在两处都钉：从 context 取手 + 实参真的传下去。
    expect(APP).toMatch(/const reportFatal = useFatalReporter\(\);/);
    expect(APP).toMatch(/useGameLoop\(reportFatal\)/);
    // 全仓 `useGameLoop(` 的调用点只有 App.tsx 一处（第二处调用方一旦不带实参，那条路就悄悄哑了）
    expect(callSites("useGameLoop")).toEqual(["App.tsx"]);
  });

  /*
   * 这三条钉不住的，写在这里免得下一个人误以为机检证明了行为：
   * `<ErrorBoundary>` 真的接得住一次渲染期抛错、`FatalContext` 里那只手真的是边界自己的 `report`（同一身份）、
   * 定罪之后卡片真的挂上来而 `tick` 真的不再增长。那些只有真渲染 + 真 DOM 才算验，
   * 归浏览器实测（`task-20-report.md` 的「浏览器」那几节与本轮收尾四组读数）。
   */
});

describe("线爆块 detonate 那条支路的接线（Task 21：判据在纯模块，事件层只读一格）", () => {
  /**
   * 为什么这一组装在本文件里：它钉的是**层与层之间的那只手**（`three/Picker.tsx` 读一格 →
   * `three/pickerLogic.ts` 的 `tapAction` 定点选顺序 → `state/store.ts` 落笔引爆），
   * 而本仓库给跨层接线机检定的家就是这里（见文件头）。`pickerLogic.test.ts` 只管判据与顺序本身。
   *
   * 缺这一组的代价是实测过的（Task 21 报告 §5 变异 D）：把 `Picker.tsx` 里 `case "detonate"` 整支删掉，
   * 玩家点线爆块就没反应，而当时全套测试是**绿的** —— 没有任何测试 import `Picker.tsx`。
   * 形状断言脆（改格式会红），但红的方向安全：逼人来把这条注释与正则一起再过一遍。
   */
  const PICKER = codeOf("three/Picker.tsx");
  const STORE = codeOf("state/store.ts");

  it("Picker 把命中格是不是线爆块**作为第四个参数**交给 tapAction（不是自己决定算什么）", () => {
    expect(PICKER).toMatch(/tapAction\(hit, sel, neighbor, special\)/);
  });

  it("detonate 那一支真的调 `activateSpecial`（写成空支、漏调用都红）", () => {
    expect(PICKER).toMatch(/case "detonate":[\s\S]{0,400}?\.activateSpecial\(/);
  });

  it("判据没漏进事件层：轴向词汇表只在纯模块与它的两个读者手里，Picker 的代码里一格都不许有", () => {
    // 结构规矩：判据长在纯模块（`game/special.ts` 认轴、`three/pickerLogic.ts` 定点选顺序），
    // 事件层只许**读一格**（`shown.special[hit] !== LINE_NONE`），再把布尔结论交给 `tapAction`。
    // 扫的是剥掉注释的代码（见文件头「否定式一律先扫 codeOnly」），所以这条禁令不再封散文。
    expect(PICKER).not.toMatch(/LINE_[XYZ]|lineClearCells|specialAxis/);
    // 否定式单独用会空转（整份文件被删掉也「不含」任何名字），同一格里钉住那一格真的还在读
    expect(PICKER).toMatch(/shown\.special\[hit\] !== LINE_NONE/);
    // 并钉住这套词汇表的持有者名单：声明（board.ts）、判据（special.ts）、落笔清格（store.ts）、要画轴的标记（Markers.tsx）。
    // 有人把轴向判断搬进事件层 → 名单里多出一个名字就红；搬进一个谁都不该待的角落 → 同样红。
    const holders = FILES.filter((f) => /LINE_[XYZ]|lineClearCells\(|specialAxis\(/.test(codeOnly(readFileSync(f, "utf8"))))
      .map(rel)
      .sort();
    expect(holders).toEqual(["game/board.ts", "game/special.ts", "state/store.ts", "three/Markers.tsx"]);
  });

  it("store：拖拽起点带线爆块时 `attemptSwap` 转交引爆，且 `activateSpecial` 仍走 idle-only 那道闸", () => {
    expect(STORE).toMatch(/if \(s\.board\.special\[a\] !== LINE_NONE\) \{\s*\n\s*s\.activateSpecial\(a\);/);
    expect(STORE).toMatch(
      /activateSpecial: \(cell\) => \{[\s\S]{0,140}?if \(!canAcceptBoardInput\(s\) \|\| s\.status !== "playing"\) return;/,
    );
  });
});

describe("常设合同没被本轮松动", () => {
  it("`App.tsx` 仍然只有一条 `useGame` 订阅（看门狗用的是 context，不是第二条订阅）", () => {
    expect([...APP.matchAll(/useGame\(/g)]).toHaveLength(1);
  });

  it("扫描本身没失灵：该扫到的文件都扫到了，闩的读者/写者数量对得上", () => {
    expect(FILES.length).toBeGreaterThanOrEqual(20);
    const scanned = [
      "main.tsx",
      "three/Effects.tsx",
      "state/useGameLoop.ts",
      "state/fatalLedger.ts",
      "ui/ErrorBoundary.tsx",
      "App.tsx",
      // 线爆块那一组（Task 21）牵到的文件也进覆盖清单：`codeOf` 指错路时红在这里，而不是静默空扫
      "three/Picker.tsx",
      "three/pickerLogic.ts",
      "state/store.ts",
    ];
    for (const f of scanned) {
      expect(read(f).length, f).toBeGreaterThan(200);
    }
    // 组合根也在这次扫描覆盖的文件里（上一轮 Important 3 的洞就是它整个不在清单上）
    expect(FILES.map(rel)).toContain("main.tsx");
    // 这一条同时是「接线成对」的机检：删掉 `useGameLoop` 里那句查询，读者数就掉到 0
    expect(callSites("isFatalHalted")).toEqual(["state/useGameLoop.ts"]);
    expect(callSites("markFatalHalted").slice().sort()).toEqual(["state/useGameLoop.ts", "ui/ErrorBoundary.tsx"]);
  });
});
