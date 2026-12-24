/**
 * 渲染异常的兜底卡（spec §9 的 `resolveBoard` 超连锁 / Canvas 初始化失败 / 组件抛错 三行）。
 *
 * ## 通到这张卡上的四条路（第 3、4 条是 Task 20 评审 I1 补的）
 *
 * 1. **React 渲染期抛错** → 边界本体（`getDerivedStateFromError` / `componentDidCatch`）。含 `<Canvas>`
 *    子树里那种：R3F 会把它重新抛回 DOM 那一侧（下面第 1 节）。
 * 2. **`tick` 在 `useGameLoop` 的 rAF 回调里抛错**（`resolveBoard` 的 chain overflow）→ 那边的 try/catch
 *    经 `FatalContext` 交给同一个 `report`。
 * 3. **帧循环里抛出去、谁也没接的异常** —— R3F 自己的 `loop()` / 任何 `useFrame` 订阅者 / three 内部。
 *    这条路边界**天生接不到**（React 只包它自己发起的渲染），于是由本文件末尾那只 `FatalWatchdog`
 *    从 `window` 的 `error` / `unhandledrejection` 收，判据与记账在 `src/state/fatalLedger.ts`。
 * 4. **`unhandledrejection`** 与第 3 条共用那只看门狗（同一个账本、同一套判据）。
 *
 * 第 3 条就是评审量到的那个洞：把 `WebGL2RenderingContext.prototype.drawElements` 打成抛错，
 * 1.5 秒里 52 条未捕获异常、`dialogs="none"`、画面停在最后一帧而 HUD 的分数与步数照涨。
 *
 * ## 为什么边界挂在 `App` 外面（`main.tsx`），而不是把 `<Canvas>` 单独包一层
 *
 * 1. **`<Canvas>` 里的异常只有 `App` 之上才接得住。** R3F 把子树渲进**另一个 reconciler 根**，
 *    但它自己已经把错误递回 DOM 这一侧了：Canvas 内部挂一个 `ErrorBoundary`，`componentDidCatch`
 *    只做一件事 —— `this.props.set(err)`（`@react-three/fiber/dist/events-e51d7528.esm.js:96-111`），
 *    那个 `set` 是 `CanvasImpl` 的 `useState`（`dist/react-three-fiber.esm.js:56`），于是同一次重渲染里
 *    `if (error) throw error;`（同文件 `:61`，注释原文 "Throw exception outwards if anything within
 *    canvas throws"）在 **DOM 树里**把异常重新抛出。抛出点是 `CanvasImpl`，所以能接住它的边界必须在
 *    `<Canvas>` 的**上面**。挂在 `App` 里、`<Canvas>` 外面那一层同样在上面，但接不到 `App` 自己的
 *    渲染与 `App` 那两条 effect（开局引导就在里面），也接不到 HUD —— 于是取「包住整个 `App`」这一档。
 * 2. **接住之后 rAF 不会再空转。** 边界换成卡片时 `App` 整棵**卸载**，`useGameLoop` 的 cleanup
 *    （`src/state/useGameLoop.ts:83`）与 R3F 自己的卸载各自把循环停掉；不是「画不画」的问题，
 *    是别再拿一条死树当目标跑规则。
 *
 * ## 第二条入口：不是从 React 渲染里抛的那种（上面第 2 条）
 *
 * `tick` 里 `resolveBoard` 抛的 `chain overflow`（`src/game/resolve.ts:71`）发生在
 * `useGameLoop` 的 rAF 回调里，而 rAF 回调**不经过 React 的错误边界**（React 只包住它自己发起的
 * 渲染；循环抛出去的东西按未捕获异常处理，界面上什么都不留）。所以这里额外开一个 context：
 * `useGameLoop(onError)` 把 catch 到的异常交给同一个边界，走同一张卡、同一个 `console.error`。
 * 消费方只有 `App` 一处，且拿到的函数**从不换身份**（bound 实例方法），所以 `App` 不会因为
 * 这个 context 重渲染 —— 那条「`App` 不许有第二次重渲染」的合同管的是 store 订阅，这里连订阅都不是。
 *
 * ## 第三、四条入口为什么必须挂在**边界自己**身上，而不是 `App` 里
 *
 * 看门狗（文件末尾 `FatalWatchdog`）由本边界的 `render()` 直接渲在 `FatalContext.Provider` 里、
 * 与 `this.props.children` **同级**。这个位置是它成立的前提，不是排版偏好：
 *
 * - 边界定罪时换掉的是 `this.props.children` 那一棵（`App` 整棵），**同级的兄弟节点原样留着** ——
 *   于是那条 `window.addEventListener("error", …)` 不会被它正在报告的那次异常摘掉。
 *   写反了就正好落进这个坑：监听一旦住在 `App` 里，第 3 条路定罪的那一刻 `App` 卸载、监听跟着摘，
 *   此后画面死透、监听已散，剩下的只有一屏余震。`src/test/wiring.test.ts` 把「`App.tsx` 里不许出现
 *   `window.addEventListener("error"` / `"unhandledrejection"`」钉成了机检。
 * - 反过来，边界**自己 render 出来的东西**抛错是不归它管的（错误边界不接自己 render 的异常），
 *   所以这只看门狗必须小到「render 只返回 `null`、effect 只挂两条监听」—— 它没有可抛错的内容。
 * - 定罪之后停表是**同步**的（`fatalLedger.markFatalHalted()`），不等这一轮提交：`setState` 从
 *   `window` 的 `error` 监听器里发出去时拿到的是 DefaultLane → Scheduler 的 NormalPriority 任务
 *   （推导与 `react-dom` 逐行引用都在 `src/state/fatalLedger.ts` 文件末那段）。
 *
 * 「要不要把一次噪声当真」整块判据不在这里，在 `src/state/fatalLedger.ts`（纯函数，node 里钉）；
 * 本文件只负责摊平事件字段、递时钟、按返回值上报。**一条孤立异常绝不会黑掉一局**：
 * 判据要 1 秒窗内出现三个**不同抛出位置**，或同一个位置连续重放满 2.5 秒 —— 键是位置而不是 message，
 * 所以「每帧换一个 message」不会伪装成三个根因（取舍与代价都写在那边文件头）。
 *
 * ## 为什么这里不顺手加一个「自动重挂」
 *
 * 两条现成的路都查过、都不通：
 *
 * - **R3F 内部那个边界本身没有恢复能力**：它的 `componentDidCatch` 只写一次 state，`render` 从此
 *   返回 `null` —— 整张类只有 constructor / `componentDidCatch` / `render` 加一个
 *   `getDerivedStateFromError`，没有任何 reset（`dist/events-e51d7528.esm.js:96-111`）。
 *   错误又被 `:61` 重新抛进 DOM 树，所以我们接到的是「那边已经放弃治疗」的那一份。
 * - **上下文丢了也不等于「重挂一下就好」**：three 自己监听 `webglcontextlost` 把 `_isContextLost`
 *   置真（`three/build/three.module.js:16940-16948`），此后 `render()` 直接早退（同文件 `:17473`），
 *   而 R3F 那侧没有任何恢复逻辑（整个 `@react-three/fiber` 包里搜不到 `webglcontextlost`）。
 *   重挂 React 树并不会把上下文要回来 —— 那是 `ui/ContextLost.tsx` 那张卡的活，不是这张卡的活。
 *
 * 于是原地恢复被明确排除：「刷新重试」就是这张卡的全部承诺。
 *
 * ## 卡片为什么不带 `FocusTrap`
 *
 * 边界一显示卡片，页面其余部分已经卸载，**这张卡上那个按钮就是整个文档里唯一可聚焦的东西**，
 * 没有可走漏的顺序可陷阱。`autoFocus` 在这种「整页只剩一格格」的场合是安全的（`FocusTrap` 文件头
 * 那条「同一次挂载里两格都 autoFocus」的坑在这里不存在：就一格）。
 */
