/**
 * 未捕获异常的**记账与判据**（Task 20 评审 I1：`useFrame` / three 内部抛错时画面死了而 HUD 还在记分）。
 *
 * ## 这个模块为什么存在
 *
 * React 的错误边界只包得住**它自己发起的渲染**（`ui/ErrorBoundary.tsx` 文件头那两条入口就是这件事的两半）。
 * 帧循环里抛出去的东西不走那条路：`@react-three/fiber` 的 `loop()` 第一句就把下一帧排出去
 * （`@react-three/fiber/dist/events-e51d7528.esm.js:17548-17549`：`frame = requestAnimationFrame(loop);`），
 * 随后那个遍历 `useFrame` 订阅者的 for 循环**没有 try/catch**（同文件 `:17529-17534`），
 * 于是订阅者一抛，整帧回调按未捕获异常处理 —— 浏览器把它报给 `window` 的 `error` 监听器，然后照常跑下一帧。
 * 实测（`task-20-review.md` I1 + 本轮 `fix20-probe.mjs`）：把 `WebGL2RenderingContext.prototype.drawElements`
 * 打成抛错，1.5 秒里 52 条未捕获异常、**一张卡都没有**、规则心跳与 HUD 照常跑。
 *
 * 兜底通道（`window` 的 `error` / `unhandledrejection`）本来就在，问题从来不是「收不到」而是
 * **「收到之后要不要当真」**：一次孤立的噪声（浏览器插件、某个第三方脚本、一次偶然的
 * `AbortError`）不该把一局能打的游戏换成错误卡。于是「算不算致命」这整块算术被抽到这里 ——
 * 纯函数、不碰 DOM，`src/test/state/fatalLedger.test.ts` 能在 node 里逐条走一遍。
 * `ui/ErrorBoundary.tsx` 里那只看门狗只做三件事：把 `ErrorEvent` / `PromiseRejectionEvent` 的字段
 * 摊平成一个普通对象、把 `performance.now()` 递进来、按返回值决定要不要上报。
 *
 * ## 判据的形状，以及它买断了什么（本轮裁定的取舍）
 *
 * 两条判据，任何一条满足就算致命。**两条共用同一个「根因 = 抛出位置」的定义**（`siteKeyOf`），
 * message 的**原文**不进键 —— 把这条定死就是 Task 20 收尾那一轮 Important 1 修的事。
 * 下面所有「位置」都按 `siteKeyOf` 那个键读：**抠得到栈顶帧时它就是抛出位置**（同源真异常都是这一类，
 * 也是判据要抓的那一类）；抠不到的两类（只有抛值、只有 `ErrorEvent.message`）没有位置可用，
 * 只能按**归一化后的文案骨架**（外加 `filename`）归位 —— 那不是真位置，是「没有位置时最接近位置的东西」，
 * 三条分支各自的取舍写在 `siteKeyOf` 上。
 *
 * - **A 突发**：`FATAL_BURST_WINDOW_MS`(1000ms) 之内出现 `FATAL_BURST_DISTINCT`(3) 个**不同的抛出位置**。
 *   位置 = 栈顶那一帧（`topFrameOf`）。同一条堆栈每帧重放**只算一个**，
 *   所以「一条每帧都抛的坏帧」不会因为抛得快就当场定罪 —— 那正是评审指令点名的错法
 *   （按次数计的话，再轻的坏帧也会在第一个坏帧那一刻定罪）。
 *   三条**互不相同**的位置挤在同一秒里则是另一回事：那不是抖动，是状态已经烂到每个子系统都在抛。
 * - **B 持续**：同一个抛出位置**连续**重放满 `FATAL_PERSIST_MS`(2500ms)。「连续」= 相邻两次观测的间隔
 *   不超过 `FATAL_REPEAT_GAP_MS`(1000ms)，断过一次就从 `runStart` 重新数（`count >= 2` 是硬条件：
 *   一次孤立的异常无论让时钟等多久都不会定罪 —— 时钟只在「还在继续抛」的时候才走）。
 *   2500ms 是 `fxLogic.FPS_CONFIRM_MS` 用的同一个数（同一个「要连续坐实 2.5 秒才动手」的纪律）。
 *
 * **为什么 message 一个字都不许进键**（Important 1，实测在 `task-20-rereview2.md` 的 C/G2 两组）：
 * 键里带上 message 原文，「每帧换一个 message」的抛错（`reading '57'` 换个下标、`#${i}`、
 * `performance.now()`、压缩后的 chunk id）每帧都是新根因，三帧就凑满判据 A —— 同一台机器、同一个抛点、
 * 同样 500ms 自愈，message 固定那一次什么都不发生，带计数器那一次 410ms 出卡且再也不回来。
 * 60fps 的机器上那大约是 50ms 的抖动换掉一局能打的游戏。按位置判之后那种抛错与「message 固定」走同一条路。
 * **两条必须共用这个定义**：只改 A 的话，「位置不变、message 每帧换」那种真坏掉的循环两头都抓不到
 * （A 只看到一个位置，B 每次都是新键、`count` 永远是 1），于是把一类真致命修成了永久看不见。
 *
 * **代价，说清楚**：
 *
 * - 一条真的坏掉的渲染循环（单一根因、每帧重放）在屏幕上**最多留 2.5 秒**才被卡片换掉；
 *   这 2.5 秒里画面已停而规则心跳照常跑（实测：定罪前那 2.6 秒里 `tick` 走了 139 帧），
 *   玩家在此期间的任何一次交换都会被记到一个不动的画面上 —— 也就是评审点名的那个「游戏在说谎」的窗口，
 *   本轮把它从「永远」缩到 2.5 秒，没有缩到 0。缩到 0 的唯一办法是「第一个坏帧就定罪」，
 *   而那正是「一次偶然的每帧异常也会黑掉一局」，两头只能取一头。多根因崩盘（判据 A）等的是 1 秒。
 * - 定罪之后 `markFatalHalted()` 同步停表（见下面那条闩），不等 React 那一轮提交。
 * - 健康局能吃下的噪声：任意多条**一次性**异常；同一个位置持续不到 2.5 秒的重放（自己好了就不算）；
 *   **同一秒窗内不超过两个**不同位置。会误判的只剩两种读法：同一个位置自愈前连续抛了 ≥2.5 秒，
 *   或 1 秒窗内出现三个不同位置 —— 这两种在页面上看起来就已经是坏掉的循环。
 * - **上一条是改了文档去迁就代码**（上一轮 Minor 5，改的这边是文档，不是判据）：`noteFatal` 里那道窗
 *   是 `nowMs - e.last <= FATAL_BURST_WINDOW_MS` 的**闭区间**，所以「持续每秒两个不同位置」的噪声流会在
 *   第三个位置进窗那一刻定罪（实测 1931ms，`task-20-rereview2.md` 的 C5）。窗保持闭区间不改成开区间，
 *   是因为开区间只把「每秒两个吃不吃得下」交给一次 500ms→501ms 的抖动 —— 差一毫秒换个结论的承诺
 *   不值得为它动判据。真想吃下持续 2/s 的噪声要动的是 `FATAL_BURST_DISTINCT`，那是另一个取舍。
 */

