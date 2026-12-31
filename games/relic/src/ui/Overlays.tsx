import { INTERMISSION_TIME, STAGES } from "../game/constants";
import { useT } from "../game/i18n";
import { retryRun, toMenu, togglePause } from "../game/session";
import { useGameStore, type ResultInfo } from "../game/store";
import { IconHome, IconPlay, IconRetry, IconSpark } from "./icons";

function fmtElapsed(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function PauseOverlay() {
  const { locale, t } = useT();
  const stageIndex = useGameStore((s) => s.stageIndex);
  const score = useGameStore((s) => s.score);
  const time = useGameStore((s) => s.time);
  const remainingPairs = useGameStore((s) => s.remainingPairs);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t("pause.aria")} data-locale={locale}>
      <div className="panel pause-panel">
        <small className="panel-eyebrow">{t("pause.eyebrow")}</small>
        <h2>{t("pause.title")}</h2>
        <p className="panel-sub">{t("pause.sub")}</p>
        <div className="pause-stats">
          <div>
            <small>{t("pause.stage")}</small>
            <b>
              {t("hud.stageTitle", {
                no: t(`stage.no.${stageIndex}`),
                name: t(`stage.name.${stageIndex}`),
              })}
            </b>
          </div>
          <div>
            <small>{t("pause.score")}</small>
            <b>{score.toLocaleString("en-US")}</b>
          </div>
          <div>
            <small>{t("pause.time")}</small>
            <b>{t("pause.seconds", { n: Math.ceil(time) })}</b>
          </div>
          <div>
            <small>{t("pause.pairs")}</small>
            <b>{t("pause.pairsValue", { n: remainingPairs })}</b>
          </div>
        </div>
        <div className="panel-actions">
          <button type="button" className="btn primary" onClick={() => togglePause()}>
            <IconPlay width={18} height={18} />
            {t("pause.resume")}
            <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn" onClick={() => retryRun()}>
            <IconRetry width={18} height={18} />
            {t("pause.restart")}
          </button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}>
            <IconHome width={18} height={18} />
            {t("pause.menu")}
          </button>
        </div>
        <p className="panel-foot">
          {t("pause.footHint")} <kbd>H</kbd> · {t("pause.footShuffle")} <kbd>S</kbd> · {t("pause.footMute")} <kbd>M</kbd> ·{" "}
          {t("pause.footNav")}
        </p>
      </div>
    </div>
  );
}

function ResultOverlay({ result }: { result: ResultInfo }) {
  const { locale, t } = useT();
  const reachedIndex = Math.min(STAGES.length - 1, result.stageReached - 1);
  const reachedNo = t(`stage.no.${reachedIndex}`);
  const reachedName = t(`stage.name.${reachedIndex}`);
  const rankTitle = t(`rank.${result.rank}`);
  const cells: { label: string; value: string; accent?: boolean }[] = [
    { label: t("result.cellMatches"), value: t("result.pairsValue", { n: result.matches }) },
    {
      label: t("result.cellCombo"),
      value: t("result.comboValue", { n: result.maxCombo }),
      accent: result.maxCombo >= 10,
    },
    { label: t("result.cellStageBonus"), value: `+${result.clearBonus.toLocaleString("en-US")}`, accent: true },
  ];
  if (result.won) {
    cells.push({ label: t("result.cellVictoryBonus"), value: `+${result.victoryBonus.toLocaleString("en-US")}`, accent: true });
  } else {
    cells.push({ label: t("result.cellReached"), value: t("hud.stageTitle", { no: reachedNo, name: reachedName }) });
  }
  cells.push({ label: t("result.cellElapsed"), value: fmtElapsed(result.elapsed) });
  cells.push({ label: t("result.cellTimeLeft"), value: t("result.seconds", { n: result.timeLeft }) });

  return (
    <div
      className={`overlay result-overlay ${result.won ? "win" : "lose"}`}
      role="dialog"
      aria-modal="true"
      aria-label={t("result.aria")}
      data-locale={locale}
    >
      <div className="panel result-panel">
        <div className={`rank-seal rank-${result.rank}`} aria-label={t("result.rankAria", { rank: result.rank, title: rankTitle })}>
          <span className="rank-letter">{result.rank}</span>
          <span className="rank-title">{rankTitle}</span>
        </div>

        <div className="result-head">
          <small className="panel-eyebrow">
            {result.won ? t("result.eyebrowWin") : t("result.eyebrowLose")} · {result.rankTitleEn.toUpperCase()}
          </small>
          <h2>
            {result.won
              ? t("result.titleWin")
              : t("result.titleLose", { no: reachedNo, name: reachedName })}
          </h2>
          <p className="panel-sub">
            {result.won
              ? t("result.subWin")
              : t("result.subLose", { name: reachedName })}
          </p>
        </div>

        <div className="result-score">
          <div>
            <small>{t("result.score")}</small>
            <b>{result.score.toLocaleString("en-US")}</b>
          </div>
          <div className="result-best">
            {result.newBest ? <span className="new-record">{t("result.newRecord")}</span> : null}
            <small>{t("result.best")}</small>
            <strong>{result.best.toLocaleString("en-US")}</strong>
          </div>
        </div>

        <div className="result-grid">
          {cells.map((c) => (
            <div key={c.label} className={`result-cell ${c.accent ? "accent" : ""}`}>
              <small>{c.label}</small>
              <b>{c.value}</b>
            </div>
          ))}
        </div>

        <p className="result-extra">
          {t("result.extraBase", {
            stages: result.stagesCleared,
            hints: result.hintsUsed,
            shuffles: result.shufflesUsed,
          })}
          {result.autoShuffles > 0 ? t("result.extraAuto", { n: result.autoShuffles }) : ""}
          {result.invalidTries > 0 ? t("result.extraInvalid", { n: result.invalidTries }) : ""}
        </p>

        <div className="panel-actions">
          <button type="button" className="btn primary" onClick={() => retryRun()}>
            <IconSpark width={18} height={18} />
            {result.won ? t("result.againWin") : t("result.againLose")}
            <kbd>Enter</kbd>
          </button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}>
            <IconHome width={18} height={18} />
            {t("result.menu")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const result = useGameStore((s) => s.result);
  const flash = useGameStore((s) => s.flash);
  return (
    <>
      {flash ? <div key={flash.id} className={`screen-flash ${flash.kind}`} aria-hidden="true" /> : null}
      {phase === "paused" ? <PauseOverlay /> : null}
      {phase === "over" && result ? <ResultOverlay result={result} /> : null}
    </>
  );
}

export { INTERMISSION_TIME };