import { Component, type ErrorInfo, createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import {
  type FatalLedger,
  type FatalSignal,
  createFatalLedger,
  fatalSignatureOf,
  markFatalHalted,
  noteFatal,
} from "../state/fatalLedger";

/** 卡片文案（brief Step 1 逐字：出错了 + `message` + 刷新重试）。 */
export const ERROR_CARD_TITLE = "出错了";
export const ERROR_CARD_ACTION = "刷新重试";

/**
 * `unknown` → 卡片上那一句。
 *
 * 只认 `Error`（有 `message`）与字符串两种形状，其余给一句人话：React 的 `throw` 不要求是 `Error`
 * （`throw "xxx"`、`throw undefined` 都进得来），直接把 `String(error)` 印上去会得出
 * `[object Object]`，比不显示更难查。真正可查的东西在控制台（`componentDidCatch` 那一条）。
 */
export function errorCardMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string" && error !== "") return error;
  return "未知的渲染异常（详见控制台）";
}

/** 没有任何边界在场时的落点：`console.error` —— 这条文件的全部意义就是「不许静默」。 */
function logFatalOutsideBoundary(error: unknown): void {
  console.error("[CUBEFALL] 渲染异常（没有被 ErrorBoundary 接住）", error);
}

/** 上报句柄的类型（`useGameLoop` 的签名要引用它）。 */
export type FatalReporter = (error: unknown) => void;

