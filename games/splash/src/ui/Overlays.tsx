/** 暂停与结算面板（结算在撞击慢动作播完后才出现）。 */
import { useT } from "../game/i18n";
import { retryRun, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { DuckIcon, HomeIcon, PlayIcon, RetryIcon, StarfishIcon, TrophyIcon } from "./icons";

/** 0 浪花见习生 → 4 传奇浪尖（文案见 i18n.ts 的 rank.N） */
function rankFor(distance: number): number {
  if (distance >= 3000) return 4;
  if (distance >= 1800) return 3;
  if (distance >= 900) return 2;
  if (distance >= 400) return 1;
  return 0;
}

export function Overlays() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const overReady = useGameStore((s) => s.overReady);
  const result = useGameStore((s) => s.result);
  const score = useGameStore((s) => s.score);
  const distance = useGameStore((s) => s.distance);

  if (phase === "paused") {
    return (
      <div className="overlay">
        <div className="panel panel--pause">
          <p className="panel__kicker">{t("pause.kicker")}</p>
          <h2 className="panel__title">{t("pause.title")}</h2>
          <p className="panel__desc">{t("pause.desc", { score: score.toLocaleString(), distance })}</p>
          <div className="panel__actions">
            <button type="button" className="cta cta--sm" onClick={() => togglePause()}>
              <span className="cta__main">
                <PlayIcon /> {t("pause.resume")}
              </span>
              <span className="cta__sub">{t("pause.resumeSub")}</span>
            </button>
            <button type="button" className="ghost" onClick={() => retryRun()}>
              <RetryIcon /> {t("action.restart")}
            </button>
            <button type="button" className="ghost" onClick={() => toMenu()}>
              <HomeIcon /> {t("action.menu")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase !== "over" || !overReady || !result) return null;

  const rank = rankFor(result.distance);
  const tierName = t(`tier.${result.tier}`);

  return (
    <div className="overlay overlay--result">
      <div className={`panel panel--result${result.isRecord ? " is-record" : ""}`}>
        <p className="panel__kicker">{result.isRecord ? t("result.kickerRecord") : t("result.kicker")}</p>
        <div className="panel__score">{result.score.toLocaleString()}</div>
        <p className="panel__rank">
          {t(`rank.${rank}.title`)} <span>· {t(`rank.${rank}.tag`)}</span>
        </p>

        <div className="result-stats">
          <div className="result-stat">
            <span>{t("result.distance")}</span>
            <b>{result.distance}<small> m</small></b>
          </div>
          <div className="result-stat">
            <span>
              <StarfishIcon /> {t("result.starfish")}
            </span>
            <b>{result.starfish}</b>
          </div>
          <div className="result-stat">
            <span>{t("result.maxCombo")}</span>
            <b>{result.maxCombo}</b>
          </div>
          <div className="result-stat">
            <span>
              <DuckIcon /> {t("result.ducks")}
            </span>
            <b>{result.ducks}</b>
          </div>
        </div>

        <p className="panel__best">
          {result.isRecord ? (
            <>
              <TrophyIcon /> {t("result.bestRecord", { prev: result.prevBest.toLocaleString() })}
            </>
          ) : (
            <>
              <TrophyIcon /> {t("result.bestLine", { best: result.best.toLocaleString(), tier: tierName })}
            </>
          )}
        </p>

        <div className="panel__actions">
          <button type="button" className="cta cta--sm" onClick={() => retryRun()}>
            <span className="cta__main">{t("result.retry")}</span>
            <span className="cta__sub">{t("result.retrySub")}</span>
          </button>
          <button type="button" className="ghost" onClick={() => toMenu()}>
            <HomeIcon /> {t("action.menu")}
          </button>
        </div>
        <p className="panel__tip">{t("result.tip")}</p>
      </div>
    </div>
  );
}
