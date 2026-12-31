import { useGame } from "../game/store";
import { useT } from "../game/i18n";
import { PawnGlyph, SoundOffIcon, SoundOnIcon } from "./icons";

function PowerMeter() {
  const { t } = useT();
  const power = useGame((state) => state.power);
  const charging = useGame((state) => state.phase === "charging");
  const percent = Math.round(power * 100);

  return (
    <div className={`power-meter ${charging ? "is-charging" : ""}`}>
      <div className="power-head">
        <span className="power-instruction">
          {charging ? t("hud.powerRelease") : t("hud.powerHold")}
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
        aria-label={t("hud.powerAria")}
      >
        <span className="power-fill" style={{ width: `${power * 100}%` }} />
        <span
          className="power-knob"
          style={{ left: `${Math.min(100, power * 100)}%` }}
        />
      </div>
      <div className="power-foot">
        <span>{t("hud.powerShort")}</span>
        <kbd>SPACE</kbd>
        <span>{t("hud.powerLong")}</span>
      </div>
    </div>
  );
}

export function Hud() {
  const { t } = useT();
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
            {t("brand.title")}
            <em>3D</em>
          </span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={toggleMute}
          aria-label={muted ? t("hud.soundOn") : t("hud.soundOff")}
          aria-pressed={muted}
          title={muted ? t("hud.soundOn") : t("hud.soundOff")}
        >
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
        </button>
      </header>

      {showScore && (
        <div className="score-hud">
          <span className="score-caption">{t("hud.score")}</span>
          <span className="score-number" key={score} aria-live="polite">
            {score}
          </span>
          <span className="score-best">{t("hud.best", { best })}</span>
          {combo > 1 && (
            <span className="combo-pill" key={`combo-${combo}`}>
              {t("hud.perfectCombo", { combo })}
            </span>
          )}
        </div>
      )}

      {(phase === "playing" || phase === "charging") && <PowerMeter />}
    </>
  );
}
