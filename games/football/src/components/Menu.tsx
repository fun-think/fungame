import { TEAMS } from "../game/config";
import { useGame } from "../game/GameContext";
import { useGameStore } from "../game/store";
import { DIFFICULTY, type Difficulty } from "../game/types";

function Crest({ team }: { team: "home" | "away" }) {
  const style = TEAMS[team];
  return (
    <div
      className="crest"
      style={
        {
          "--c-primary": style.primary,
          "--c-secondary": style.secondary,
        } as React.CSSProperties
      }
    >
      <div className="crest-inner">
        <span>{style.badge}</span>
        <small>NL</small>
      </div>
      <div className="crest-name">
        <strong>{style.name}</strong>
        <small>{style.city}</small>
      </div>
    </div>
  );
}

const CONTROL_KEYS = [{ key: "W" }, { key: "A" }, { key: "S" }, { key: "D" }];

export function Menu() {
  const phase = useGameStore((s) => s.phase);
  const difficulty = useGameStore((s) => s.difficulty);
  const muted = useGameStore((s) => s.muted);
  const { start, selectDifficulty, toggleMute } = useGame();

  if (phase !== "menu") return null;

  return (
    <div className="menu">
      <div className="menu-bg" />
      <header className="menu-top">
        <div className="menu-logo">
          <span className="menu-logo-mark">NL</span>
          <div>
            <strong>NEON LEAGUE</strong>
            <small>FIVE-A-SIDE / 2026</small>
          </div>
        </div>
        <div className="menu-top-right">
          <span className="season-pill">SEASON 01 · EXHIBITION</span>
          <button className="icon-btn ghost" onClick={toggleMute} aria-label="静音">
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      </header>

      <main className="menu-main">
        <div className="menu-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            TOP-DOWN 3D FOOTBALL
          </div>
          <h1>
            <span className="title-neon">NEON</span>
            <span className="title-league">LEAGUE</span>
          </h1>
          <p className="menu-subtitle">
            霓虹五人制 · 俯视 3D 足球
            <br />
            <span>控球、变向、蓄力爆射。两分钟，一场街头夜战。</span>
          </p>

          <div className="matchup">
            <Crest team="home" />
            <div className="matchup-vs">
              <span>VS</span>
              <small>NEON ARENA</small>
            </div>
            <Crest team="away" />
          </div>

          <div className="difficulty-block">
            <div className="block-label">
              <span>比赛难度</span>
              <small>{DIFFICULTY[difficulty].blurb}</small>
            </div>
            <div className="difficulty-row">
              {(Object.keys(DIFFICULTY) as Difficulty[]).map((key) => (
                <button
                  key={key}
                  className={`difficulty-btn${difficulty === key ? " active" : ""}`}
                  onClick={() => selectDifficulty(key)}
                >
                  <strong>{DIFFICULTY[key].label}</strong>
                  <span>{key.toUpperCase()}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="cta-row">
            <button className="cta" onClick={() => start(difficulty)}>
              <span className="cta-arrow">▶</span>
              <span className="cta-copy">
                <strong>开球</strong>
                <small>KICK OFF · 2:00</small>
              </span>
              <span className="cta-slash">//</span>
            </button>
            <div className="cta-meta">
              <span className="meta-chip">5 V 5</span>
              <span className="meta-chip">2:00</span>
              <span className="meta-chip">KEYBOARD</span>
            </div>
          </div>
        </div>

        <div className="menu-side">
          <div className="side-card controls-card">
            <div className="side-card-head">
              <span>操作说明</span>
              <small>CONTROLS</small>
            </div>
            <div className="control-row">
              <div className="wasd">
                {CONTROL_KEYS.map((k) => (
                  <kbd key={k.key} className={`wasd-${k.key.toLowerCase()}`}>
                    {k.key}
                  </kbd>
                ))}
              </div>
              <div className="control-copy">
                <strong>移动</strong>
                <small>方向键同样可用</small>
              </div>
            </div>
            <div className="control-row">
              <kbd className="key-wide">SPACE</kbd>
              <div className="control-copy">
                <strong>蓄力射门 / 抢断</strong>
                <small>按住蓄力，松开爆射；无球时抢断</small>
              </div>
            </div>
            <div className="control-row">
              <div className="key-pair">
                <kbd>E</kbd>
                <kbd>SHIFT</kbd>
              </div>
              <div className="control-copy">
                <strong>传球 / 冲刺</strong>
                <small>松开方向即可调整射门角度</small>
              </div>
            </div>
            <div className="control-row">
              <kbd className="key-wide">ESC</kbd>
              <div className="control-copy">
                <strong>暂停</strong>
                <small>随时调整战术</small>
              </div>
            </div>
          </div>

          <div className="side-card tips-card">
            <div className="side-card-head">
              <span>比赛规则</span>
              <small>RULES</small>
            </div>
            <ul>
              <li>
                <span>01</span> 五人制，四周玻璃围挡，球不会出界
              </li>
              <li>
                <span>02</span> 无越位、无犯规，身体对抗抢断
              </li>
              <li>
                <span>03</span> 2 分钟计时，进球后自动重新开球
              </li>
              <li>
                <span>04</span> 控制离球最近的队友，持球时自动切换
              </li>
            </ul>
          </div>

          <div className="side-footer">
            <span>REACT THREE FIBER</span>
            <span>BLENDER 5.2</span>
            <span>WEBAUDIO</span>
          </div>
        </div>
      </main>

      <div className="menu-ghost">01</div>
      <footer className="menu-bottom">
        <span>© 2026 NEON LEAGUE — A PLAYABLE R3F EXPERIMENT</span>
        <span>ENTER 开球 · M 静音</span>
      </footer>
    </div>
  );
}