/* ------------------------------------------------------------------ 判据常量 */

/** 判据 A 的窗：多短的时间算「同一阵」。 */
export const FATAL_BURST_WINDOW_MS = 1000;
/** 判据 A：窗内出现几个**不同抛出位置**就定罪。 */
export const FATAL_BURST_DISTINCT = 3;
/** 判据 B：同一个位置要连续重放多久才定罪。与 `fxLogic.FPS_CONFIRM_MS` 同数（见文件头）。 */
export const FATAL_PERSIST_MS = 2500;
/**
 * 判据 B：相邻两次观测隔过它就断链，`runStart` 从这里重数。
 *
 * 已知边界（上一轮 Minor 6，只写不修）：判据 B 因此要求异常**至少每秒一次**。真卡死到 1fps 以下的
 * 渲染器每帧抛一次也会被这里判成断链 —— `runStart` 每帧重数，于是 B 永不成立，而 A 又只有一个位置，
 * 那种页面永远不出卡。这台 SwiftShader 机 ~6fps（帧距 ~166ms）实测不受影响；要覆盖 <1fps 得把
 * 「断链」从挂钟改成按帧数计，代价是慢机器上的误判（把还能跑的局判死），不划算。
 */
export const FATAL_REPEAT_GAP_MS = 1000;
/**
 * 账本里最多记多少个**根因**（= 多少个抛出位置）。
 *
 * 键换成位置之后这个上限基本摸不到了：一个位置不管 message 怎么换都只占一格。上一轮 Important 1
 * 之前不是这样 —— 「每帧换一个 message」那种报错会把键一路撑爆，上限当时管的就是定罪之前那几帧。
 * 留着它是给「拿不到栈、只能按归一化文案 / `filename` 归位」那两类兜底（`siteKeyOf` 的第二、三条分支）：
 * 那种键仍然会变。踢的是**最久没再见到**那条（`noteFatal` 里那段 LRU）：按插入顺序踢（旧的写法）
 * 能把一条还在每帧重放的热点位置踢掉，而它下次回来就是「新根因」——`runStart` 从回来的那一刻重数，
 * 判据 B 那 2.5 秒跟着被重置；每来满 64 个新位置就重置一次，B 可以永远走不满。
 * LRU 剩下的代价是「一个位置消失 64 次之后又回来」同样被当成新根因 —— 真走到那一步的页面早就坏透了，
 * 不值得为它加复杂度和一条必须常听的驱逐日志。
 */
