/** 弹层：暂停、回合结束（时间到 / 被炸飞）结算面板。 */
import { retryRun, startRun, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const time = useGameStore((s) => s.time);
  const result = useGameStore((s) => s.result);

  if (phase === "paused") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">已暂停</p>
          <h2>歇口气</h2>
          <p className="lead">
            当前得分 {score} · 剩余时间 {formatTime(time)}
          </p>
          <div className="button-row">
            <button className="primary" onClick={togglePause}>
              继续敲锤
            </button>
            <button className="ghost" onClick={() => startRun()}>
              重新开始
            </button>
            <button className="ghost" onClick={toMenu}>
              返回菜单
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "over" && result) {
    const byHearts = result.reason === "hearts";
    return (
      <div className="overlay soft">
        <div className={`panel small-panel ${byHearts ? "lose-panel" : "win-panel"} result-panel`}>
          <div className="result-crest" aria-hidden="true">
            {byHearts ? "✸" : "★"}
          </div>
          <p className="eyebrow">{byHearts ? "BOOM! · 被炸飞了" : "TIME UP · 60 秒回合结束"}</p>
          <h2 className={byHearts ? "lose" : "win"}>{byHearts ? "花圃被炸了个洞！" : "时间到！"}</h2>
          <div className="result-score">
            <span>本次得分</span>
            <strong>{result.score}</strong>
            {result.newBest ? <em className="new-best">NEW RECORD</em> : null}
          </div>
          <div className="stats">
            <div>
              <span className="stat-label">最高连击</span>
              <strong>{result.maxCombo}</strong>
            </div>
            <div>
              <span className="stat-label">命中地鼠</span>
              <strong>{result.bonks}</strong>
            </div>
            <div>
              <span className="stat-label">金冠地鼠</span>
              <strong>{result.goldens}</strong>
            </div>
            <div>
              <span className="stat-label">命中率</span>
              <strong>{Math.round(result.accuracy * 100)}%</strong>
            </div>
            <div>
              <span className="stat-label">星锤狂热</span>
              <strong>×{result.frenzyUses}</strong>
            </div>
            <div>
              <span className="stat-label">历史最高</span>
              <strong>{result.best}</strong>
            </div>
          </div>
          <p className="lead">
            {byHearts
              ? `坚持到第 ${result.phaseReached} 阶段 · 剩余时间 ${result.timeLeft} 秒 · 炸弹不是用来敲的！`
              : `溜走了 ${result.escaped} 只地鼠 · 用了 ${result.frenzyUses} 次星锤 · 下次试试把狂热留到地鼠狂欢！`}
          </p>
          <div className="button-row">
            <button className="primary" onClick={retryRun}>
              再来一局
            </button>
            <button className="ghost" onClick={toMenu}>
              返回菜单
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
