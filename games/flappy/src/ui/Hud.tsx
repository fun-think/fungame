import { useGame } from "../game/store";
import type { Medal } from "../game/logic";

const MEDAL_LABEL: Record<Medal, string> = {
  none: "未获得",
  bronze: "铜牌",
  silver: "银牌",
  gold: "金牌",
  platinum: "白金",
};

const MEDAL_ICON: Record<Medal, string> = {
  none: "?",
  bronze: "★",
  silver: "★",
  gold: "★",
  platinum: "★",
};

interface HudProps {
  onPrimary(): void;
  onRestart(): void;
  onToggleMute(): void;
  onTogglePause(): void;
}

export function Hud({ onPrimary, onRestart, onToggleMute, onTogglePause }: HudProps) {
  const phase = useGame((s) => s.phase);
  const score = useGame((s) => s.score);
  const best = useGame((s) => s.best);
  const medal = useGame((s) => s.medal);
  const newBest = useGame((s) => s.newBest);
  const settled = useGame((s) => s.settled);
  const muted = useGame((s) => s.muted);
  const paused = useGame((s) => s.paused);
  const flash = useGame((s) => s.flash);

  const playing = phase !== "ready";
  const showOver = phase === "dead" && settled && !paused;

  return (
    <div className="hud">
      {flash > 0 ? <div key={flash} className="flash" /> : null}
      <div className="vignette" />

      {playing ? (
        <div className="score pop" key={`s${score}`}>
          {score}
        </div>
      ) : null}

      {phase === "ready" && !paused ? (
        <div className="center fade">
          <h1 className="title">WINGDASH 3D</h1>
          <p className="subtitle">穿过水管间隙，飞得越远越好</p>
          <div className="hint" onClick={onPrimary}>
            点击 / 按 <kbd>空格</kbd> 起飞
          </div>
          {best > 0 ? <p className="best-badge">最高 {best}</p> : null}
          <p className="subtitle" style={{ opacity: 0.75, fontSize: 14 }}>
            <kbd>R</kbd> 重开 · <kbd>P</kbd> 暂停 · <kbd>M</kbd> 静音
          </p>
        </div>
      ) : null}

      {paused ? (
        <div className="center fade">
          <h1 className="title" style={{ fontSize: "clamp(32px,6vw,64px)" }}>
            已暂停
          </h1>
          <div className="hint" onClick={onPrimary}>
            点击或按 <kbd>空格</kbd> 继续
          </div>
        </div>
      ) : null}

      {showOver ? (
        <div className="center">
          <div className="panel fade" onPointerDown={(e) => e.stopPropagation()}>
            <h2>游戏结束</h2>
            <div className="rows">
              <div className="medal">
                <div className={`disc ${medal}`}>{MEDAL_ICON[medal]}</div>
                {MEDAL_LABEL[medal]}
              </div>
              <div className="stats">
                {newBest ? <span className="newbest">新纪录!</span> : null}
                <div className="stat">
                  <span>本局</span>
                  <b>{score}</b>
                </div>
                <div className="stat">
                  <span>最高</span>
                  <b>{best}</b>
                </div>
              </div>
            </div>
            <div className="actions">
              <button className="btn" onClick={onRestart}>
                再来一局 <kbd>空格</kbd>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="topright">
        <button
          className="icon"
          title={paused ? "继续" : "暂停"}
          onClick={onTogglePause}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {paused ? "▶" : "⏸"}
        </button>
        <button
          className="icon"
          title={muted ? "取消静音" : "静音"}
          onClick={onToggleMute}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>

      {playing && !showOver ? (
        <div className="corner-note">最高 {best}</div>
      ) : null}
    </div>
  );
}
