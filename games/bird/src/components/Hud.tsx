import { useState } from "react";
import { useT } from "../game/i18n";
import { LEVELS } from "../game/levels";
import { useGame } from "../game/store";
import { sfx } from "../game/sfx";

export function Hud() {
  const { locale, t } = useT();
  const levelIndex = useGame((state) => state.levelIndex);
  const phase = useGame((state) => state.phase);
  const score = useGame((state) => state.score);
  const birdsLeft = useGame((state) => state.birdsLeft);
  const pigsLeft = useGame((state) => state.pigsLeft);
  const nextLevel = useGame((state) => state.nextLevel);
  const retryLevel = useGame((state) => state.retryLevel);
  const restartGame = useGame((state) => state.restartGame);
  const [muted, setMuted] = useState(false);
  const level = LEVELS[levelIndex];
  const levelName = t(level.nameKey);
  const isLastLevel = levelIndex + 1 >= LEVELS.length;
  const formatScore = (value: number) => value.toLocaleString(locale === "zh" ? "zh-CN" : "en-US");

  return (
    <>
      <div className="hud">
        <div className="hud-group">
          <div className="level-chip">{t("hud.level", { level: levelIndex + 1, name: levelName })}</div>
          <div className="score-chip">
            {t("hud.score")} <b>{formatScore(score)}</b>
          </div>
        </div>

        <div className="hud-group right">
          <div className="stat">
            <span className="stat-label">{t("hud.birds")}</span>
            <span className="bird-dots">
              {birdsLeft > 0 ? (
                Array.from({ length: birdsLeft }).map((_, index) => <i key={index} />)
              ) : (
                <em>{t("hud.birdsOut")}</em>
              )}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">{t("hud.pigs")}</span>
            <span className="pig-count">{pigsLeft}</span>
          </div>
          <button
            className="ghost-btn"
            onClick={() => {
              const value = !muted;
              setMuted(value);
              sfx.setMuted(value);
              sfx.ui();
            }}
          >
            {muted ? t("hud.audioOff") : t("hud.audioOn")}
          </button>
          <button
            className="ghost-btn"
            onClick={() => {
              sfx.ui();
              retryLevel();
            }}
          >
            {t("hud.restart")}
          </button>
        </div>
      </div>

      {phase === "aim" && <div className="hint">{t("hint.aim")}</div>}

      {phase === "cleared" && (
        <div className="overlay">
          <div className="card">
            <span className="badge">{t("cleared.badge")}</span>
            <h2>{levelName}</h2>
            <p className="card-text">
              {t("cleared.text")}
              <b>{formatScore(score)}</b>
            </p>
            <div className="actions">
              <button
                className="primary-btn"
                onClick={() => {
                  sfx.ui();
                  nextLevel();
                }}
              >
                {isLastLevel ? t("cleared.results") : t("cleared.next")}
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "failed" && (
        <div className="overlay">
          <div className="card">
            <span className="badge fail">{t("failed.badge")}</span>
            <h2>{t("failed.title")}</h2>
            <p className="card-text">
              {pigsLeft === 1 ? t("failed.textOne", { count: pigsLeft }) : t("failed.text", { count: pigsLeft })}
            </p>
            <div className="actions">
              <button
                className="primary-btn"
                onClick={() => {
                  sfx.ui();
                  retryLevel();
                }}
              >
                {t("failed.retry")}
              </button>
              <button
                className="ghost-btn wide"
                onClick={() => {
                  sfx.ui();
                  restartGame();
                }}
              >
                {t("failed.restart")}
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "finished" && (
        <div className="overlay">
          <div className="card">
            <span className="badge">{t("finished.badge")}</span>
            <h2>{t("finished.title")}</h2>
            <p className="card-text">
              {t("finished.text")}
              <b>{formatScore(score)}</b>
            </p>
            <div className="actions">
              <button
                className="primary-btn"
                onClick={() => {
                  sfx.ui();
                  restartGame();
                }}
              >
                {t("finished.again")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
