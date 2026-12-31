import { useGame } from "../game/store";
import { useT } from "../game/i18n";
import { ArrowIcon } from "./icons";

export function StartScreen() {
  const { locale, t } = useT();
  const phase = useGame((state) => state.phase);
  const best = useGame((state) => state.best);
  const bestCombo = useGame((state) => state.bestCombo);
  const startGame = useGame((state) => state.startGame);

  if (phase !== "ready") return null;

  const title = t("brand.title");
  const titleParts = locale === "en" ? title.split(" ") : Array.from(title);

  return (
    <section className="overlay start-screen" data-ui>
      <div className="start-card">
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          {t("brand.subtitle")}
        </div>
        <h1
          className={`game-title${locale === "en" ? " is-en" : ""}`}
          aria-label={title}
        >
          {titleParts.map((part, index) => (
            <span key={index}>{part}</span>
          ))}
        </h1>
        <p className="game-subtitle">
          {t("start.subtitleLine1")}
          <br />
          {t("start.subtitleLine2")}
        </p>

        <button
          type="button"
          className="primary-button"
          onClick={startGame}
        >
          <span>{t("start.button")}</span>
          <ArrowIcon className="button-arrow" />
        </button>

        <div className="start-meta">
          <div>
            <span>{t("start.best")}</span>
            <b>{best > 0 ? best : "—"}</b>
          </div>
          <i className="meta-separator" />
          <div>
            <span>{t("start.bestCombo")}</span>
            <b>{bestCombo > 0 ? bestCombo : "—"}</b>
          </div>
        </div>

        <div className="how-to" aria-label={t("start.howToLabel")}>
          <span>
            <i>1</i>
            {t("start.stepHold")}
          </span>
          <span>
            <i>2</i>
            {t("start.stepRelease")}
          </span>
          <span>
            <i>3</i>
            {t("start.stepAim")}
          </span>
        </div>
      </div>
      <p className="start-footnote">{t("start.footnote")}</p>
    </section>
  );
}

export function GameOverScreen() {
  const { t } = useT();
  const phase = useGame((state) => state.phase);
  const score = useGame((state) => state.score);
  const best = useGame((state) => state.best);
  const bestCombo = useGame((state) => state.bestCombo);
  const perfects = useGame((state) => state.perfects);
  const startBest = useGame((state) => state.startBest);
  const startGame = useGame((state) => state.startGame);
  const goHome = useGame((state) => state.goHome);

  if (phase !== "gameover") return null;
  const isNewRecord = score > startBest && score > 0;

  return (
    <section className="overlay gameover-screen" data-ui>
      <div className="over-card">
        <div className={`over-topline ${isNewRecord ? "is-record" : ""}`}>
          {isNewRecord ? t("over.toplineRecord") : t("over.topline")}
        </div>
        <h2 className="over-title">
          {isNewRecord ? t("over.titleRecord") : t("over.title")}
        </h2>

        <div className="final-score">
          <span>{score}</span>
          <small>{t("over.points")}</small>
        </div>
        <p className="over-note">
          {isNewRecord ? t("over.noteRecord") : t("over.note", { best })}
        </p>

        <div className="result-grid">
          <div>
            <b>{perfects}</b>
            <span>{t("over.statPerfect")}</span>
          </div>
          <div>
            <b>{bestCombo}</b>
            <span>{t("over.statBestCombo")}</span>
          </div>
          <div>
            <b>{best}</b>
            <span>{t("over.statBest")}</span>
          </div>
        </div>

        <button type="button" className="primary-button" onClick={startGame}>
          <span>{t("over.retry")}</span>
          <ArrowIcon className="button-arrow" />
        </button>
        <button type="button" className="ghost-button" onClick={goHome}>
          {t("over.home")}
        </button>
      </div>
    </section>
  );
}

export function PerfectToast() {
  const { t } = useT();
  const event = useGame((state) => state.lastEvent);
  const combo = useGame((state) => state.combo);

  if (!event || event.type !== "perfect") return null;

  return (
    <div className="perfect-toast" key={event.id} aria-live="polite">
      <span className="toast-kicker">{t("toast.kicker")}</span>
      <span className="toast-main">{t("toast.main", { points: event.points })}</span>
      {combo > 1 && <span className="toast-combo">{t("toast.combo", { combo })}</span>}
    </div>
  );
}
