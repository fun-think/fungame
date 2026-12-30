/** HUD：阶段 / 生命 / 分数与连击 / 倒计时 / 星锤充能条与狂热按钮 / 提示条。 */
import { FRENZY_TIME, STAR_MAX } from "../game/constants";
import { input } from "../game/session";
import { useGameStore } from "../game/store";
import { HeartIcon, StarIcon } from "./icons";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Hud() {
  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const best = useGameStore((s) => s.best);
  const combo = useGameStore((s) => s.combo);
  const mult = useGameStore((s) => s.mult);
  const hearts = useGameStore((s) => s.hearts);
  const time = useGameStore((s) => s.time);
  const star = useGameStore((s) => s.star);
  const starReady = useGameStore((s) => s.starReady);
  const frenzy = useGameStore((s) => s.frenzy);
  const phaseIndex = useGameStore((s) => s.phaseIndex);
  const phaseName = useGameStore((s) => s.phaseName);
  const phaseNameEn = useGameStore((s) => s.phaseNameEn);
  const toast = useGameStore((s) => s.toast);

  if (phase === "menu") return null;
  const lowTime = time <= 10;
  const frenzyPct = Math.max(0, Math.min(1, frenzy / FRENZY_TIME));
  const starPct = Math.max(0, Math.min(1, star / STAR_MAX));

  return (
    <div className="hud">
      <div className="hud-row">
        <div className="hud-group">
          <div className="capsule phase-chip">
            <span className="phase-badge">{phaseIndex + 1}</span>
            <span className="phase-text">
              <b>{phaseName}</b>
              <small>{phaseNameEn}</small>
            </span>
          </div>
          <div className="capsule hearts-chip" title="生命：敲到炸弹会掉一颗心">
            {Array.from({ length: 3 }, (_, i) => (
              <HeartIcon key={i} filled={i < hearts} />
            ))}
          </div>
        </div>

        <div className="hud-center">
          <div className="capsule score-chip">
            <span className="label">SCORE</span>
            <b>{String(score).padStart(6, "0")}</b>
            <small>BEST {String(Math.max(best, score)).padStart(6, "0")}</small>
          </div>
          {frenzy > 0 ? (
            <div className="combo-pill frenzy">
              <StarIcon />
              星锤狂热 {frenzy.toFixed(1)}s
            </div>
          ) : combo >= 2 ? (
            <div className={`combo-pill tier-${mult}`}>
              连击 <b>{combo}</b> <span>×{mult}</span>
            </div>
          ) : (
            <div className="objective">
              <span className="dot" />
              瞄准地洞 · 敲下去！
            </div>
          )}
        </div>

        <div className="hud-group end">
          <div className="capsule counters">
            <span className={`stat time ${lowTime ? "low" : ""}`}>
              <span className="label">TIME</span>
              {formatTime(time)}
            </span>
            <span className="sep" />
            <button
              type="button"
              className={`star-meter ${starReady ? "ready" : ""} ${frenzy > 0 ? "active" : ""}`}
              onClick={() => {
                if (useGameStore.getState().phase === "playing") input.frenzy = true;
              }}
              aria-label="星锤狂热"
              title={starReady ? "发动星锤狂热（F / 右键 / 手柄 X）" : "敲中地鼠为星锤充能"}
            >
              <StarIcon className="star-ico" />
              {frenzy > 0 ? (
                <>
                  <span className="star-fill frenzy" style={{ width: `${frenzyPct * 100}%` }} />
                  <span className="star-label">狂热 {frenzy.toFixed(1)}s</span>
                </>
              ) : (
                <>
                  <span className="star-fill" style={{ width: `${starPct * 100}%` }} />
                  <span className="star-label">{starReady ? "星锤狂热 [F]" : `星锤 ${star}/${STAR_MAX}`}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div key={toast.id} className={`toast ${toast.tone}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
