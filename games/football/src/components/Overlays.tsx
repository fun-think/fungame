import { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";
import { MATCH_SECONDS, TEAMS } from "../game/config";
import { useGame } from "../game/GameContext";
import { useGameStore } from "../game/store";
import { DIFFICULTY } from "../game/types";

function formatClock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Countdown() {
  const phase = useGameStore((s) => s.phase);
  const countdown = useGameStore((s) => s.countdown);
  if (phase !== "kickoff") return null;
  return (
    <div className="countdown">
      <div className="countdown-kicker">
        <span />
        KICK OFF
        <span />
      </div>
      <div className="countdown-number" key={countdown}>
        {countdown > 0 ? countdown : "GO"}
      </div>
      <div className="countdown-team">AZURE FC · 开球</div>
    </div>
  );
}

export function GoalOverlay() {
  const phase = useGameStore((s) => s.phase);
  const goalTeam = useGameStore((s) => s.goalTeam);
  const scoreHome = useGameStore((s) => s.scoreHome);
  const scoreAway = useGameStore((s) => s.scoreAway);
  if (phase !== "celebrating" || !goalTeam) return null;
  const style = TEAMS[goalTeam];
  return (
    <div
      className="goal-overlay"
      style={{ "--goal": style.primary, "--goal-dark": style.secondary } as React.CSSProperties}
    >
      <div className="goal-flash" />
      <div className="goal-lines" />
      <div className="goal-content">
        <div className="goal-kicker">NEON LEAGUE · {goalTeam === "home" ? "HOME" : "AWAY"}</div>
        <div className="goal-word" key={`${scoreHome}-${scoreAway}`}>
          GOAL<span>!</span>
        </div>
        <div className="goal-sub">
          <strong>{style.name}</strong> 进球
        </div>
        <div className="goal-score">
          {scoreHome} <span>—</span> {scoreAway}
        </div>
      </div>
      <div className="goal-confetti-label">NEON ARENA ERUPTS</div>
    </div>
  );
}

export function PauseOverlay() {
  const phase = useGameStore((s) => s.phase);
  const scoreHome = useGameStore((s) => s.scoreHome);
  const scoreAway = useGameStore((s) => s.scoreAway);
  const clock = useGameStore((s) => s.clock);
  const { togglePause, restart, toMenu, toggleMute } = useGame();
  const muted = useGameStore((s) => s.muted);
  if (phase !== "paused") return null;

  return (
    <div className="overlay veil">
      <div className="pause-card">
        <div className="overlay-head">
          <span className="overlay-eyebrow">MATCH PAUSED</span>
          <h2>比赛暂停</h2>
          <p>
            {formatClock(clock)} · {TEAMS.home.name} {scoreHome} : {scoreAway} {TEAMS.away.name}
          </p>
        </div>
        <div className="pause-actions">
          <button className="btn primary" onClick={togglePause}>
            继续比赛 <small>RESUME</small>
          </button>
          <button className="btn" onClick={restart}>
            重新开始 <small>RESTART</small>
          </button>
          <button className="btn" onClick={toMenu}>
            返回主菜单 <small>MENU</small>
          </button>
        </div>
        <div className="pause-controls">
          <span><kbd>WASD</kbd> 移动</span>
          <span><kbd>SPACE</kbd> 射门 / 抢断</span>
          <span><kbd>E</kbd> 传球</span>
          <span><kbd>SHIFT</kbd> 冲刺</span>
          <button className="text-btn" onClick={toggleMute}>
            {muted ? "开启声音" : "静音"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EndOverlay() {
  const phase = useGameStore((s) => s.phase);
  const scoreHome = useGameStore((s) => s.scoreHome);
  const scoreAway = useGameStore((s) => s.scoreAway);
  const shotsHome = useGameStore((s) => s.shotsHome);
  const shotsAway = useGameStore((s) => s.shotsAway);
  const possessionHome = useGameStore((s) => s.possessionHome);
  const possessionAway = useGameStore((s) => s.possessionAway);
  const difficulty = useGameStore((s) => s.difficulty);
  const { restart, toMenu } = useGame();
  if (phase !== "ended") return null;

  const won = scoreHome > scoreAway;
  const draw = scoreHome === scoreAway;
  const total = possessionHome + possessionAway;
  const homePct = total > 0.1 ? Math.round((possessionHome / total) * 100) : 50;
  const result = won ? "VICTORY" : draw ? "DRAW" : "DEFEAT";
  const resultCn = won ? "胜利" : draw ? "平局" : "惜败";

  return (
    <div className={`overlay veil end-overlay ${won ? "win" : draw ? "draw" : "loss"}`}>
      <div className="end-card">
        <div className="overlay-eyebrow">FULL TIME · {DIFFICULTY[difficulty].label}</div>
        <h2 className="result-word">{result}</h2>
        <p className="result-cn">{resultCn} · {won ? "霓虹之夜属于你" : draw ? "势均力敌" : "再战一场，扳回来"}</p>

        <div className="end-score">
          <div className="end-team home">
            <span className="end-badge">AZ</span>
            <strong>{TEAMS.home.name}</strong>
          </div>
          <div className="end-numbers">
            <span>{scoreHome}</span>
            <i>:</i>
            <span>{scoreAway}</span>
          </div>
          <div className="end-team away">
            <span className="end-badge">CR</span>
            <strong>{TEAMS.away.name}</strong>
          </div>
        </div>

        <div className="end-stats">
          <div>
            <span>射门</span>
            <strong>
              {shotsHome} <i>/</i> {shotsAway}
            </strong>
          </div>
          <div>
            <span>控球</span>
            <strong>
              {homePct}% <i>/</i> {100 - homePct}%
            </strong>
          </div>
          <div>
            <span>比赛时长</span>
            <strong>{formatClock(MATCH_SECONDS)}</strong>
          </div>
        </div>

        <div className="end-actions">
          <button className="btn primary" onClick={restart}>
            再来一场 <small>REMATCH</small>
          </button>
          <button className="btn" onClick={toMenu}>
            返回主菜单 <small>MENU</small>
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoadingVeil() {
  const { progress, active } = useProgress();
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!active && progress >= 100) {
      setFading(true);
      const timer = window.setTimeout(() => setVisible(false), 620);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [active, progress]);

  if (!visible) return null;
  const pct = Math.round(progress);

  return (
    <div className={`loading-veil${fading ? " fading" : ""}`}>
      <div className="loading-logo">
        <span>NL</span>
        <div className="loading-ring" />
      </div>
      <div className="loading-title">NEON LEAGUE</div>
      <div className="loading-sub">LOADING THE ARENA</div>
      <div className="loading-bar">
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="loading-pct">{String(pct).padStart(3, "0")} %</div>
    </div>
  );
}
