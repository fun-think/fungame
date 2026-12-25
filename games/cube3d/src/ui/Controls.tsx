/**
 * 控制面板 —— 底部左那一排（spec §8「底部左」、Task 16 Step 3）。
 *
 * 这一层是 HUD 里**唯一**要接指针的地方，所以 `.controls` 自己 `pointer-events: auto`，
 * 而它外面的 `.hud` 保持 `none`（Task 15 报告 §6 合同 #1：R3F 与 OrbitControls 都挂在 `<Canvas>`
 * 那层 div 上，任何盖满画面又吃指针的 DOM 会同时废掉转镜头与拖宝石）。
 *
 * 全部是真 `<button>` / `<input>` + `aria-label`（Review Focus #6：只有键盘时也要能走完全部控件）。
 * `Tab` 因此必须留给焦点导航 —— `App.useBoardKeys` 里 `Tab` 故意没绑。
 *
 * 快捷键不在这里重复绑：`T / Esc / Space / R / V / [ ]` 全在 `App.useBoardKeys` 一处。那里的
 * 「焦点在表单控件里就让路」（`tag === "INPUT" || "TEXTAREA" || "SELECT" || isContentEditable` 那条，
 * 外加 `e.key === " " && tag === "BUTTON"` 一行把空格让给聚焦的按钮）正是为这一排的滑杆与复选框写的：
 * 滑杆聚焦时按 `[` `]` 不该再叠一层，空格开复选框不该同时触发全局提示，按钮被空格激活不该顺手再亮一次提示。
 *
 * ## 泛光（bloom）开关为什么在这儿（Task 19 裁定 1）
 *
 * spec §6 把 `"bloom": true` 写进存档的 `settings`，但计划的 Task 16 / Task 19 谁都没给过它 UI，
 * 于是 `setBloom` 在 Task 18 之前只有一个调用方 —— FPS 自动降级。也就是说机器卡过一次之后，
 * 玩家在本次会话里**没有任何办法**把画质开回来。这一排补上那个复选框。（Task 19 当时留着的
 * `Effects.tsx`「⚠️ 今天还没有那个开关」那句警告已在 Task 20 随降级判据一起改掉，两边现在说的是同一件事。）
 *
 * **显示 `bloomOn`（生效值），写走 `setBloomPref`（偏好）**：降级把画质关掉之后，勾选框必须跟着
 * 显示「关」，否则玩家看到的是画面没光、控件写着开 —— 那比没有开关更难查。点它就是玩家的决定：
 * 两个字段一起写并当场落盘（`store.ts` 的 `setBloomPref`）。反过来自动降级只写 `bloomOn`，
 * 所以它永远进不了存档（裁定 2 的完整推理写在 `store.ts` 导出的 `flushSettings` 上）。
 */
import { SPREAD_MAX, SPREAD_MIN, useGame } from "../state/store";

/** 滑杆步进（brief Step 3）。 */
const SPREAD_STEP = 0.05;

export function Controls() {
  // 显示 `spread`（渲染真正在逼近的那个值），写只走 `setSpread`：它把 `spread` 与 `targetSpread`
  // 一次一起写、两个字段同一条 `clampSpread`。这里绝不 `setState` 单独写 `targetSpread` ——
  // 那会让滑杆与画面从此对不上（GemField 每帧 lerp 的是 `spread`）。
  const spread = useGame((s) => s.spread);
  const tapMode = useGame((s) => s.tapMode);
  // 订 bloomOn（画面真正在用的那个），不是 bloomPref —— 理由见文件头那段
  const bloomOn = useGame((s) => s.bloomOn);
  const setSpread = useGame((s) => s.setSpread);
  const setTapMode = useGame((s) => s.setTapMode);
  const setBloomPref = useGame((s) => s.setBloomPref);
  const resetView = useGame((s) => s.resetView);
  const hintNow = useGame((s) => s.hintNow);
  const restart = useGame((s) => s.restart);

  return (
    <div className="controls">
      <div className="ctl">
        <label className="ctl-label" htmlFor="ctl-spread">
          层间距
        </label>
        <input
          id="ctl-spread"
          className="ctl-range"
          type="range"
          min={SPREAD_MIN}
          max={SPREAD_MAX}
          step={SPREAD_STEP}
          value={spread}
          aria-label="层间距"
          aria-valuetext={spread.toFixed(2)}
          onChange={(e) => setSpread(parseFloat(e.target.value))}
        />
        <span className="ctl-val">{spread.toFixed(2)}</span>
        <span className="ctl-keys" aria-hidden="true">
          <kbd>[</kbd>
          <kbd>]</kbd>
        </span>
      </div>

      <button type="button" className="btn" onClick={resetView} title="复位视角（V）" aria-keyshortcuts="V" aria-label="复位视角">
        复位视角
      </button>
      <button type="button" className="btn" onClick={hintNow} title="提示一步（空格）" aria-keyshortcuts="Space" aria-label="提示一步">
        提示
      </button>
      <button type="button" className="btn" onClick={restart} title="重开本关（R）" aria-keyshortcuts="R" aria-label="重开本关">
        重开
      </button>

      <label className="ctl ctl-check">
        <input
          type="checkbox"
          checked={tapMode}
          onChange={(e) => setTapMode(e.target.checked)}
          aria-label="点选模式"
        />
        <span className="ctl-label">点选模式</span>
      </label>

      {/* 泛光。`checked` 绑 bloomOn（生效值）：自动降级之后这一格必须显示「关」，玩家才会知道是谁关的、
          也才有一条开回来的路（`Effects` 那条探针触发后彻底停表，不会再抢这个开关 —— 见 fxLogic 的一次性语义）。
          title 里把两件事说清：这一格管的是辉光后处理，以及卡的时候不用手动关（会自动降）。 */}
      <label className="ctl ctl-check" title="高光 bloom 后处理。画面卡时系统会自动关掉它，这里可以随时开回来。">
        <input
          type="checkbox"
          checked={bloomOn}
          onChange={(e) => setBloomPref(e.target.checked)}
          aria-label="泛光特效"
        />
        <span className="ctl-label">泛光</span>
      </label>
    </div>
  );
}
