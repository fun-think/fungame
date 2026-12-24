/**
 * HUD —— 棋盘之上的只读信息层（spec §8「HUD（Canvas 外的 DOM）」、Task 16 Step 2 / 4b）。
 *
 * 三条纪律：
 *
 * 1. **只读 store，不写**（唯一的例外是 `IdleWatch`：它调 `hintNow()` / `resetIdle()` 两个 action，
 *    从不 `useGame.setState`）。
 * 2. **订阅面窄**：每个小组件只订自己那一两个字段，谁都不订 `board` / `shown` / `previewCells` /
 *    `fadeMap` —— 那些是每帧或每次指针移动都换引用的东西，订了就是把 60Hz 的 React 重渲染请进来。
 *    目标进度只在 `tally` 换引用时重算（一次连锁 2~3 次），代价是 `targets.length` 次 `progressOf`，
 *    **与棋盘格数无关**。
 * 3. **整层 `pointer-events: none`**（`.hud`），只有真正要点的东西才 `auto`。R3F 与 OrbitControls
 *    的稳定态都挂在 `<Canvas>` 那层 div 上（Task 15 报告 §6 合同 #1），一层盖满画面的 DOM 会把
 *    「拖空白转镜头」和「拖宝石交换」一起弄死。
 */
import { useEffect, useMemo, useState } from "react";
import { LEVELS, levelById } from "../game/levels";
import { GEM_KINDS } from "../three/gems";
import { canAutoHint, useGame } from "../state/store";
import { clampPct, fmt, objectiveView } from "./format";

/** 步数低于这个数就转警示色（brief Step 2）。 */
const WARN_MOVES = 5;

/** 连锁浮标的停留时长，与 CSS `.chain` 那条 `chain-fade` 的动画时长**必须同值**（淡到 0 正好被卸载）。 */
const CHAIN_MS = 1200;

/** 闲置多久自动亮提示（spec §7.3）。 */
const IDLE_HINT_MS = 6000;

/** 活动重置闲置计时的门槛：低于这个值就不写 store（见 `IdleWatch` 里的理由）。 */
const IDLE_RESET_FLOOR = 200;

/** 类型 id → 中文名。越界（关卡给了 `typeCount > GEM_KINDS.length`）时给出可读兜底而不是崩。 */
function gemName(type: number): string {
  return GEM_KINDS[type]?.name ?? `类型 ${type}`;
}

/** 类型 id → 色块底色。同上，越界用中性灰，不写出 `background: undefined`。 */
function gemHex(type: number): string {
  return GEM_KINDS[type]?.hex ?? "#8a97a6";
}