export const FATAL_LEDGER_CAP = 64;

/* ------------------------------------------------------------------ 账本 */

/** 一个根因（= 一个抛出位置）的账。 */
export interface FatalEntry {
  /**
   * 这一本账里第一次见到它的时刻。**只作诊断用**（两条判据都不读它 —— 读的是 `runStart` 与 `last`），
   * 留着是因为「这个位置什么时候开始冒头的」查事故时想看，而它不要任何代价。
   */
  first: number;
  /** 当前这一段连续重放的起点（断过链就从这里重数，判据 B 用它） */
  runStart: number;
  /** 上一次见到它的时刻（判据 A 的「窗内」与断链判定都看它） */
  last: number;
  /** 一共见过几次（`>= 2` 是判据 B 的硬条件：一次孤立异常永远不定罪） */
  count: number;
}

/**
 * 一本账。为什么是调用方递进来的对象而不是模块级单例（`degraded` 那一个是布尔，性质不同）：
 * 判据要能在 node 里被反复从头走一遍（同 `createPerfWatch()` / `createFpsWindow()` 的规矩），
 * 而组件那一侧整页只挂一只看门狗，所以「一份账」由它自己 `useRef` 拿着（`ui/ErrorBoundary.tsx`）。
 */
export interface FatalLedger {
  /** 键 = `siteKeyOf` 给出的抛出位置，值 = 那一个位置的账（格数就是「见过几个位置」） */
  entries: Map<string, FatalEntry>;
  /** 已经定过罪。定过就**不再改判**：卡片已经在屏幕上，后面的每条异常都是它的余震。 */
  tripped: boolean;
}

export function createFatalLedger(): FatalLedger {
  return { entries: new Map(), tripped: false };
}

