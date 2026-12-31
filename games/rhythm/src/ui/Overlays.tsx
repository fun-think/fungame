/** 弹层：加载中 / 倒计时 / 暂停 / 演出结算（通关或能量耗尽）。 */
import { useT } from "../game/i18n";
import { recordKey } from "../game/records";
import { retry, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";

function fmtScore(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function Overlays() {
  const { locale, t } = useT();
  const phase = useGameStore((s) => s.phase);
  const loading = useGameStore((s) => s.loading);
  const countdown = useGameStore((s) => s.countdown);
  const result = useGameStore((s) => s.result);
  const songs = useGameStore((s) => s.songs);
  const songId = useGameStore((s) => s.songId);
  const difficulty = useGameStore((s) => s.difficulty);
  const score = useGameStore((s) => s.score);
  const progress = useGameStore((s) => s.progress);
  const records = useGameStore((s) => s.records);
  const song = songs.find((x) => x.id === songId);
  const songTitle = song ? (locale === "zh" ? song.title : song.titleEn || song.title) : t("brand.title");
  const difficultyLabel = t(`difficulty.${difficulty}`);

  if (loading) {
    return (
      <div className="overlay loading-overlay" data-locale={locale}>
        <div className="loading-box">
          <span className="spinner" aria-hidden="true" />
          <b>{t("overlay.loading")}</b>
          <em>{t("overlay.loadingSub")}</em>
        </div>
      </div>
    );
  }

  if (phase === "countdown") {
    return (
      <div className="overlay countdown-overlay" aria-live="assertive" data-locale={locale}>
        <div className="countdown-song">
          <span>{songTitle}</span>
          <em>
            {locale === "zh" && song?.titleEn ? `${song.titleEn} · ${difficultyLabel}` : difficultyLabel}
          </em>
        </div>
        <div key={countdown} className={`countdown-num ${countdown === 0 ? "go" : ""}`}>
          {countdown === 0 ? "GO!" : countdown}
        </div>
        <p className="countdown-hint">{t("overlay.countdownHint")}</p>
      </div>
    );
  }

  if (phase === "paused") {
    return (
      <div className="overlay soft" data-locale={locale}>
        <div className="panel small-panel">
          <p className="eyebrow">{t("overlay.pausedEyebrow")}</p>
          <h2>{t("overlay.pausedTitle")}</h2>
          <p className="lead">
            {t("overlay.pausedLead", { score: fmtScore(score), pct: Math.round(progress * 100) })}
          </p>
          <div className="button-row">
            <button className="primary" onClick={togglePause}>
              {t("overlay.resume")}
            </button>
            <button className="ghost" onClick={retry}>
              {t("overlay.restart")}
            </button>
            <button className="ghost" onClick={toMenu}>
              {t("overlay.backToSongs")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "over" && result) {
    const failed = result.status === "failed";
    const best = records[recordKey(result.songId, result.difficulty)]?.score ?? result.score;
    const acc = (result.accuracy * 100).toFixed(1);
    const rankCls = result.rank.replace("+", "p");
    const resultSong = songs.find((x) => x.id === result.songId);
    const zhTitle = resultSong?.title ?? result.songTitle;
    const enTitle = resultSong?.titleEn ?? result.songTitleEn;
    const title = locale === "zh" ? zhTitle : enTitle || zhTitle;
    const diffLabel = t(`difficulty.${result.difficulty}`);
    const metaLine = locale === "zh" && enTitle ? `${title} · ${enTitle} · ${diffLabel}` : `${title} · ${diffLabel}`;
    return (
      <div className="overlay soft result-overlay" data-locale={locale}>
        <div className={`panel result-panel ${failed ? "fail-panel" : "win-panel"}`}>
          <div className="result-top">
            <div className={`rank-crest r-${rankCls}`}>
              <span>{result.rank === "-" ? "×" : result.rank}</span>
            </div>
            <div className="result-title">
              <p className="eyebrow">{failed ? t("overlay.failEyebrow") : t("overlay.clearEyebrow")}</p>
              <h2>{failed ? t("overlay.failTitle") : t("overlay.clearTitle")}</h2>
              <p className="result-meta">{metaLine}</p>
            </div>
            <div className="result-score-box">
              <span>{t("overlay.scoreLabel")}</span>
              <strong>{fmtScore(result.score)}</strong>
              <div className="result-badges">
                {result.newBest ? <em className="badge new">{t("overlay.newRecord")}</em> : null}
                {result.fullCombo ? <em className="badge fc">{t("overlay.fullCombo")}</em> : null}
                {result.allPerfect ? <em className="badge ap">{t("overlay.allPerfect")}</em> : null}
              </div>
            </div>
          </div>

          <div className="stats campaign-stats">
            <div>
              <span>{t("overlay.statAccuracy")}</span>
              <strong>{acc}%</strong>
            </div>
            <div>
              <span>{t("overlay.statMaxCombo")}</span>
              <strong>{result.maxCombo}</strong>
            </div>
            <div className="s-perfect">
              <span>PERFECT</span>
              <strong>{result.perfect}</strong>
            </div>
            <div className="s-great">
              <span>GREAT</span>
              <strong>{result.great}</strong>
            </div>
            <div className="s-good">
              <span>GOOD</span>
              <strong>{result.good}</strong>
            </div>
            <div className="s-miss">
              <span>MISS</span>
              <strong>{result.miss}</strong>
            </div>
            <div>
              <span>{t("overlay.statStarHits")}</span>
              <strong>
                {result.starHits}/{result.starTotal}
              </strong>
            </div>
            <div>
              <span>{t("overlay.statFever")}</span>
              <strong>×{result.feverCount}</strong>
            </div>
            <div>
              <span>{t("overlay.statBest")}</span>
              <strong>{fmtScore(Math.max(best, result.prevBest))}</strong>
            </div>
            <div>
              <span>{t("overlay.statProgress")}</span>
              <strong>{Math.round(result.progress * 100)}%</strong>
            </div>
          </div>

          <p className="result-lead">
            {failed
              ? t("overlay.leadFail", { pct: Math.round(result.progress * 100) })
              : t("overlay.leadClear", {
                  rank: t(`rankText.${result.rank}`),
                  judged: result.judgedPoints,
                  total: result.totalPoints,
                  base: fmtScore(result.baseScore),
                  max: fmtScore(result.maxScore),
                })}
          </p>

          <div className="button-row">
            <button className="primary" onClick={retry}>
              {t("overlay.playAgain")}
            </button>
            <button className="ghost" onClick={toMenu}>
              {t("overlay.backToSongs")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