/** 进度条。`role="progressbar"` 要有可访问名，故 `label` 必传。 */
function Bar({ ratio, label }: { ratio: number; label: string }) {
  const pct = clampPct(ratio);
  return (
    <div
      className="bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
    >
      <div className="bar-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** 顶部左：`第 N 关 / 共 M 关 · 名称` + 目标清单（五类目标各有画法，见 `objectiveView`）。 */
function LevelBlock() {
  const levelId = useGame((s) => s.levelId);
  const tally = useGame((s) => s.tally);
  const level = useMemo(() => levelById(levelId), [levelId]);
  return (
    <section className="hud-cluster hud-left">
      <h1 className="brand">CUBEFALL / 立方坠落</h1>
      <p className="level">
        第 {level.id} 关 / 共 {LEVELS.length} 关 · {level.name}
      </p>
      <ul className="objectives">
        {level.targets.map((obj, i) => {
          const v = objectiveView(obj, tally, gemName);
          return (
            <li className="objective" key={`${obj.kind}-${i}`}>
              <div className="obj-head">
                {v.types.map((t, ti) => (
                  <span
                    // key 带上标：`clearEach` 万一被写成重复的类型（坏关卡数据），重复 key 会先在控制台吵起来
                    key={`${t}-${ti}`}
                    className="swatch"
                    style={{ background: gemHex(t) }}
                    title={gemName(t)}
                    aria-hidden="true"
                  />
                ))}
                <span className="obj-label">{v.label}</span>
                <span className="obj-progress">{v.progress}</span>
              </div>
              {/* aria 用 objectiveView 给的整句（含宝石名与「已消/需求」），不是「标签+进度」：
                  色块是 aria-hidden 的，`clearEach` 那三种颜色只存在于这句里 —— 只念「每种各消除进度 40%」
                  等于没告诉读屏用户是**哪三种**。
                  ⚠️ 这三行原本是 JSX **子节点**里的 `//` 注释（没包在花括号里），于是被当文字渲染进了目标卡，
                  2026-11-15 的浏览器验收在画面上直接看见了这段蓝字。测试查不出它：断言看的是 aria 与元素个数，
                  没有一条问「画面上有没有多余文字」。别把这类注释再写回子节点位置。 */}
              <Bar ratio={v.ratio} label={v.aria} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 顶部中：分数 + 三星门标进度。 */
function ScoreBlock() {
  const score = useGame((s) => s.score);
  const levelId = useGame((s) => s.levelId);
  const threeStar = useMemo(() => levelById(levelId).threeStar, [levelId]);
  return (
    <section className="hud-cluster hud-mid">
      <p className="score-num">{fmt(score)}</p>
      <p className="score-cap">
        分数 · 三星 {fmt(threeStar)}
      </p>
      <Bar ratio={threeStar > 0 ? score / threeStar : 1} label="三星门标进度" />
    </section>
  );
}

/** 顶部右：剩余步数大字。`<= 5` 转警示色，并额外给一个字面标签（不能只靠颜色传信息）。 */
function MovesBlock() {
  const movesLeft = useGame((s) => s.movesLeft);
  const warn = movesLeft <= WARN_MOVES;
  return (
    <section className={`hud-cluster hud-right moves${warn ? " warn" : ""}`}>
      <p className="moves-num">{movesLeft}</p>
      <p className="moves-cap">剩余步数</p>
      {warn ? <p className="moves-tag">告急</p> : null}
    </section>
  );
}

/**
 * 右下：连锁浮标。`chainShown` 由 store 在每层推进时写成 1、2、3…，收尾归零（store 的 resolving 分支）。
 *
 * **计时器归第二条 effect 管，绝不归 `[chain]` 那条管**（评审 I1）。上一版把 `setTimeout` 与
 * `clearTimeout` 都写在 `[chain]` 那条里，于是 `chainShown` 收尾变 0 时 React 会先跑**上一条** effect
 * 的清理（把淡出计时器 cancel 掉）再走进本轮的 `chain < 2` 早退 —— 没人接手，浮标就永久停在最后一层。
 * 而 `LAYER_MS`(540) < `CHAIN_MS`(1200)，那条计时器在连锁期间根本来不及到期，所以这条 bug 是**每次**都中：
 * `prefers-reduced-motion` 下（CSS `.chain { animation: none }`）会留一条永久可见的「连锁 ×2」；
 * 默认动效下元素以 opacity 0 活着，下一轮连锁若顶层数恰好等于它，连重挂都不会发生 → 那一轮的浮标根本不出现。
 *
 * 现在的两条规则：
 * - `[chain]`：**只**负责「这一层要显示」，`chain < 2` 时什么都不做（收尾的 0 不许碰画面，让淡出跑完）。
 * - `[shown]`：淡出计时器的**唯一**主人。`shown` 每次要显示都是**新对象**（不是同值），所以
 *   「×2 → ×3」会重新武装计时器（保住连续上浮的观感），「×2 结束 → 1.2s 后又来一轮 ×2」也会重挂重播
 *   ——层数相同不代表「没变化」，这正是上一版那句 `key={held}` 的漏洞。
 *
 * 卸载时 `[shown]` 的清理同样 `clearTimeout`，不会留下写已卸载组件的计时器。
 */
function ChainBadge() {
  const chain = useGame((s) => s.chainShown);
  const [shown, setShown] = useState<{ n: number; nonce: number } | null>(null);

  useEffect(() => {
    if (chain < 2) return;
    // 新对象而不是同值：让第二条 effect 每次都重新计时，哪怕层数没变
    setShown((prev) => ({ n: chain, nonce: (prev?.nonce ?? 0) + 1 }));
  }, [chain]);

  useEffect(() => {
    if (shown === null) return;
    const timer = window.setTimeout(() => setShown(null), CHAIN_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  if (shown === null) return null;
  // key 用 nonce 而不是层数：层数相同的新连锁也要重挂，CSS 那 1.2s 淡出动画才会从头播
  return (
    <p className="chain" key={shown.nonce} role="status">
      连锁 ×{shown.n}
    </p>
  );
}

/**
 * 闲置自动提示 + 活动归零（Step 4b，spec §7.3：「这是可用性而非奖励」→ 不计数、不惩罚、不扣步数）。
 *
 * 渲染 `null` 的哑组件：两个 effect 的载体。放在 `Hud` 里面而不是 `App` 里，是为了让它的订阅
 * 只重渲染它自己（重渲染 `App` = 重渲染 `<Canvas>` 整棵 R3F 子树）。
 */
export function IdleWatch(): null {
  // 订「够不够久」这条布尔，不订 `idleMs` 本身：那个每帧都涨，订数值 = 每帧重渲染。
  // `useSyncExternalStore` 用 Object.is 比快照，布尔只在跨过阈值那一帧翻一次。
  const ripe = useGame((s) => s.idleMs >= IDLE_HINT_MS);

  useEffect(() => {
    if (!ripe) return;
    const g = useGame.getState();
    // 判据整块住在 `store.ts` 的 `canAutoHint` 里（Task 20）：三条布尔（在局中、还没提示、没有弹层占屏）
    // 是「可用性」这条规则本身，而测试环境是 node —— 组件的 effect 在测试里跑不起来，判据留在下面这一行
    // 就等于「删掉 `!modalOpen` 那半句，全测试照绿」。搬到 store 里之后 `store.test.ts` 钉的是真状态：
    // `reportModal("intro", true)` 之后 `canAutoHint` 必须为假。
    // `hintNow()` 自己会把 idleMs 归零（store 里那条 set 带着 `idleMs: 0`）；不提示的那些情况只清零、
    // 等下一轮，否则 `ripe` 会一直为真而 effect 又不再重跑（依赖没变），这事就永久卡在那儿。
    // 这里是第二道保险 —— 第一道是 `tick` 在弹层占屏时根本不再给 `idleMs` 加钱（`ripe` 压根翻不真），
    // 这一条挡的是「同一批 effect 里弹层刚打开、ripe 已经为真」那种先后顺序。
    if (canAutoHint(g)) g.hintNow();
    else g.resetIdle();
  }, [ripe]);

  useEffect(() => {
    const onActivity = (): void => {
      const g = useGame.getState();
      // 门槛用 IDLE_RESET_FLOOR 而不是 `!== 0`：`tick` 每帧都给 idleMs 加钱，所以「不等于 0」几乎恒真，
      // 转一次镜头的每一次 pointermove 都要写一遍 store（全场选择器跟着重算）。200ms 的门在 6s 的阈值
      // 面前语义无损：自动提示只会晚 0.2 秒，而稳态下事件不再写 store。
      if (g.idleMs >= IDLE_RESET_FLOOR) g.resetIdle();
    };
    // 挂**捕获**阶段：window 的 capture 监听先于任何元素级处理器跑，将来谁在原生事件上调了
    // `stopPropagation()` 也不会漏掉这次重置。（顺带记一条查过的 Fact：R3F 给事件对象挂的那个
    // `stopPropagation()` 只置它自己的 `stopped` flag、**不碰 DOM 传播**，所以今天冒泡阶段其实也收得到 ——
    // 这条不是猜测，是 `@react-three/fiber` 事件模块里那句「Hijack stopPropagation, which just sets a flag」。）
    const opt = { capture: true } as const;
    const events = ["pointerdown", "pointermove", "keydown", "wheel"] as const;
    for (const name of events) window.addEventListener(name, onActivity, opt);
    return () => {
      for (const name of events) window.removeEventListener(name, onActivity, opt);
    };
  }, []);

  return null;
}

/** HUD 根：顶部三块 + 右下连锁浮标 + 闲置看门狗。放在 `.hud`（`pointer-events: none`）里面。 */
export function Hud() {
  return (
    <>
      <LevelBlock />
      <ScoreBlock />
      <MovesBlock />
      <ChainBadge />
      <IdleWatch />
    </>
  );
}
