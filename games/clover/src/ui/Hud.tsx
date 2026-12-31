/** HUD：关卡 / 能力状态、分数、金币、生命、倒计时与提示条。 */
import { useT } from "../game/i18n";
import { useGameStore } from "../game/store";

function CloverIcon() {
  return (
    <svg viewBox="0 0 24 24" className="coin-icon" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill="#ffd24a" stroke="#fff3c0" strokeWidth="1.4" />
      <path d="M12 11c-1.6-2.4-4.6-2-4.4.4.2 1.9 2.6 2.2 4.4 1.6-.2 2 1.4 3.4 2.8 2.4 1.2-.9.6-3-1-3.6 1.6-.6 2.6-2.2 1.6-3.3-1.1-1.2-3.2-.2-3.4 2.5z" fill="#2c9c58" />
    </svg>
  );
}

function FruitIcon() {
  return (
    <svg viewBox="0 0 24 24" className="power-icon" aria-hidden="true">
      <path d="M12 7c-3.6-1.6-7 .8-6.6 5 .4 4.3 4 8.2 6.6 8.2s6.2-3.9 6.6-8.2C19 7.8 15.6 5.4 12 7z" fill="#f04a3a" stroke="#ffd9c2" strokeWidth="1.2" />
      <path d="M12 6.6c.2-2.2 1.6-3.4 3.4-3.6-.2 2-1.4 3.4-3.4 3.6z" fill="#3bb35c" />
      <path d="M12 11.2l1 2.1 2.3.2-1.7 1.5.5 2.2-2.1-1.2-2.1 1.2.5-2.2-1.7-1.5 2.3-.2z" fill="#ffe27a" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="power-icon" aria-hidden="true">
      <path d="M12 3.2c3 0 5.2 2.3 5.2 5.6 0 3.6 1.2 5 2 5.8H4.8c.8-.8 2-2.2 2-5.8 0-3.3 2.2-5.6 5.2-5.6z" fill="#ffd24a" stroke="#fff3c0" strokeWidth="1.2" />
      <circle cx="12" cy="17" r="1.9" fill="#f0a820" />
      <path d="M12 7.2l.7 1.5 1.6.2-1.2 1.1.3 1.6-1.4-.8-1.4.8.3-1.6-1.2-1.1 1.6-.2z" fill="#fff7d6" />
    </svg>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`heart ${filled ? "filled" : ""}`} aria-hidden="true">
      <path d="M12 21s-7.2-4.5-9.4-8.4C.4 8.7 2.3 4.9 6.1 4.9c2 0 3.4 1.1 4.4 2.4l1.5 1.9 1.5-1.9c1-1.3 2.4-2.4 4.4-2.4 3.8 0 5.7 3.8 3.5 7.7C19.2 16.5 12 21 12 21z" />
    </svg>
  );
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Hud() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const levelId = useGameStore((s) => s.levelId);
  const score = useGameStore((s) => s.score);
  const best = useGameStore((s) => s.best);
  const coins = useGameStore((s) => s.coins);
  const lives = useGameStore((s) => s.lives);
  const time = useGameStore((s) => s.time);
  const big = useGameStore((s) => s.big);
  const star = useGameStore((s) => s.star);
  const toast = useGameStore((s) => s.toast);

  if (phase === "menu") return null;
  const lowTime = time <= 30;
  const levelName = t(`level.${levelId}`);

  return (
    <div className="hud">
      <div className="hud-row">
        <div className="hud-group">
          <div className="capsule level-chip">
            <span className="level-id-badge">{levelId}</span>
            <span className="level-name-text">{levelName}</span>
          </div>
          <div className="capsule power-chip" title={t("hud.powerTitle")}>
            <FruitIcon />
            <span className={big ? "on" : ""}>{t("hud.big")}</span>
            <span className="sep" />
            <BellIcon />
            <span className={star ? "on gold" : ""}>{t("hud.invincible")}</span>
          </div>
        </div>

        <div className="hud-center">
          <div className="capsule score-chip">
            <span className="label">{t("hud.scoreLabel")}</span>
            <b>{String(score).padStart(6, "0")}</b>
            <small>{t("hud.best", { score: String(Math.max(best, score)).padStart(6, "0") })}</small>
          </div>
          <div className="objective">
            <span className="dot" />
            {time <= 30 ? t("hud.objectiveLow") : t("hud.objective")}
          </div>
        </div>

        <div className="hud-group end">
          <div className="capsule counters">
            <span className="stat coin" title={t("hud.coinTitle")}>
              <CloverIcon />
              <b>×{String(coins % 100).padStart(2, "0")}</b>
            </span>
            <span className="sep" />
            <span className="stat lives" title={t("hud.livesTitle")}>
              {Array.from({ length: Math.min(5, Math.max(0, lives)) }, (_, i) => (
                <HeartIcon key={i} filled />
              ))}
              {lives > 5 ? <em>+{lives - 5}</em> : null}
            </span>
            <span className="sep" />
            <span className={`stat time ${lowTime ? "low" : ""}`}>
              <span className="label">{t("hud.timeLabel")}</span>
              {formatTime(time)}
            </span>
          </div>
        </div>
      </div>

      {toast && (
        <div key={toast.id} className="toast">
          {toast.text}
        </div>
      )}
      <div className="hud-best" aria-hidden="true" />
    </div>
  );
}