/**
 * 记一笔，并回答**「就是现在，定罪吗」**。
 *
 * `site` 是 `siteKeyOf` 给出的**抛出位置**键 —— 一本账的格数就是「见过几个位置」，与抛了几条、
 * message 换成什么样子都无关。调用方（`ui/ErrorBoundary.tsx` 的看门狗）只负责把 `ErrorEvent` 的字段
 * 摊平后递进来，两条判据的算术全在这里。
 *
 * 时钟不可用（`NaN` / `Infinity`）时返回 `false` 且一个字节都不写 —— 与 `pushFrame` 那条纪律同一款：
 * 宁可什么都不判，也不要拿坏时钟算出一个假判决（这里一旦算错，代价是把一局能打的游戏换成错误卡）。
 */
export function noteFatal(ledger: FatalLedger, site: string, nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  if (ledger.tripped) return false;
  const prev = ledger.entries.get(site);
  if (prev === undefined) {
    if (ledger.entries.size >= FATAL_LEDGER_CAP) {
      // 驱逐按「最久没再见到」（LRU），不按插入顺序：插入顺序那种踢法能把一条**还在每帧重放**的热点
      // 位置踢出去，它下次回来就成了新根因、`runStart` 归零，判据 B 被无限推迟（`FATAL_LEDGER_CAP`
      // 那条注释记的就是这件事）。账本满打满算 64 格，线性扫一遍比给 `FatalEntry` 加双向链表字段
      // 便宜得多，也不容易写错。
      let stale: string | null = null;
      let staleLast = Number.POSITIVE_INFINITY;
      for (const [key, entry] of ledger.entries) {
        if (entry.last < staleLast) {
          stale = key;
          staleLast = entry.last;
        }
      }
      if (stale !== null) ledger.entries.delete(stale);
    }
    ledger.entries.set(site, { first: nowMs, runStart: nowMs, last: nowMs, count: 1 });
  } else {
    if (nowMs - prev.last > FATAL_REPEAT_GAP_MS) prev.runStart = nowMs; // 断过链，这一段的连续性从头数
    prev.last = nowMs;
    prev.count++;
  }
  const entry = ledger.entries.get(site);
  if (entry === undefined) return false; // 上面两条分支必有一条写了进去，这里只替 typechecker 收窄
  // 判据 B：同一个位置连续重放满 FATAL_PERSIST_MS（count >= 2 ⇒ 一次孤立异常永远进不来）
  if (entry.count >= 2 && nowMs - entry.runStart >= FATAL_PERSIST_MS) {
    ledger.tripped = true;
    return true;
  }
  // 判据 A：窗内不同位置的数量（同一个位置重放多少遍都只贡献 1）
  // 窗是**闭区间**：正好 1000ms 的那条还算在窗里，所以文件头那句吃噪声的承诺写的是「同一秒窗内不超过
  // 两个位置」而不是「每秒两个吃得下」（改的是文档，理由在文件头最后一条）。
  let distinct = 0;
  for (const e of ledger.entries.values()) if (nowMs - e.last <= FATAL_BURST_WINDOW_MS) distinct++;
  if (distinct >= FATAL_BURST_DISTINCT) {
    ledger.tripped = true;
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ 归因 */

/**
 * `ui/ErrorBoundary.tsx` 从 DOM 事件里摊平出来的**普通对象**（本模块因此一行 DOM 都不碰）。
 *
 * 字段与 DOM 的对应关系（`node_modules/@typescript/typescript-win32-x64/lib/lib.dom.d.ts`）：
 *
 * - `message` ← `ErrorEvent.message`（`:14145`，`readonly message: string`）；`unhandledrejection` 没有这一格，给 `""`。
 * - `filename` ← `ErrorEvent.filename`（`:14133`，`readonly filename: string`）；同上，给 `""`。
 * - `reason` ← `ErrorEvent.error`（`:14127`，**`readonly error: any`**）或 `PromiseRejectionEvent.reason`
 *   （`:28622`，同样 `any`）。**两个都声明成 `any` 而不是可空**，所以「可能是 `null` / `undefined`」
 *   这件事类型系统一个字都不会提醒，必须在这里自己判 —— 跨域脱敏的那一条就是 `error: null`。
 */
export interface FatalSignal {
  message: string;
  filename: string;
  reason: unknown;
  /** `window.location.origin`，由调用方递进来（本模块不许读 `location`） */
  origin: string;
}

/**
 * `fatalSignatureOf` 的两种结论。
 *
 * `site` 就是**根因键**（= 抛出位置），也是 `noteFatal` 唯一认的那个键 —— message 不进这个键，
 * 所以「同一个位置每帧换一个 message」在一本账里只占一格。
 */
export type FatalCall =
  | { kind: "fatal"; site: string }
  | { kind: "ignored"; why: string };

/** 跨域脱敏：规范规定这种事件只有 `message: "Script error."`、`error` 为 `null`（HTML 规范 "runtime script execution" 报异常那一步）。 */
const OPAQUE_SCRIPT_ERROR = /^script error\.?$/i;
/** Chrome 那句更长的写法，以及别处见过的 cross-origin 变体。 */
const CROSS_ORIGIN = /cross-origin (?:script|image|stylesheet)|opaque response|^script error from a cross-origin script/i;
/**
 * ResizeObserver 那句浏览器通知。它不是应用抛出的异常：Resize Observer 规范里循环没走完时是
 * **report an exception**（把这句话报给 `window`），没有任何一处应用代码 `throw` 过它。
 * 而本应用的 `<Canvas>` 正在用 ResizeObserver 量它的容器（fiber 的 `useMeasure`：
 * `@react-three/fiber/dist/react-three-fiber.esm.js:5` + `:42`，底层是 `window.ResizeObserver`，
 * `node_modules/react-use-measure/dist/index.js:1`），所以这条**在这里是真会到的**，不是假想敌。
 */
const RESIZE_OBSERVER_NOTICE = /^ResizeObserver loop (?:completed with undelivered notifications|limit exceeded)\.?$/i;

/** 从抛出的值里抠出来的三样东西。`frame` 为 `""` = 这条异常**没有可用的抛出位置**。 */
interface ReasonDesc {
  /** `Error.prototype.name`（拿不到就 `Error`；字符串抛值是 `string`） */
  label: string;
  /** 原文，只用于展示与「没有栈时」的归位 */
  message: string;
  /** 栈顶那一帧，原样（含行号列号）。同一处抛错的栈顶在**同一次会话**里是稳定的 */
  frame: string;
}

/**
 * SpiderMonkey / JavaScriptCore 的帧长什么样：`fn@file:///a/b.js:12:3`。
 *
 * 本仓库跑在 V8 上（`Error.prototype.stack` 是 `    at fn (url:1:1)`），这一条只是**保守地**认一下别的
 * 引擎：要求 `@` 后面那截带斜杠（路径或 URL）并以 `:行[:列]` 收尾，免得把 `Error: mail me@x.com:1:1`
 * 这种**message 里带 @ 的头行**当成帧。
 */
const FRAME_OTHER_ENGINE = /^[^@\n]+@\S*\/\S*:\d+(?::\d+)?$/;

/**
 * 栈里**第一帧**，从第一行开始扫。
 *
 * 旧写法是「第 0 行必是 `Name: message` 头，从第 1 行起找 `at `」—— 手工设过 `stack` 的跨 realm Error、
 * `structuredClone` 过的 Error、以及非 V8 引擎的栈都没有那一行，于是它们真正的**第一帧被当头行丢掉**，
 * 两个不同抛点、message 又相同的根因就并成了同一个键（上一轮 Minor 7 量到的那条）。
 * 现在改成「扫到第一行长得像帧的就用它」：头行（`Error: boom`）两种形状都不匹配，会被自然跳过，
 * 有没有它结果都一样。都不像就返回 `""`，交回 `siteKeyOf` 走「没有位置」那两条分支。
 */
function topFrameOf(stack: string): string {
  for (const raw of stack.split("\n")) {
    const t = raw.trim();
    if (t === "") continue;
    if (t.startsWith("at ")) return t;
    if (FRAME_OTHER_ENGINE.test(t)) return t;
  }
  return "";
}

/** 从抛出的值里能抠出多少算多少（`instanceof Error` 之外还认鸭子类型：跨 realm / `structuredClone` 过的 Error 过不了 `instanceof`）。 */
function describeReason(reason: unknown): ReasonDesc | null {
  if (typeof reason === "string") return reason === "" ? null : { label: "string", message: reason, frame: "" };
  if (reason === null || typeof reason !== "object") return null; // `throw undefined` / `throw 42`：没有可归因的内容
  const o = reason as { name?: unknown; message?: unknown; stack?: unknown };
  const message = typeof o.message === "string" ? o.message : "";
  if (message === "") return null;
  const label = typeof o.name === "string" && o.name !== "" ? o.name : "Error";
  return { label, message, frame: typeof o.stack === "string" ? topFrameOf(o.stack) : "" };
}

/**
 * 把 message 里**每帧都会换**的那些部分抹成占位符，只留文案骨架。
 *
 * 只给「拿不到抛出位置」那两类用（`siteKeyOf` 的第二、三条分支）：那种异常没有栈可归位，能拿到的只有
 * 文案，而文案里最常见的水分就是计数器、下标、地址、时间戳与引号里的动态 key（V8 那句
 * `Cannot read properties of undefined (reading '57')` 换个下标就是这一类）。归一化之后它仍然算
 * **一个**根因，真正不同的两句话仍然算两个（骨架不同）。**有栈的时候不用它** —— 位置比文案准，用不着猜。
 */
function normalizeVolatile(text: string): string {
  return text
    .replace(/0x[0-9a-fA-F]+/g, "‹#›") // 地址 / 压缩后的 chunk id
    .replace(/\d+(?:\.\d+)?/g, "‹#›") // 计数器、下标、时间戳
    .replace(/'[^'\n]*'/g, "‹›") // 引号里的动态内容（V8 的 (reading 'x')）
    .replace(/"[^"\n]*"/g, "‹›")
    .replace(/`[^`\n]*`/g, "‹›")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 根因键。三条分支，按「能拿到多少信息」从好到坏：
 *
 * 1. **有栈顶帧** → `类型|栈顶帧`。message 一个字都不进键，所以一个位置每帧换 message 也只占一格
 *    （文件头那条 Important 1）。帧里留行号与列号：「同一个位置」在**同一次会话**里必须是同一个键，
 *    而改源码本来就会换一次会话。
 * 2. **有抛值、没有栈**（`throw "字符串"`、`throw { message }`、手工清过 `stack` 的 Error）
 *    → `类型|归一化 message`。**这一类没法归位到代码位置**，只能按文案骨架归位：带计数器的文案仍然算
 *    一个根因，真正不同的两句仍然算两个。方向是偏保守的 —— 宁可把两个真不同的文案并成一个（少判一次），
 *    也绝不让一条每帧换文案的噪声在三个坏帧内黑掉一局（多判一次）。
 * 3. **只有 `ErrorEvent.message`**（`desc === null`：`throw 42`、资源加载失败、别处脚本的报错）
 *    → `event|filename|归一化 message`。连抛值都没有，能拿到的最接近「位置」的东西就是 `filename`，
 *    所以把它放进键里（上一版放进键的是完整 `filename`，这里保留这一点）：同一个文件里两行不同的抛错
 *    并成一个根因，比两个文件并成一个要糟。理由同第二条，只是连类型名都拿不到。
 *
 * 三条分支的键不会互相撞：前两条的首段是 `label`（`Error` / `TypeError` / `string`…），第三条固定 `event`。
 */
function siteKeyOf(desc: ReasonDesc | null, signal: FatalSignal): string {
  if (desc !== null && desc.frame !== "") return `${desc.label}|${desc.frame}`;
  if (desc !== null) return `${desc.label}|${normalizeVolatile(desc.message)}`;
  return `event|${signal.filename || "无名"}|${normalizeVolatile(signal.message)}`;
}

/** `filename` 是不是本站的脚本（`""` 算「不知道」，不算本站：`Runtime.evaluate` / `eval` 里抛的错就是空串）。 */
function isOwnFile(filename: string, origin: string): boolean {
  if (filename === "") return false;
  if (origin !== "" && filename.startsWith(origin)) return true;
  return /^\/[^/]/.test(filename); // 根相对路径（无 host）也认：同源的同一种写法
}

/**
 * 「这条噪声算不算游戏坏了」的唯一判据。**返回 `ignored` 的一律不记账**（既不参与判据 A 也不参与判据 B），
 * 只在控制台留一条 —— 归因不到游戏头上的东西没有资格把玩家的游戏换成错误卡。
 *
 * 取舍（写死在这里，免得下一个人手滑）：
 *
 * - **ResizeObserver 那句通知永远不算**（它不是任何一处应用代码 `throw` 出来的，见上面的正则那条注释）。
 * - **跨域 / 脱敏的不算 —— 但只在拿不到抛出位置时才算**。`Script error.` / `cross-origin script` 这一类
 *   连 `error` 值都是 `null`（`lib.dom.d.ts:14127` 那个 `any` 字段），文件名与行列号也全被抹平，
 *   **没有任何可查的信息**；而本应用是单源的、`index.html` 里一个外部 `<script src>` 都没有
 *   （零外部请求是硬约束），所以这类事件只可能来自浏览器扩展或注入脚本 —— 让它定罪等于让插件黑掉玩家的一局。
 *   **但豁免看的从来不该是 `ErrorEvent.message` 那句话本身**（上一轮 Minor 4）：`message` 写着
 *   `Script error.` 而 `error` 里装着**整条自家栈**的组合，正是构建产物哪天换到跨域源 / 内嵌 webview
 *   里跑时的常态，那时按文案豁免等于把**每一条真致命**判成永久忽略 —— 画面停死、心跳照涨、连 warn 都不
 *   重复留（`ui/ErrorBoundary.tsx` 里那个 `told` 集合按 `why` 去重）。于是判据换成「**抠到栈顶帧就不豁免**」：
 *   有帧 = 归因得到了代码位置 = 这不是抹平过的东西。
 * - **有真抛值的就算**（哪怕 `filename` 是空串）：`ErrorEvent.error` 只有同源脚本抛出的那个值才会被填进来，
 *   拿到它就等于拿到了堆栈，这正是我们要归因的东西。
 * - **没有抛值的**还剩下「资源加载失败」「`filename` 是别处的脚本」这类，只有 `filename` 指回本站时才记账。
 *   （注：监听挂在 `window` 的**冒泡/目标**阶段而不是捕获阶段，资源加载错误那条不冒泡的事件根本到不了这里，
 *   见 `ui/ErrorBoundary.tsx` 里的说明；这一条是防以后有人把 `capture` 打开。）
 *
 * 记上账的那一步交出去的是 `siteKeyOf` 的**抛出位置**键，不是 message。
 */
export function fatalSignatureOf(signal: FatalSignal): FatalCall {
  const desc = describeReason(signal.reason);
  const message = (desc?.message ?? signal.message).trim();
  const blob = `${signal.message}\n${desc?.message ?? ""}`;
  // 抠到了栈顶帧 ⇒ 手里有代码位置，「脱敏/跨域」那句话就不成立了（见上面那条取舍）。
  const hasFrame = desc !== null && desc.frame !== "";
  // 顺序：先摘 ResizeObserver 通知（它偶尔也带着真 Error 值来），再谈脱敏豁免。
  if (RESIZE_OBSERVER_NOTICE.test(signal.message)) {
    return { kind: "ignored", why: "ResizeObserver 循环的浏览器通知，不是应用抛出的异常" };
  }
  if (!hasFrame && (OPAQUE_SCRIPT_ERROR.test(signal.message) || CROSS_ORIGIN.test(blob))) {
    return { kind: "ignored", why: "跨域/脱敏事件：message 与 error 都被浏览器抹平，归因不到本应用" };
  }
  if (message === "") return { kind: "ignored", why: "既没有 message 也没有可归因的抛值" };
  if (desc === null && !isOwnFile(signal.filename, signal.origin)) {
    return { kind: "ignored", why: `没有堆栈可看、来源又不是本站脚本（filename=${signal.filename || "空"}）` };
  }
  return { kind: "fatal", site: siteKeyOf(desc, signal) };
}

/* ------------------------------------------------------------------ 停表闩 */

/**
 * 「已经定罪，时钟该停了」那只闩。
 *
 * 为什么必须是**模块级同步闩**而不是等卡片把 `App` 卸载：从看门狗调用 `report()` 到 React 真的把
 * `App` 换成卡片，中间隔着**至少一个任务**（`react-dom` 19.3.1 逐步读出来的，行号是装好的那一份）：
 *
 * - 类组件的 `setState` = `updater.enqueueSetState`（`node_modules/react-dom/cjs/react-dom-client.development.js:29871-29884`）
 *   → `requestUpdateLane`（`:17824`）→ `resolveUpdatePriority()`（`:1495-1502`）。后者在读到 `window.event`
 *   时按**事件名**定优先级，而 `getEventPriority`（`:26252`）那张离散/连续表里没有 `"error"`，
 *   落到函数尾的 `default: return DefaultEventPriority`（`:26342-26343`）—— 也就是说这次更新拿的是 DefaultLane。
 * - `scheduleUpdateOnFiber`（`:17871`）→ `ensureRootIsScheduled`（`:20472-20484`）→
 *   `scheduleImmediateRootScheduleTask` 里那条 `scheduleMicrotask`（`:20687-20697`）→
 *   微任务里的 `scheduleTaskForRootDuringMicrotask`（`:20564`）把活儿交给
 *   `scheduleCallback(NormalPriority, performWorkOnRootViaSchedulerTask)`（`:20632`），
 *   而 Scheduler 的执行载体是 **MessageChannel 端口上的一条消息**
 *   （`node_modules/scheduler/cjs/scheduler.development.js:220-225`）。
 *
 * 一句话：从 `window` 的 `error` 监听器里那次 `setState` **不是同步提交的**，卡片要等后面那个任务才挂上来，
 * 而那之前 `useGameLoop` 的 rAF 照常排队、阶段机照常推进（实测：定罪到卡片之间跑了 139 帧，见本轮报告的
 * Follow-up §浏览器）。所以定罪的那一刻先把闩按下，`useGameLoop` 的帧回调第一句就查它
 * （`src/state/useGameLoop.ts`），一帧都不多跑 —— 实测卡片挂上之后 `tick` 的增量正好是 0。
 *
 * 与 `fxLogic.ts` 的 `degraded` 同一类：模块级、单向、只有刷新页面归零。唯一读它是 `useGameLoop`，
 * 唯一写它是「卡片确实会出现」的那两条路（看门狗定罪、`tick` 自己抛错且**有**上报句柄在场）。
 * **没有边界在场时故意不按闩** —— 那种情况下没有卡片，把时钟悄悄停掉等于再造一个「画面还在动、
 * 数字却停了」的谎，比让心跳继续跑更坏。
 */
let halted = false;

export function isFatalHalted(): boolean {
  return halted;
}

/** 按下闩，并回答「这次是不是第一次」（第二次起 `false`，调用方据此不再重复留话）。 */
export function markFatalHalted(): boolean {
  if (halted) return false;
  halted = true;
  return true;
}
