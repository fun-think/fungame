/** HUD：曲目 / 分数 / 准确率 / 连击 / 能量条与 FEVER / 进度条 / 判定弹字 / 连击里程碑提示。 */
import { FEVER_TIME } from "../game/constants";
import { useT } from "../game/i18n";
import { setMuted, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { PauseIcon, SoundIcon, StarIcon } from "./icons";

const JUDGE_TEXT: Record<string, string> = { perfect: "PERFECT", great: "GREAT", good: "GOOD", miss: "MISS" };

function padScore(n: number): string {
  return String(Math.max(0, Math.round(n))).padStart(7, "0");
}

export function Hud() {
  const { locale, t } = useT();
  const phase = useGameStore((s) => s.phase);
  const songs = useGameStore((s) => s.songs);
  const songId = useGameStore((s) => s.songId);
  const difficulty = useGameStore((s) => s.difficulty);
  const score = useGameStore((s) => s.score);
  const combo = useGameStore((s) => s.combo);
  const mult = useGameStore((s) => s.mult);
  const accuracy = useGameStore((s) => s.accuracy);
  const energy = useGameStore((s) => s.energy);
  const feverActive = useGameStore((s) => s.feverActive);
  const feverRatio = useGameStore((s) => s.feverRatio);
  const progress = useGameStore((s) => s.progress);
  const songTime = useGameStore((s) => s.songTime);
  const duration = useGameStore((s) => s.duration);
  const popup = useGameStore((s) => s.popup);
  const toast = useGameStore((s) => s.toast);
  const muted = useGameStore((s) => s.muted);
  const burst = useGameStore((s) => s.flash);

  if (phase === "menu") return null;
  const song = songs.find((x) => x.id === songId);
  const songTitle = song ? (locale === "zh" ? song.title : song.titleEn || song.title) : t("brand.title");
  const difficultyLabel = t(`difficulty.${difficulty}`);
  const low = !feverActive && energy < 25;
  const remaining = Math.max(0, duration - songTime);

  return (
    <div className={`hud phase-${phase}`} data-locale={locale}>
      <div className="hud-top">
        <div className="hud-left">
          <button
            className="icon-btn"
            onClick={() => togglePause()}
            aria-label={t("hud.pauseAria")}
            disabled={phase === "over" || phase === "countdown"}
          >
            <PauseIcon />
          </button>
          <div className="hud-song">
            <b>{songTitle}</b>
            <span>
              {difficultyLabel}
              {locale === "zh" && song?.titleEn ? ` · ${song.titleEn}` : ""}
            </span>
          </div>
        </div>

        <div className="hud-center">
          <div className="hud-score">
            <span>SCORE</span>
            <b>{padScore(score)}</b>
          </div>
          <div className="hud-acc">
            {t("hud.accuracy", { acc: Number.isFinite(accuracy) ? accuracy.toFixed(1) : "100.0" })}
          </div>
        </div>

        <div className="hud-right">
          <div className={`hud-energy ${feverActive ? "fever" : ""} ${low ? "low" : ""}`}>
            <div className="energy-head">
              <span>{t("hud.energy")}</span>
              <b>{Math.round(energy)}</b>
            </div>
            <div className="energy-bar">
              <i style={{ width: `${Math.max(0, Math.min(100, feverActive ? feverRatio * 100 : energy))}%` }} />
            </div>
          </div>
          {feverActive ? (
            <div className="fever-badge" key={burst?.id ?? 0}>
              <StarIcon />
              <span>FEVER ×{mult}</span>
              <em>{(feverRatio * FEVER_TIME).toFixed(1)}s</em>
            </div>
          ) : (
            <div className="hud-time">
              <span>{t("hud.left")}</span>
              <b>
                {Math.floor(remaining / 60)}:{String(Math.floor(remaining % 60)).padStart(2, "0")}
              </b>
            </div>
          )}
          <button
            className="icon-btn"
            onClick={() => setMuted(!muted)}
            aria-label={t(muted ? "hud.soundUnmuteAria" : "hud.soundAria")}
          >
            <SoundIcon muted={muted} />
          </button>
        </div>
      </div>

      <div className="hud-progress" aria-hidden="true">
        <i style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
        {feverActive ? <span className="progress-fever" style={{ width: `${feverRatio * 100}%` }} /> : null}
      </div>

      <div className="judge-stage" aria-live="off">
        {popup ? (
          <div key={popup.id} className={`judge judge-${popup.judgment} ${popup.point === "star" ? "star" : ""}`}>
            <b>{popup.point === "star" && popup.judgment !== "miss" ? "STAR!" : JUDGE_TEXT[popup.judgment]}</b>
            <span>{popup.judgment === "miss" ? t("hud.missBreak") : `+${popup.delta}`}</span>
          </div>
        ) : null}
        {combo >= 3 && phase !== "over" ? (
          <div key={`combo-${combo}`} className={`combo-count ${mult > 1 ? "hot" : ""} ${combo >= 50 ? "super" : ""}`}>
            <b>{combo}</b>
            <em>COMBO{mult > 1 ? ` ×${mult}` : ""}</em>
          </div>
        ) : null}
      </div>

      {toast ? (
        <div key={toast.id} className={`hud-toast tone-${toast.tone}`}>
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
