import { TEAMS } from "../game/config";
import { useGame } from "../game/GameContext";
import { useGameStore } from "../game/store";
import type { MiniDot } from "../game/types";

function formatClock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function TeamBadge({ team, small = false }: { team: "home" | "away"; small?: boolean }) {
  const style = TEAMS[team];
  return (
    <div
      className={`team-badge${small ? " small" : ""}`}
      style={
        {
          "--badge-primary": style.primary,
          "--badge-secondary": style.secondary,
        } as React.CSSProperties
      }
    >
      <span>{style.badge}</span>
      <i />
    </div>
  );
}

function Minimap({ players, ball }: { players: MiniDot[]; ball: { x: number; z: number } }) {
  const px = (x: number) => 16 + ((x + 15) / 30) * 268;
  const pz = (z: number) => 14 + ((z + 10) / 20) * 132;
  return (
    <div className="minimap">
      <div className="minimap-head">
        <span>RADAR</span>
        <span className="minimap-live">LIVE</span>
      </div>
      <svg viewBox="0 0 300 160" aria-hidden>
        <defs>
          <linearGradient id="miniTurf" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0a2a1e" />
            <stop offset="1" stopColor="#071711" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="296" height="156" rx="6" fill="url(#miniTurf)" stroke="#2b5a4d" strokeWidth="1" />
        <line x1="150" y1="8" x2="150" y2="152" stroke="#2b5a4d" strokeWidth="1" />
        <circle cx="150" cy="80" r="20" fill="none" stroke="#2b5a4d" strokeWidth="1" />
        <rect x="8" y="45" width="20" height="70" fill="none" stroke="#2b5a4d" strokeWidth="1" />
        <rect x="272" y="45" width="20" height="70" fill="none" stroke="#2b5a4d" strokeWidth="1" />
        {players.map((p, i) => (
          <g key={i}>
            {p.user && (
              <circle
                cx={px(p.x)}
                cy={pz(p.z)}
                r="9"
                fill="none"
                stroke="#eaffff"
                strokeWidth="1.4"
                opacity="0.9"
              />
            )}
            <circle
              cx={px(p.x)}
              cy={pz(p.z)}
              r={p.role === "gk" ? 4.4 : 3.7}
              fill={p.team === "home" ? "#22d3ee" : "#fb3b64"}
              stroke={p.role === "gk" ? "#ffd166" : "rgba(3,8,12,0.8)"}
              strokeWidth={p.role === "gk" ? 1.6 : 0.8}
            />
          </g>
        ))}
        <circle cx={px(ball.x)} cy={pz(ball.z)} r="3" fill="#ffffff" />
        <circle cx={px(ball.x)} cy={pz(ball.z)} r="6" fill="none" stroke="#ffffff" opacity="0.35" />
      </svg>
    </div>
  );
}

const KEYS = [
  ["WASD", "移动"],
  ["SPACE", "射门/抢断"],
  ["E", "传球"],
  ["SHIFT", "冲刺"],
];

