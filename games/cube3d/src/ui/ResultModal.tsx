/**
 * 结算弹层 + 关卡表（spec §8「中央：结算弹层（星级、分数、重开 / 下一关 / 回关卡表）」）。
 *
 * 出现时机就是 `status` 翻面的那一刻（`tick` 的 `idle` 分支），`status` 回到 `playing` 就整块卸载。
 * 文案按 brief：赢了给星级 + 分数 + `下一关` / `重玩` / `关卡表`；输了给
 * 「步数用完，目标未达成」+ `重开本关` / `关卡表`。
 *
 * ## 四条设计决定
 *
 * 1. **关闭时返回 `null`**，遮罩不常驻 —— 与 `LevelIntro.tsx` 文件头第 1 条同一个理由
 *    （盖满画面又吃指针的 DOM 会同时废掉转镜头与拖宝石；本项目已经为这个坑返过一次工）。
 * 2. **星级/最高分从存档读，解锁数从 store 读**。`unlocked` 是玩法入口要用的（`openLevel` 判它），
 *    所以住在 store；`stars` / `best` 只是这张卡要显示的账，读一次就在 `useMemo` 里读一次 ——
 *    频率是「每局结算一次」，比在 store 里再存一份进度少一个「两处真相会漂开」的隐患。
 *    结算那一次落盘发生在 `tick` 里（`writeProgress`），所以这里读到的必然包含刚刚这一局。
 * 3. **`tableOpen` 归本组件管，但出口自己负责清**：`onPick` / `onBack` 两条出口都写回 `false`。
 *    不在 `status` 的 effect 里重置是因为本组件在 `status === "playing"` 时本来就渲染 `null`，
 *    留着脏值的话，下一局结算会直接开到关卡表那一页。
 * 4. **关卡表是纯展示组件**（`unlocked` / `stars` / 两个回调进，别的都不碰），所以它能被
 *    `render.test.tsx` 静态渲染钉住：六个按钮、没解锁的 `disabled` 且画着锁、每个都有可访问名。
 *    禁用用真 `disabled`（brief 要求「禁用」），代价是没解锁的按钮进不了 `Tab` 序 —— 那正是
 *    它们该有的行为（不可操作的控件不该占焦点位），锁形与「未解锁」三个字负责说明为什么。
 *
 * ## 键盘（Task 19 评审 I3 之后）
 *
 * 外壳换成共用的 `FocusTrap`：打开即把焦点交给**这一页的主操作**（`data-autofocus`），`Tab` /
 * `Shift+Tab` 只在卡里成环，背景由 `App.tsx` 的 `HudBackdrop` 同时挂 `inert`。以前只有 `autoFocus`
 * 与「快捷键让路」两道，Shift+Tab 三下就能走到控制面板的「重开」（`Controls.tsx:80`），回车直接把刚
 * 结算的那一关重开了 —— 玩家还没看清星级。
 *
 * 结算页与关卡表页**复用同一个 `FocusTrap`**（同一次提交里同一棵树上的同类型元素，React 复用 fiber），
 * 所以 `titleId` 就是「哪一页」的标识：换成 `table-title` 时 effect 重跑，焦点落到「返回」上。
 *
 * `Esc`：关卡表页 = 返回结算页；结算页什么都不做（结算是一局的句号，不该被一次按键抹掉 —— 出口只有
 * 按钮，而三个按钮都在陷阱里，Tab + Enter 就能走，所以「键盘可退出」这条没有破）。
 * `App.useBoardKeys` 里「焦点在 `role="dialog"` 里就让路」那条照旧，弹层开着时 `R` 不在背后重开一局。
 *
 * 弹层开着期间还向 store 登记「占屏」（`reportModal`）：闲置自动提示与喂它的计时器据此让路（评审 I2）。
 * 这一半今天恰好有 `status !== "playing"` 挡着（`tick` 的 idle 分支早就早退），登记是为了让 `modalOpen`
 * 成为唯一判据，而不是「结算卡靠 status、目标卡靠另一个字段」那种两处真相。
 */
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { LEVELS, levelById } from "../game/levels";
import { STARS_MAX, loadSave } from "../state/save";
import { useGame } from "../state/store";
import { FocusTrap } from "./FocusTrap";
import { fmt } from "./format";

