/**
 * 关卡目标卡（spec §6「关卡目标卡首次进入显示一屏，可跳过」、§8「中央：关卡目标卡」）。
 *
 * 一屏讲清四件事：这是第几关、体积多大、要达成什么、这一关教什么（`levels.ts` 的 `lesson`）。
 * 「可跳过」= 只有 `开始` 这一个出口（点遮罩也算开始）。
 *
 * ## 四条容易写错的点
 *
 * 1. **关闭时整个组件返回 `null`**，不是渲染一个 `display: none` 的遮罩。`.hud` 整层
 *    `pointer-events: none`（Task 15 报告 §6 合同 #1：R3F 与 OrbitControls 的稳定态都挂在
 *    `<Canvas>` 那层 div 上，一层盖满画面又吃指针的 DOM 会同时废掉「拖空白转镜头」与「拖宝石交换」），
 *    而遮罩自己必须 `pointer-events: auto` —— 于是「常驻但隐藏」在这种层级里等于把画面中间那块
 *    指针全吃掉。挂载即存在、卸载即零开销，这条比任何 `visibility` 写法都稳。
 * 2. **首次判定读的是 `save.ts` 的 `seen` 名单，写在 effect 里，读也在 effect 里**。
 *    渲染期读存储 = 组件渲染不再纯（React 可以在任何时刻重跑渲染函数，StrictMode 开发模式就是跑两遍），
 *    代价是卡片比第一帧晚一帧出现 —— 一帧，且它挡的是「还没开始动」的棋盘，看不出来。
 *    `shownFor` 那份 `useRef` 是 StrictMode 双跑的挡板：`markLevelSeen` 当场就把这关记进存储了，
 *    于是同一次挂载的第二次 effect 会读到「已看过」，没有这道挡板的话卡片会在开发模式下弹一下就消失。
 * 3. **卡片内容取 `openFor` 那一关，不取 `levelId`**：换关时如果新关卡是「已看过」的，effect 会顺手
 *    把卡关掉；万一某条路径让卡多活了一帧，它显示的也永远是把它弹出来的那一关，不会串台。
 *
 * 4. **开着期间向 store 登记「弹层占屏」**（`reportModal("intro", …)`）：闲置自动提示与喂它的计时器都据此
 *    让路（评审 I2）。目标卡不改 `status`，所以「读课文的这 6 秒不许亮提示」这件事只能由这个登记来说，
 *    判据不能是 `status`。卸载/关掉都由 effect 的 cleanup 收尾，不留悬空登记。
 *
 * 键盘：卡片外壳换成共用的 `FocusTrap`（Task 19 评审 I3）—— 打开即把焦点交给 `开始`
 * （`data-autofocus`），`Tab` / `Shift+Tab` 在卡片里成环、走不出去，`Esc` 与 `Enter` 同样等于开始。
 * 背景那一半由 `App.tsx` 的 `HudBackdrop` 在同一时刻挂 `inert`，两半合起来才是 `aria-modal` 那句承诺。
 * `App.useBoardKeys` 里「焦点在 `role="dialog"` 里就让路」那条照旧：卡片开着时 `R` / `T` / `Space`
 * 不会在背后偷偷生效。
 */
import { type ReactElement, useEffect, useMemo, useRef, useState } from "react";
import { LEVELS, levelById } from "../game/levels";
import { emptyTally } from "../game/objectives";
import { hasLevelSeen, markLevelSeen } from "../state/save";
import { useGame } from "../state/store";
import { GEM_KINDS } from "../three/gems";
import { objectiveView } from "./format";
import { FocusTrap } from "./FocusTrap";

