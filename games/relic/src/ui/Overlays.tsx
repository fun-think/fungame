import { INTERMISSION_TIME, STAGES } from "../game/constants";
import { retryRun, toMenu, togglePause } from "../game/session";
import { useGameStore, type ResultInfo } from "../game/store";
import { IconHome, IconPlay, IconRetry, IconSpark } from "./icons";

function fmtElapsed(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function PauseOverlay() {
  const stageIndex = useGameStore((s) => s.stageIndex);
  const score = useGameStore((s) => s.score);
  const time = useGameStore((s) => s.time);
  const remainingPairs = useGameStore((s) => s.remainingPairs);
  const stage = STAGES[stageIndex] ?? STAGES[0];
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="已暂停">
      <div className="panel pause-panel">
        <small className="panel-eyebrow">PAUSED · 小憩片刻</small>
        <h2>宝阁灯火未歇</h2>
        <p className="panel-sub">慢一点也无妨，珍宝又不会长脚跑掉。</p>
        <div className="pause-stats">
          <div>
            <small>所在阁楼</small>
            <b>
              {stage.no} · {stage.name}
            </b>
          </div>
          <div>
            <small>当前鉴宝分</small>
            <b>{score.toLocaleString("en-US")}</b>
          </div>
          <div>
            <small>剩余时间</small>
            <b>{Math.ceil(time)} 秒</b>
          </div>
          <div>
            <small>待消除</small>
            <b>{remainingPairs} 对</b>
          </div>
        </div>
        <div className="panel-actions">
          <button type="button" className="btn primary" onClick={() => togglePause()}>
            <IconPlay width={18} height={18} />
            继续鉴宝
            <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn" onClick={() => retryRun()}>
            <IconRetry width={18} height={18} />
            重新开始
          </button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}>
            <IconHome width={18} height={18} />
            返回大厅
          </button>
        </div>
        <p className="panel-foot">提示 <kbd>H</kbd> · 重排 <kbd>S</kbd> · 静音 <kbd>M</kbd> · 方向键移动光标，Enter / 空格选中</p>
      </div>
    </div>
  );
}

function ResultOverlay({ result }: { result: ResultInfo }) {
  const reached = STAGES[Math.min(STAGES.length - 1, result.stageReached - 1)];
  const cells: { label: string; value: string; accent?: boolean }[] = [
    { label: "消除对数", value: `${result.matches} 对` },
    { label: "最高连击", value: `${result.maxCombo} 连击`, accent: result.maxCombo >= 10 },
    { label: "过关奖励", value: `+${result.clearBonus.toLocaleString("en-US")}`, accent: true },
  ];
  if (result.won) {
    cells.push({ label: "通关奖励", value: `+${result.victoryBonus.toLocaleString("en-US")}`, accent: true });
  } else {
    cells.push({ label: "抵达阁楼", value: `${reached.no} · ${reached.name}` });
  }
  cells.push({ label: "鉴宝用时", value: fmtElapsed(result.elapsed) });
  cells.push({ label: "剩余时间", value: `${result.timeLeft} 秒` });

  return (
    <div className={`overlay result-overlay ${result.won ? "win" : "lose"}`} role="dialog" aria-modal="true" aria-label="鉴宝结算">
      <div className="panel result-panel">
        <div className={`rank-seal rank-${result.rank}`} aria-label={`评级 ${result.rank} ${result.rankTitle}`}>
          <span className="rank-letter">{result.rank}</span>
          <span className="rank-title">{result.rankTitle}</span>
        </div>

        <div className="result-head">
          <small className="panel-eyebrow">
            {result.won ? "THREE PAVILIONS CLEARED" : "TIME'S UP"} · {result.rankTitleEn.toUpperCase()}
          </small>
          <h2>{result.won ? "三阁通关 · 琳琅满目" : `止步${reached.no} · ${reached.name}`}</h2>
          <p className="panel-sub">
            {result.won
              ? "听雨轩、藏珍阁、摘星楼尽数清空，十种奇珍各归其位。"
              : `时间在${reached.name}的灯影里溜走了，下一次定能走得更远。`}
          </p>
        </div>

        <div className="result-score">
          <div>
            <small>本次鉴宝分</small>
            <b>{result.score.toLocaleString("en-US")}</b>
          </div>
          <div className="result-best">
            {result.newBest ? <span className="new-record">NEW RECORD · 新纪录</span> : null}
            <small>历史最高</small>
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
          {result.won ? `通过 ${result.stagesCleared}/3 层` : `通过 ${result.stagesCleared}/3 层`} · 提示 {result.hintsUsed} 次 · 重排 {result.shufflesUsed} 次
          {result.autoShuffles > 0 ? ` · 无解自动重排 ${result.autoShuffles} 次` : ""}
          {result.invalidTries > 0 ? ` · 连不通 ${result.invalidTries} 次` : ""}
        </p>

        <div className="panel-actions">
          <button type="button" className="btn primary" onClick={() => retryRun()}>
            <IconSpark width={18} height={18} />
            {result.won ? "再闯一次" : "再来一局"}
            <kbd>Enter</kbd>
          </button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}>
            <IconHome width={18} height={18} />
            返回大厅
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
