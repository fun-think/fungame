/** 暂停与结算面板（结算在撞击慢动作播完后才出现）。 */
import { retryRun, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { DuckIcon, HomeIcon, PlayIcon, RetryIcon, StarfishIcon, TrophyIcon } from "./icons";

function rankFor(distance: number): { title: string; en: string } {
  if (distance >= 3000) return { title: "传奇浪尖", en: "LEGEND OF THE CREST" };
  if (distance >= 1800) return { title: "狂涛王者", en: "WAVE MASTER" };
  if (distance >= 900) return { title: "滑道达人", en: "SLIDE ACE" };
  if (distance >= 400) return { title: "激流冲浪手", en: "RAPIDS RIDER" };
  return { title: "浪花见习生", en: "SPLASH ROOKIE" };
}

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const overReady = useGameStore((s) => s.overReady);
  const result = useGameStore((s) => s.result);
  const score = useGameStore((s) => s.score);
  const distance = useGameStore((s) => s.distance);

  if (phase === "paused") {
    return (
      <div className="overlay">
        <div className="panel panel--pause">
          <p className="panel__kicker">PAUSED · 稍作喘息</p>
          <h2 className="panel__title">暂停中</h2>
          <p className="panel__desc">企鹅在滑道上等你回来。当前 {score.toLocaleString()} 分 · 已滑行 {distance} m。</p>
          <div className="panel__actions">
            <button type="button" className="cta cta--sm" onClick={() => togglePause()}>
              <span className="cta__main">
                <PlayIcon /> 继续滑行
              </span>
              <span className="cta__sub">ESC / 空格</span>
            </button>
            <button type="button" className="ghost" onClick={() => retryRun()}>
              <RetryIcon /> 重新开始
            </button>
            <button type="button" className="ghost" onClick={() => toMenu()}>
              <HomeIcon /> 返回大厅
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase !== "over" || !overReady || !result) return null;

  const rank = rankFor(result.distance);

  return (
    <div className="overlay overlay--result">
      <div className={`panel panel--result${result.isRecord ? " is-record" : ""}`}>
        <p className="panel__kicker">{result.isRecord ? "NEW RECORD · 新纪录！" : "RUN COMPLETE · 本次滑行"}</p>
        <div className="panel__score">{result.score.toLocaleString()}</div>
        <p className="panel__rank">
          {rank.title} <span>· {rank.en}</span>
        </p>

        <div className="result-stats">
          <div className="result-stat">
            <span>滑行距离</span>
            <b>{result.distance}<small> m</small></b>
          </div>
          <div className="result-stat">
            <span>
              <StarfishIcon /> 金色海星
            </span>
            <b>{result.starfish}</b>
          </div>
          <div className="result-stat">
            <span>最高连击</span>
            <b>{result.maxCombo}</b>
          </div>
          <div className="result-stat">
            <span>
              <DuckIcon /> 幸运金鸭
            </span>
            <b>{result.ducks}</b>
          </div>
        </div>

        <p className="panel__best">
          {result.isRecord ? (
            <>
              <TrophyIcon /> 刷新最高纪录！此前最佳 {result.prevBest.toLocaleString()} 分
            </>
          ) : (
            <>
              <TrophyIcon /> 最高纪录 {result.best.toLocaleString()} 分 · 本局冲进「{result.tierName}」
            </>
          )}
        </p>

        <div className="panel__actions">
          <button type="button" className="cta cta--sm" onClick={() => retryRun()}>
            <span className="cta__main">再冲一次</span>
            <span className="cta__sub">空格 / 回车</span>
          </button>
          <button type="button" className="ghost" onClick={() => toMenu()}>
            <HomeIcon /> 返回大厅
          </button>
        </div>
        <p className="panel__tip">小提示：3 颗心用完才结束，受击后的 1.5 秒无敌可以大胆穿过障碍继续吃海星。</p>
      </div>
    </div>
  );
}