export function HUD() {
  const phase = useGameStore((s) => s.phase);
  const scoreHome = useGameStore((s) => s.scoreHome);
  const scoreAway = useGameStore((s) => s.scoreAway);
  const clock = useGameStore((s) => s.clock);
  const possession = useGameStore((s) => s.possession);
  const possessionHome = useGameStore((s) => s.possessionHome);
  const possessionAway = useGameStore((s) => s.possessionAway);
  const stamina = useGameStore((s) => s.stamina);
  const power = useGameStore((s) => s.power);
  const charging = useGameStore((s) => s.charging);
  const userNumber = useGameStore((s) => s.userNumber);
  const userRole = useGameStore((s) => s.userRole);
  const minimap = useGameStore((s) => s.minimap);
  const muted = useGameStore((s) => s.muted);
  const { togglePause, toggleMute } = useGame();

  if (phase === "menu" || phase === "ended") return null;

  const total = possessionHome + possessionAway;
  const homePct = total > 0.1 ? Math.round((possessionHome / total) * 100) : 50;
  const awayPct = 100 - homePct;

  return (
    <>
      <div className="hud-top">
        <div className="hud-brand">
          <span className="brand-mark">NL</span>
          <div>
            <strong>NEON LEAGUE</strong>
            <small>MATCHDAY 01 · FUTSAL</small>
          </div>
        </div>

        <div className="scoreboard">
          <div className="sb-team">
            <TeamBadge team="home" />
            <div className="sb-names">
              <strong>{TEAMS.home.name}</strong>
              <small>{TEAMS.home.city}</small>
            </div>
          </div>
          <div className="sb-center">
            <div className="sb-score">
              <span key={scoreHome} className="score-num">
                {scoreHome}
              </span>
              <i>:</i>
              <span key={`a${scoreAway}`} className="score-num">
                {scoreAway}
              </span>
            </div>
            <div className={`sb-clock${clock < 15 ? " urgent" : ""}`}>
              <span className="live-dot" />
              {formatClock(clock)}
            </div>
            <div className="sb-possession">
              <span style={{ width: `${homePct}%` }} className="pos-home" />
              <span style={{ width: `${awayPct}%` }} className="pos-away" />
            </div>
          </div>
          <div className="sb-team away">
            <div className="sb-names">
              <strong>{TEAMS.away.name}</strong>
              <small>{TEAMS.away.city}</small>
            </div>
            <TeamBadge team="away" />
          </div>
        </div>

        <div className="hud-actions">
          <button className="icon-btn" onClick={toggleMute} aria-label="静音">
            {muted ? "🔇" : "🔊"}
          </button>
          <button className="icon-btn" onClick={togglePause} aria-label="暂停">
            <span className="pause-icon">Ⅱ</span>
          </button>
        </div>
      </div>

      <div className="match-strip">
        <span className="pos-label" style={{ color: TEAMS.home.primary }}>
          {homePct}% POSSESSION
        </span>
        <div className="match-strip-line">
          <span className="strip-home" style={{ width: `${homePct}%` }} />
          <span className="strip-away" style={{ width: `${awayPct}%` }} />
        </div>
        <span className={`pos-label away${possession === "away" ? " active" : ""}`} style={{ color: TEAMS.away.primary }}>
          {awayPct}%
        </span>
      </div>

      <div className="hud-bottom-left">
        <div className="player-card">
          <div className="player-card-top">
            <div className="player-avatar">
              <span>{userNumber}</span>
            </div>
            <div className="player-meta">
              <div className="player-you">
                <span className="you-dot" /> 你操控
              </div>
              <div className="player-role">
                AZURE · {userRole?.toUpperCase() ?? "FW"} · #{userNumber}
              </div>
            </div>
            <div className={`possession-pill${possession === "home" ? " active" : ""}`}>
              {possession === "home" ? "控球" : "防守"}
            </div>
          </div>
          <div className="stamina-row">
            <span>体力</span>
            <div className="stamina-track">
              <div
                className={`stamina-fill${stamina < 0.25 ? " low" : ""}`}
                style={{ width: `${Math.max(2, stamina * 100)}%` }}
              />
            </div>
            <span className="stamina-key">SHIFT</span>
          </div>
        </div>

        <div className={`power-panel${charging ? " visible" : ""}`}>
          <div className="power-head">
            <span>射门力度</span>
            <strong>{Math.round(power * 100)}%</strong>
          </div>
          <div className="power-track">
            <div className="power-fill" style={{ width: `${power * 100}%` }} />
            <div className="power-notch" style={{ left: "78%" }} />
          </div>
          <small>松开空格射门 · 方向键控制角度</small>
        </div>
      </div>

      <div className="hud-bottom-right">
        <Minimap players={minimap.players} ball={minimap.ball} />
        <div className="hint-bar">
          {KEYS.map(([key, label]) => (
            <span key={key} className="hint">
              <kbd>{key}</kbd>
              {label}
            </span>
          ))}
          <span className="hint">
            <kbd>ESC</kbd>暂停
          </span>
        </div>
      </div>
    </>
  );
}