const FatalContext = createContext<FatalReporter>(logFatalOutsideBoundary);

/** 当前挂载的 `ErrorBoundary` 交给非 React 路径（rAF 回调）用的那只手。 */
export function useFatalReporter(): FatalReporter {
  return useContext(FatalContext);
}

/** 卡片本体。**只有 DOM + CSS**，复用弹层那套 `.scrim` / `.card`，不引任何图片、字体、图标（硬约束：零外部请求）。 */
export function ErrorCard({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    // `role="alertdialog"`：这屏不是「可以放着不管」的对话框，画面已经停了。`aria-describedby` 指向
    // 那句 message，读屏用户才听得见异常本身（跟看得见的人读到的同一句话）。
    <div className="scrim" role="alertdialog" aria-modal="true" aria-labelledby="fatal-title" aria-describedby="fatal-detail">
      <div className="card">
        <p className="card-kicker">CUBEFALL</p>
        <h2 className="card-title bad" id="fatal-title">
          {ERROR_CARD_TITLE}
        </h2>
        <p className="card-lesson" id="fatal-detail">
          {errorCardMessage(error)}
        </p>
        <p className="card-meta">棋盘与进度都在本地存档里，刷新就按存档重开这一关（分数归零，星级与解锁还在）。</p>
        <div className="card-actions">
          <button type="button" className="btn btn-primary" onClick={onRetry} autoFocus>
            {ERROR_CARD_ACTION}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 边界的状态。为什么另开一个 `caught` 布尔而不把 state 写成 `ErrorState | null`：
 * React 允许 `throw undefined` / `throw "字符串"`，「有没有错」不能靠 `state.error` 真不真来判断；
 * 而把整个 state 做成可空在类型上过不去 —— `Component` 的 `state` 声明是 `Readonly<any>`，
 * TS 认为 `null` 不是合法的对象形状（`main.tsx` 那里会直接报 TS2786「cannot be used as a JSX component」）。
 * 所以「没接住过」这件事由 `caught: false` 来说，`error` 只装东西、不兼职当开关。
 */
interface ErrorState {
  caught: boolean;
  error: unknown;
}

/** 初始状态：什么都没接住过。只读用途，从不原地改，所以整个模块共用这一份。 */
const CLEAN: ErrorState = { caught: false, error: null };

/** 用法与两条入口见文件头。 */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorState> {
  override state: ErrorState = CLEAN;

  /**
   * context 里给出去的那只**稳定**的手（类字段箭头函数：身份不随重渲染变，
   * 于是 `App` 这个消费者永远不会因为 context 变化而重渲染）。
   * 已经接住过一次就什么都不做 —— 卡片已经在屏幕上了，再 setState 只会多一次无意义的重渲染。
   */
  private readonly report: FatalReporter = (error: unknown): void => {
    if (this.state.caught) return;
    console.error("[CUBEFALL] 已接住一次非渲染路径的异常（rAF / 手动上报）", error);
    this.setState({ caught: true, error });
  };

  /** 只回一个 partial：React 把它并进 `CLEAN` 那份，于是「接住了」这件事是 `caught: true`。 */
  static getDerivedStateFromError(error: unknown): Partial<ErrorState> {
    return { caught: true, error };
  }

  /** 不许静默：整条组件栈都留在这儿（`getDerivedStateFromError` 那一步只拿得到 error 本身）。 */
  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[CUBEFALL] 渲染异常已被 ErrorBoundary 接住", error, info.componentStack);
  }

  override render(): ReactNode {
    return (
      <FatalContext.Provider value={this.report}>
        {/* 与下面那一整块**同级**，不在 `this.props.children` 里面 —— 定罪时换掉的只有 children 那一棵，
            这只看门狗的 `window` 监听因此活得过它正在报告的那次异常（为什么必须这样摆，见文件头
            「第三、四条入口为什么必须挂在边界自己身上」那一节）。 */}
        <FatalWatchdog />
        {this.state.caught ? (
          // 刷新页面 = 唯一的恢复路径。不做「原地清掉 state 继续跑」：会抛的东西多半依赖已经被换成
          // 半个空值（`board: null` 那一类），留着半死的画面比退回卡片更难判断发生了什么。
          <ErrorCard error={this.state.error} onRetry={() => window.location.reload()} />
        ) : (
          this.props.children
        )}
      </FatalContext.Provider>
    );
  }
}

/**
 * 帧循环里那些「边界天生看不到」的异常的收件人（文件头第 3、4 条入口）。
 *
 * 它只做四件事，而且**故意只能做这四件**：摊平事件字段 → 交给 `fatalSignatureOf` 归因 →
 * 记进账本 → 定罪时按下面那三下。任何一点聪明（自己判字符串、自己节流、自己攒 state）都会让
 * 「什么算致命」这件事同时存在两处真相，而判据的可信度全靠它只有一份、能在 node 里逐条走。
 *
 * `window` 的 `error` 监听为什么**不带 `capture`**：资源加载失败（图片 / `<script>` 404）走的也是
 * `error` 事件，但那种事件**不冒泡**，只有捕获阶段才路过的 `window` —— 不带 `capture` 就天然收不到它们，
 * 而「一个外链加载失败」从来不是「游戏坏了」（本应用零外部请求，那种事件本身就不该存在）。
 * 脚本未捕获异常则是**在 `window` 上派发**的，冒泡与否都一样收得到（评审 I1 数到 1.2 秒里 61 条）。
 *
 * 监听挂在 `window` 而不是 `document`：全局未捕获异常就是规范给 `window` 派发的那一条
 * （`window.onerror` 是它的属性形式），而 `document` 上那条捕获监听（`ui/ContextLost.tsx`）
 * 是为了 `webglcontextlost` 那种不冒泡、只能靠捕获阶段过 `document` 的事件才必要的，这里用不上。
 */
function FatalWatchdog(): null {
  const report = useContext(FatalContext);
  // 账本在渲染期惰性建一次（同 `Effects.tsx` 的探针、`GemField` 的缓冲：`useRef(初值)` 每次重渲染都会白建一份）
  const ledgerRef = useRef<FatalLedger | null>(null);
  if (ledgerRef.current === null) ledgerRef.current = createFatalLedger();

  useEffect(() => {
    const ledger = ledgerRef.current;
    if (ledger === null) return; // 上面渲染期刚建好，这一句只替 typechecker 收窄
    const origin = window.location.origin;
    /** 被归因判掉的噪声：每种 `why` 只留一句话，免得一条每帧重放的噪声把控制台埋了。 */
    const told = new Set<string>();

    const note = (signal: FatalSignal): void => {
      // 定过罪就闭嘴：卡片已经在屏幕上，之后的每一条都是余震。这条早退同时挡住「处理器自己抛 →
      // 再进处理器」那种环（`report` 里那次 `setState` 不会抛，但依赖「不会抛」不是设计，早退才是）。
      if (ledger.tripped) return;
      const call = fatalSignatureOf(signal);
      if (call.kind === "ignored") {
        if (!told.has(call.why)) {
          told.add(call.why);
          console.warn("[CUBEFALL] 收到一条归因不到游戏的异常，已忽略（不计入致命判据）", call.why, signal.message);
        }
        return;
      }
      // 记账的键是 `call.site` = **抛出位置**（不是 message）：同一个位置每帧换一个 message 也只算一个根因，
      // 否则「`reading '57'` 换个下标」那种会自愈的抖动会在三个坏帧内把一局能打的游戏换成这张卡
      // （上一轮 Important 1 实测：同一台机器、同样 500ms 自愈，带计数器的那次 410ms 就出卡）。
      // 判据本身在 `fatalLedger.ts`，这里一个字都不判。
      if (!noteFatal(ledger, call.site, performance.now())) return;
      // 先按闩再上报：`setState` 到卡片挂上之间隔着至少一个任务（`fatalLedger.ts` 文件末那段推导），
      // 那期间 `useGameLoop` 的帧回调第一句就会读到闩并停下 —— 分数不再对着一个已经停住的画面往上涨。
      if (markFatalHalted()) {
        console.error("[CUBEFALL] 未捕获异常已经连成一片：已停表，画面交给错误卡", signal.reason ?? signal.message);
      }
      report(signal.reason ?? signal.message);
    };

    const onError = (e: ErrorEvent): void => {
      note({ message: e.message, filename: e.filename, reason: e.error, origin });
    };
    const onRejection = (e: PromiseRejectionEvent): void => {
      // `unhandledrejection` 没有 message / filename 那两格（`lib.dom.d.ts:28610-28622` 只有 promise / reason），
      // 所以归因只能看 `reason`：拿不到可归因的内容时 `fatalSignatureOf` 自己会判掉。
      note({ message: "", filename: "", reason: e.reason, origin });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [report]);

  return null;
}

