import { useGame } from "../game/store";
import { useT } from "../game/i18n";
import type { Medal } from "../game/logic";

const MEDAL_ICON: Record<Medal, string> = {
  none: "?",
  bronze: "★",
  silver: "★",
  gold: "★",
  platinum: "★",
};

interface HudProps {
  onPrimary(): void;
  onRestart(): void;
  onToggleMute(): void;
  onTogglePause(): void;
}

export function Hud({ onPrimary, onRestart, onToggleMute, onTogglePause }: HudProps) {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const score = useGame((s) => s.score);
  const best = useGame((s) => s.best);
  const medal = useGame((s) => s.medal);
  const newBest = useGame((s) => s.newBest);
  const settled = useGame((s) => s.settled);
  const muted = useGame((s) => s.muted);
  const paused = useGame((s) => s.paused);
  const flash = useGame((s) => s.flash);

  const playing = phase !== "ready";
  const showOver = phase === "dead" && settled && !paused;

  return (
    <div className="hud">
      {flash > 0 ? <div key={flash} className="flash" /> : null}
      <div className="vignette" />

      {playing ? (
        <div className="score pop" key={`s${score}`}>
          {score}
        </div>
      ) : null}

      {phase === "ready" && !paused ? (
        <div className="center fade">
          <h1 className="title">{t("brand.title")}</h1>
          <p className="subtitle">{t("brand.subtitle")}</p>
          <p className="subtitle lead">{t("ready.lead")}</p>
          <div className="hint" onClick={onPrimary}>
            {t("ready.hintBefore")} <kbd>{t("key.space")}</kbd> {t("ready.hintAfter")}
          </div>
          {best > 0 ? <p className="best-badge">{t("hud.best", { best })}</p> : null}
          <p className="subtitle" style={{ opacity: 0.75, fontSize: 14 }}>
            <kbd>R</kbd> {t("ready.restart")} · <kbd>P</kbd> {t("ready.pause")} · <kbd>M</kbd>{" "}
            {t("ready.mute")}
          </p>
        </div>
      ) : null}

      {paused ? (
        <div className="center fade">
          <h1 className="title" style={{ fontSize: "clamp(32px,6vw,64px)" }}>
            {t("paused.title")}
          </h1>
          <div className="hint" onClick={onPrimary}>
            {t("paused.hintBefore")} <kbd>{t("key.space")}</kbd> {t("paused.hintAfter")}
          </div>
        </div>
      ) : null}

      {showOver ? (
        <div className="center">
          <div className="panel fade" onPointerDown={(e) => e.stopPropagation()}>
            <h2>{t("over.title")}</h2>
            <div className="rows">
              <div className="medal">
                <div className={`disc ${medal}`}>{MEDAL_ICON[medal]}</div>
                {t(`medal.${medal}`)}
              </div>
              <div className="stats">
                {newBest ? <span className="newbest">{t("over.newBest")}</span> : null}
                <div className="stat">
                  <span>{t("over.score")}</span>
                  <b>{score}</b>
                </div>
                <div className="stat">
                  <span>{t("over.best")}</span>
                  <b>{best}</b>
                </div>
              </div>
            </div>
            <div className="actions">
              <button className="btn" onClick={onRestart}>
                {t("over.retry")} <kbd>{t("key.space")}</kbd>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="topright">
        <button
          className="icon"
          title={paused ? t("controls.resume") : t("controls.pause")}
          onClick={onTogglePause}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {paused ? "▶" : "⏸"}
        </button>
        <button
          className="icon"
          title={muted ? t("controls.unmute") : t("controls.mute")}
          onClick={onToggleMute}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>

      {playing && !showOver ? (
        <div className="corner-note">{t("hud.best", { best })}</div>
      ) : null}
    </div>
  );
}
