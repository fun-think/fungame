/** 弹层：暂停、回合结束（时间到 / 被炸飞）结算面板。 */
import { useT } from "../game/i18n";
import { retryRun, startRun, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Overlays() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const time = useGameStore((s) => s.time);
  const result = useGameStore((s) => s.result);

  if (phase === "paused") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">{t("pause.eyebrow")}</p>
          <h2>{t("pause.title")}</h2>
          <p className="lead">{t("pause.lead", { score, time: formatTime(time) })}</p>
          <div className="button-row">
            <button className="primary" onClick={togglePause}>
              {t("pause.resume")}
            </button>
            <button className="ghost" onClick={() => startRun()}>
              {t("pause.restart")}
            </button>
            <button className="ghost" onClick={toMenu}>
              {t("action.menu")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "over" && result) {
    const byHearts = result.reason === "hearts";
    return (
      <div className="overlay soft">
        <div className={`panel small-panel ${byHearts ? "lose-panel" : "win-panel"} result-panel`}>
          <div className="result-crest" aria-hidden="true">
            {byHearts ? "✸" : "★"}
          </div>
          <p className="eyebrow">{byHearts ? t("over.eyebrowHearts") : t("over.eyebrowTime")}</p>
          <h2 className={byHearts ? "lose" : "win"}>{byHearts ? t("over.titleHearts") : t("over.titleTime")}</h2>
          <div className="result-score">
            <span>{t("over.scoreLabel")}</span>
            <strong>{result.score}</strong>
            {result.newBest ? <em className="new-best">{t("over.newBest")}</em> : null}
          </div>
          <div className="stats">
            <div>
              <span className="stat-label">{t("over.maxCombo")}</span>
              <strong>{result.maxCombo}</strong>
            </div>
            <div>
              <span className="stat-label">{t("over.bonks")}</span>
              <strong>{result.bonks}</strong>
            </div>
            <div>
              <span className="stat-label">{t("over.goldens")}</span>
              <strong>{result.goldens}</strong>
            </div>
            <div>
              <span className="stat-label">{t("over.accuracy")}</span>
              <strong>{Math.round(result.accuracy * 100)}%</strong>
            </div>
            <div>
              <span className="stat-label">{t("over.frenzyUses")}</span>
              <strong>×{result.frenzyUses}</strong>
            </div>
            <div>
              <span className="stat-label">{t("over.best")}</span>
              <strong>{result.best}</strong>
            </div>
          </div>
          <p className="lead">
            {byHearts
              ? t("over.leadHearts", { phase: result.phaseReached, time: result.timeLeft })
              : t("over.leadTime", { escaped: result.escaped, uses: result.frenzyUses })}
          </p>
          <div className="button-row">
            <button className="primary" onClick={retryRun}>
              {t("over.retry")}
            </button>
            <button className="ghost" onClick={toMenu}>
              {t("action.menu")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