/** 目标行（与 HUD 共用 `objectiveView`，所以两处的一条目标永远是同一句话、同一个进度算法）。 */
function TargetList({ levelId }: { levelId: number }) {
  const level = useMemo(() => levelById(levelId), [levelId]);
  // 开局那一刻的进度必然是空的 —— 这里显式造一份空 tally，而不是去订 store 的 `tally`
  // （订了就等于把连锁频率的 React 重渲染引进一张只弹一次的卡里）。
  const blank = useMemo(() => emptyTally(level.typeCount), [level]);
  return (
    <ul className="objectives card-targets">
      {level.targets.map((obj, i) => {
        const v = objectiveView(obj, blank, (t) => GEM_KINDS[t]?.name ?? `类型 ${t}`);
        return (
          <li className="objective" key={`${obj.kind}-${i}`}>
            <div className="obj-head">
              {v.types.map((t, ti) => (
                <span
                  key={`${t}-${ti}`}
                  className="swatch"
                  style={{ background: GEM_KINDS[t]?.hex ?? "#8a97a6" }}
                  title={GEM_KINDS[t]?.name ?? ""}
                  aria-hidden="true"
                />
              ))}
              <span className="obj-label">{v.label}</span>
              <span className="obj-progress">{v.progress}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function IntroCard({ levelId, onStart }: { levelId: number; onStart: () => void }) {
  const level = useMemo(() => levelById(levelId), [levelId]);
  return (
    // 外壳给焦点陷阱 + `aria-modal`（见 `FocusTrap.tsx` 文件头）。两条出口都在：点遮罩空白处 = 开始
    // （鼠标用户），`Esc` = 开始（键盘用户），而 `开始` 按钮本身在陷阱里，Tab + Enter 也走得掉。
    <FocusTrap titleId="intro-title" onEscape={onStart} onBackdrop={onStart}>
      <div className="card">
        <p className="card-kicker">
          第 {level.id} 关 / 共 {LEVELS.length} 关
        </p>
        <h2 className="card-title" id="intro-title">
          {level.name}
        </h2>
        <p className="card-meta">
          体积 {level.w}×{level.h}×{level.d} · {level.typeCount} 种宝石 · {level.moves} 步
        </p>
        <TargetList levelId={level.id} />
        <p className="card-lesson">{level.lesson}</p>
        <div className="card-actions">
          {/* `data-autofocus` 而不是 `autoFocus`：焦点由 `FocusTrap` 在 effect 里交出去（理由写在它文件头）。
              这一格就是这张卡的「主操作」= 开始。 */}
          <button type="button" className="btn btn-primary" onClick={onStart} data-autofocus="">
            开始
          </button>
        </div>
      </div>
    </FocusTrap>
  );
}

/**
 * 目标卡的开关：**关着的时候渲染 `null`** 的叶子组件。订阅 `levelId` 的是它自己而不是 `App` ——
 * 见 `App.tsx` 里那条「`App` 的 `useGame` 订阅到 `booted` 为止，别再添第二条」的合同（重渲染 `App`
 * 等于 reconcile 整棵 `<Canvas>` 子树）。
 */
export function LevelIntro(): ReactElement | null {
  const levelId = useGame((s) => s.levelId);
  const reportModal = useGame((s) => s.reportModal);
  const [openFor, setOpenFor] = useState<number | null>(null);
  // 本会话内已经为哪几关做过决定（见文件头第 2 条）
  const decided = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (decided.current.has(levelId)) return;
    decided.current.add(levelId);
    const fresh = !hasLevelSeen(levelId);
    // 一进来就记账：卡片开着时刷新，也不该再弹第二次（spec 要的是「首次进入」，不是「首次看完」）
    if (fresh) markLevelSeen(levelId);
    setOpenFor(fresh ? levelId : null);
  }, [levelId]);

  // 占屏登记（见文件头第 4 条）：跟着 `openFor` 走，不是跟着 `levelId` —— 「卡开着」与「卡在弹」是同一件事，
  // 而 cleanup 覆盖关掉、换关、卸载三种退场（StrictMode 的 effect 双跑也走这一对，净效果仍是「在场」）。
  useEffect(() => {
    if (openFor === null) return;
    reportModal("intro", true);
    return () => reportModal("intro", false);
  }, [openFor, reportModal]);

  if (openFor === null) return null;
  return <IntroCard levelId={openFor} onStart={() => setOpenFor(null)} />;
}