/** 三颗星。装饰性字形 + 一句字面文字：信息不只靠图形传（同 HUD 的「告急」标签那条纪律）。 */
function StarRow({ n }: { n: number }) {
  const got = Math.max(0, Math.min(STARS_MAX, Math.trunc(n)));
  return (
    <>
      <p className="star-row" aria-hidden="true">
        {Array.from({ length: STARS_MAX }, (_, i) => (
          // 逐颗延迟点亮（CSS 只给动画，延迟在这儿给，省掉三条 nth-child 规则）。
          // `animation-fill-mode: backwards` 让它在延迟期间保持隐藏，不会先闪一下再弹。
          <span key={i} className={`star${i < got ? " on" : ""}`} style={{ animationDelay: `${i * 0.13}s` }}>
            ★
          </span>
        ))}
      </p>
      <p className="star-caption">{got} / {STARS_MAX} 星</p>
    </>
  );
}

/**
 * 关卡表：六个按钮，未解锁的禁用并画锁。
 *
 * `onPick` 由调用方负责关页（见文件头第 3 条）。`cur` 只是标出「你现在在哪一关」，
 * 用 `aria-current` 而不是只靠高亮 —— 读屏用户也听得到。
 */
export function LevelTable({
  unlocked,
  stars,
  cur,
  onPick,
  onBack,
}: {
  unlocked: number;
  stars: Record<number, number>;
  cur: number;
  onPick: (id: number) => void;
  onBack: () => void;
}) {
  return (
    <FocusTrap titleId="table-title" onEscape={onBack}>
      <div className="card">
        <h2 className="card-title" id="table-title">
          关卡表
        </h2>
        <p className="card-meta">通关就把下一关打开。星级与最高分只记历史最好的一次。</p>
        <div className="lv-grid">
          {LEVELS.map((lv) => {
            const open = lv.id <= Math.max(1, Math.min(unlocked, LEVELS.length));
            const n = stars[lv.id] ?? 0;
            return (
              <button
                key={lv.id}
                type="button"
                className={`lv-btn${open ? "" : " locked"}${lv.id === cur ? " cur" : ""}`}
                disabled={!open}
                // 禁用元素不会被点，但 aria-label 仍要自解释：读屏扫过这一片时听得出「第几关、叫什么、
                // 几星、能不能进」，不必靠那个 CSS 画的锁。
                aria-label={
                  open
                    ? `第 ${lv.id} 关 ${lv.name}，${n} 星`
                    : `第 ${lv.id} 关 ${lv.name}，未解锁`
                }
                aria-current={lv.id === cur ? "true" : undefined}
                onClick={() => onPick(lv.id)}
              >
                <span className="lv-no">{lv.id}</span>
                <span className="lv-name">{lv.name}</span>
                {open ? (
                  <span className="lv-stars" aria-hidden="true">
                    {"★".repeat(n)}
                    {"☆".repeat(STARS_MAX - n)}
                  </span>
                ) : (
                  // 锁形纯 CSS 画（不引图标字体、不引图片 —— 全局硬约束：零外部请求），
                  // 外面再套一层 flex 容器，好让它和「未解锁」挤在同一个格位里
                  <span className="lv-lock">
                    <span className="lock" aria-hidden="true" />
                    <span className="lv-state">未解锁</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="card-actions">
          {/* 这一页的主操作是「返回」（回到结算页），不是任何一个关卡格：焦点落在关卡格上会让玩家
              一进来就误开另一关。锁着的格子是真 `disabled`，本来也进不了陷阱（`FocusTrap` 的选择器排除它们）。 */}
          <button type="button" className="btn" onClick={onBack} data-autofocus="">
            返回
          </button>
        </div>
      </div>
    </FocusTrap>
  );
}

/** 结算弹层的开关。渲染 `null` 的叶子组件，四条订阅都是低频字段。 */
export function ResultModal(): ReactElement | null {
  const status = useGame((s) => s.status);
  const levelId = useGame((s) => s.levelId);
  const stars = useGame((s) => s.stars);
  const score = useGame((s) => s.score);
  const unlocked = useGame((s) => s.unlocked);
  const restart = useGame((s) => s.restart);
  const openLevel = useGame((s) => s.openLevel);
  const reportModal = useGame((s) => s.reportModal);
  const [tableOpen, setTableOpen] = useState(false);

  // 只在结算这一格读一次盘（`LevelTable` 要的历史星级在这儿）
  const history = useMemo(() => (status === "playing" ? null : loadSave()), [status, levelId]);

  // 占屏登记（评审 I2）。跟着 `status` 而不是 `tableOpen`：结算页与关卡表页是同一个弹层的两页，
  // 翻到关卡表时画面仍然归它占着。cleanup 覆盖「新一局开局 → 整块卸载」这条退场，登记不会悬空。
  // 为什么结算卡也要登记（它本来有 `status !== "playing"` 挡着提示）：让 `modalOpen` 成为**唯一**判据，
  // 免得以后有人照着目标卡那半条再加一个字段，两处真相又漂开（`IdleWatch` 只读 `modalOpen`）。
  const open = status !== "playing";
  useEffect(() => {
    if (!open) return;
    reportModal("result", true);
    return () => reportModal("result", false);
  }, [open, reportModal]);

  if (status === "playing") return null;
  const level = levelById(levelId);

  if (tableOpen && history !== null) {
    return (
      <LevelTable
        unlocked={unlocked}
        stars={history.stars}
        cur={levelId}
        onPick={(id) => {
          setTableOpen(false);
          openLevel(id); // 锁着的关由 store 挡（toast），这里不重复判一遍
        }}
        onBack={() => setTableOpen(false)}
      />
    );
  }

  const won = status === "won";
  const lastLevel = levelId >= LEVELS.length;
  const best = history?.best[levelId] ?? 0;
  // 主按钮随局面变：赢了是「下一关」（最后一关除外），输了是「重开本关」。
  // 两个 `data-autofocus` 必须**互斥**（原来是两个 autoFocus，同一条纪律）：`FocusTrap` 取的是
  // 选择器匹配到的第一格，两格都标上时初始焦点就取决于 DOM 顺序，读屏用户听到的就是另一个。
  // 最后一关的「下一关」是 disabled：它既拿不到标记（focusNext 为假），也被陷阱的选择器排除。
  const focusNext = won && !lastLevel;
  const focusRestart = !focusNext;

  return (
    // 键盘出口豁免：结算页故意不吃 `Esc` —— 一局句号不该被一次按键抹掉。出口是下面三个按钮，
    // 三格都在陷阱里，Tab + Enter 就走得掉（`src/test/ui/invariants.test.ts` 扫的就是这条豁免有没有写明）。
    <FocusTrap titleId="result-title">
      <div className="card">
        <p className="card-kicker">
          第 {level.id} 关 · {level.name}
        </p>
        <h2 className={`card-title${won ? "" : " bad"}`} id="result-title">
          {won ? "过关" : "步数用完，目标未达成"}
        </h2>
        {won ? <StarRow n={stars} /> : <p className="card-lesson">目标没在 {level.moves} 步内凑齐，重来一局换条路走。</p>}
        <p className="result-score">
          本局 <strong>{fmt(score)}</strong> 分
          {best > 0 ? <span className="result-best"> · 本关最佳 {fmt(best)}</span> : null}
        </p>
        {won && lastLevel ? <p className="card-lesson">{LEVELS.length} 关全打完了 —— 回关卡表挑一关再战。</p> : null}
        <div className="card-actions">
          {won ? (
            <button
              type="button"
              className="btn btn-primary"
              // 最后一关没有「下一关」可去：留着一个禁用按钮比凭空少一格更好解释
              disabled={lastLevel}
              title={lastLevel ? "已经是最后一关" : "进入下一关"}
              onClick={() => openLevel(levelId + 1)}
              data-autofocus={focusNext ? "" : undefined}
            >
              下一关
            </button>
          ) : null}
          <button
            type="button"
            className={won ? "btn" : "btn btn-primary"}
            onClick={restart}
            data-autofocus={focusRestart ? "" : undefined}
          >
            {won ? "重玩" : "重开本关"}
          </button>
          <button type="button" className="btn" onClick={() => setTableOpen(true)} title="打开关卡表">
            关卡表
          </button>
        </div>
      </div>
    </FocusTrap>
  );
}
