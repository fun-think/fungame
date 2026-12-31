/** 弹层：关卡开场卡、暂停、过关结算、全部通关、游戏结束。 */
import { useT } from "../game/i18n";
import { nextLevel, retryRun, startRun, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Overlays() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const levelId = useGameStore((s) => s.levelId);
  const lives = useGameStore((s) => s.lives);
  const score = useGameStore((s) => s.score);
  const best = useGameStore((s) => s.best);
  const time = useGameStore((s) => s.time);
  const clearInfo = useGameStore((s) => s.clearInfo);

  const levelName = t(`level.${levelId}`);

  if (phase === "intro") {
    return (
      <div className="stage-card" key={levelId}>
        <span className="stage-card-kicker">{t("stage.kicker", { id: levelId })}</span>
        <h2>{levelName}</h2>
        <p>{t(`level.${levelId}.sub`)}</p>
        <span className="stage-card-lives">{t("stage.lives", { lives })}</span>
      </div>
    );
  }

  if (phase === "paused") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">{t("pause.eyebrow")}</p>
          <h2>{t("pause.title")}</h2>
          <p className="lead">{t("pause.lead", { id: levelId, name: levelName, time: formatTime(time) })}</p>
          <div className="button-row">
            <button className="primary" onClick={togglePause}>
              {t("pause.resume")}
            </button>
            <button className="ghost" onClick={() => startRun(useGameStore.getState().levelIndex)}>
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

  if (phase === "clear" && clearInfo) {
    return (
      <div className="overlay soft">
        <div className="panel small-panel win-panel">
          <div className="result-crest" aria-hidden="true">★</div>
          <p className="eyebrow">{t("clear.eyebrow", { id: levelId })}</p>
          <h2 className="win">{t("clear.title")}</h2>
          <div className="stats">
            <div>
              <span className="stat-label">{t("clear.flagBonus")}</span>
              <strong>+{clearInfo.flagBonus}</strong>
            </div>
            <div>
              <span className="stat-label">{t("clear.timeBonus")}</span>
              <strong>+{clearInfo.timeBonus}</strong>
            </div>
            <div>
              <span className="stat-label">{t("clear.total")}</span>
              <strong>{clearInfo.score}</strong>
            </div>
          </div>
          <p className="lead">{t("clear.lead", { coins: clearInfo.coins, lives })}</p>
          <div className="button-row">
            <button className="primary" onClick={nextLevel}>
              {t("clear.next")}
            </button>
            <button className="ghost" onClick={toMenu}>
              {t("action.menu")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "victory" && clearInfo) {
    return (
      <div className="overlay soft">
        <div className="panel small-panel win-panel victory-panel">
          <div className="result-crest big" aria-hidden="true">♛</div>
          <p className="eyebrow">{t("victory.eyebrow")}</p>
          <h2 className="win">{t("victory.title", { title: t("brand.title") })}</h2>
          <div className="stats">
            <div>
              <span className="stat-label">{t("victory.finalScore")}</span>
              <strong>{clearInfo.score}</strong>
            </div>
            <div>
              <span className="stat-label">{t("victory.best")}</span>
              <strong>{Math.max(best, clearInfo.score)}</strong>
            </div>
            <div>
              <span className="stat-label">{t("victory.coins")}</span>
              <strong>{clearInfo.coins}</strong>
            </div>
          </div>
          <p className="lead">{t("victory.lead")}</p>
          <div className="button-row">
            <button className="primary" onClick={() => startRun(0)}>
              {t("victory.again")}
            </button>
            <button className="ghost" onClick={toMenu}>
              {t("action.menu")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "gameover") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel lose-panel">
          <div className="result-crest" aria-hidden="true">♠</div>
          <p className="eyebrow">{t("gameover.eyebrow")}</p>
          <h2 className="lose">{t("gameover.title")}</h2>
          <div className="stats">
            <div>
              <span className="stat-label">{t("gameover.score")}</span>
              <strong>{score}</strong>
            </div>
            <div>
              <span className="stat-label">{t("gameover.best")}</span>
              <strong>{best}</strong>
            </div>
            <div>
              <span className="stat-label">{t("gameover.stage")}</span>
              <strong>{levelId}</strong>
            </div>
          </div>
          <div className="button-row">
            <button className="primary" onClick={retryRun}>
              {t("gameover.again")}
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
