import { useGame } from "../game/store";
import { PawnGlyph, SoundOffIcon, SoundOnIcon } from "./icons";

function PowerMeter() {
  const power = useGame((state) => state.power);
  const charging = useGame((state) => state.phase === "charging");
  const percent = Math.round(power * 100);

  return (
    <div className={`power-meter ${charging ? "is-charging" : ""}`}>
      <div className="power-head">
        <span className="power-instruction">
          {charging ? "松手起跳" : "按住蓄力"}
        </span>
        <span className="power-percent">
          {percent}
          <i>%</i>
        </span>
      </div>
      <div
        className="power-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="蓄力强度"
      >
        <span className="power-fill" style={{ width: `${power * 100}%` }} />
        <span
          className="power-knob"
          style={{ left: `${Math.min(100, power * 100)}%` }}
        />
      </div>
      <div className="power-foot">
        <span>轻点 · 短跳</span>
        <kbd>SPACE</kbd>
        <span>长按 · 远跳</span>
      </div>
    </div>
  );
}

export function Hud() {
  const phase = useGame((state) => state.phase);
  const score = useGame((state) => state.score);
  const best = useGame((state) => state.best);
  const combo = useGame((state) => state.combo);
  const muted = useGame((state) => state.muted);
  const toggleMute = useGame((state) => state.toggleMute);
  const showScore = phase !== "ready" && phase !== "gameover";

  return (
    <>
      <header className="topbar" data-ui>
        <div className="brand">
          <span className="brand-mark">
            <PawnGlyph />
          </span>
          <span className="brand-name">
            跳一跳<em>3D</em>
          </span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={toggleMute}
          aria-label={muted ? "打开声音" : "关闭声音"}
          aria-pressed={muted}
          title={muted ? "打开声音" : "关闭声音"}
        >
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
        </button>
      </header>

      {showScore && (
        <div className="score-hud">
          <span className="score-caption">本局得分</span>
          <span className="score-number" key={score} aria-live="polite">
            {score}
          </span>
          <span className="score-best">最高 {best}</span>
          {combo > 1 && (
            <span className="combo-pill" key={`combo-${combo}`}>
              完美 ×{combo}
            </span>
          )}
        </div>
      )}

      {(phase === "playing" || phase === "charging") && <PowerMeter />}
    </>
  );
}
