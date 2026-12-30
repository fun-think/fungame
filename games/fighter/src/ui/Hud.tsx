/** 对局 HUD：血条（带延迟白条）、回合胜点、计时器、气槽、连击计数、操作提示与暂停/静音按钮 */
import { DIFFICULTY_LABEL, FIGHTERS, ROUNDS_TO_WIN, SUPER_COST } from "../game/constants";
import { toggleMuted, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { PauseIcon, SoundIcon } from "./icons";

function HealthBar({ hp, max, side }: { hp: number; max: number; side: 0 | 1 }) {
  const pct = Math.max(0, Math.min(100, (hp / max) * 100));
  return (
    <div className={`hp-track ${side === 0 ? "p1" : "p2"}`}>
      <div className="hp-inner">
        <div className="hp-ghost" style={{ width: `${pct}%` }} />
        <div className={`hp-fill ${pct <= 25 ? "low" : ""}`} style={{ width: `${pct}%` }} />
        <div className="hp-shine" />
      </div>
    </div>
  );
}

function Meter({ value, side, name }: { value: number; side: 0 | 1; name: string }) {
  const v = Math.max(0, Math.min(100, value));
  const full = v >= SUPER_COST;
  return (
    <div className={`meter-wrap ${side === 0 ? "p1" : "p2"} ${full ? "full" : ""}`}>
      <div className="meter-label">
        <span className="meter-name">气</span>
        <span className="meter-value">{full ? "MAX!" : `${Math.floor(v)}%`}</span>
      </div>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${v}%` }} />
        <div className="meter-ticks"><i style={{ left: "25%" }} /><i style={{ left: "50%" }} /><i style={{ left: "75%" }} /></div>
        <span className="meter-skill">{name}</span>
      </div>
    </div>
  );
}

export function Hud() {
  const phase = useGameStore((s) => s.phase);
  const round = useGameStore((s) => s.round);
  const timeLeft = useGameStore((s) => s.timeLeft);
  const rounds = useGameStore((s) => s.rounds);
  const hp = useGameStore((s) => s.hp);
  const meter = useGameStore((s) => s.meter);
  const combo = useGameStore((s) => s.combo);
  const mode = useGameStore((s) => s.mode);
  const difficulty = useGameStore((s) => s.difficulty);
  const playerId = useGameStore((s) => s.playerId);
  const opponentId = useGameStore((s) => s.opponentId);
  const isTouch = useGameStore((s) => s.isTouch);
  const muted = useGameStore((s) => s.muted);
  if (phase === "menu") return null;

  const p1 = FIGHTERS[playerId];
  const p2 = FIGHTERS[opponentId];
  const maxHp = 100;
  const matchPoint = rounds[0] === ROUNDS_TO_WIN - 1 || rounds[1] === ROUNDS_TO_WIN - 1;
  const lowTime = timeLeft <= 10 && phase === "playing";
  const p1Label = mode === "2p" ? "P1" : "PLAYER";
  const p2Label = mode === "2p" ? "P2" : DIFFICULTY_LABEL[difficulty].en;

  return (
    <>
      <div className={`hud ${phase === "over" ? "hud-over" : ""}`}>
        <div className="hud-top">
          <div className="hud-player p1" style={{ ["--accent" as string]: p1.accent, ["--accent2" as string]: p1.accent2 }}>
            <div className="hud-info">
              <span className="hud-tag">{p1Label}</span>
              <span className="hud-name">{p1.name}</span>
              <span className="hud-sub">{p1.en} · {p1.title}</span>
            </div>
            <div className="hud-pips">
              {Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (
                <i key={i} className={`pip ${i < rounds[0] ? "won" : ""}`} />
              ))}
            </div>
            <HealthBar hp={hp[0]} max={maxHp} side={0} />
          </div>

          <div className={`hud-timer ${lowTime ? "danger" : ""} ${matchPoint ? "final" : ""}`}>
            <div className="timer-round">{matchPoint ? "FINAL ROUND" : `ROUND ${round}`}</div>
            <div className="timer-num">{String(Math.max(0, Math.ceil(timeLeft))).padStart(2, "0")}</div>
            <div className="timer-tag">{matchPoint ? "决胜" : "三局两胜"}</div>
          </div>

          <div className="hud-player p2" style={{ ["--accent" as string]: p2.accent, ["--accent2" as string]: p2.accent2 }}>
            <div className="hud-info">
              <span className="hud-name">{p2.name}</span>
              <span className="hud-tag">{p2Label}</span>
              <span className="hud-sub">{p2.en} · {p2.title}</span>
            </div>
            <div className="hud-pips">
              {Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (
                <i key={i} className={`pip ${i < rounds[1] ? "won" : ""}`} />
              ))}
            </div>
            <HealthBar hp={hp[1]} max={maxHp} side={1} />
          </div>
        </div>

        <div className="hud-meters">
          <Meter value={meter[0]} side={0} name={`${p1.superName}`} />
          <div className="hud-center-hint">
            {mode === "cpu" ? <span>{DIFFICULTY_LABEL[difficulty].name}难度 · 三局两胜</span> : <span>本地双人 · 三局两胜</span>}
          </div>
          <Meter value={meter[1]} side={1} name={`${p2.superName}`} />
        </div>

        <div className="hud-side-btns">
          <button type="button" className="hud-btn" onClick={() => togglePause()} aria-label="暂停" title="暂停 [Esc]">
            <PauseIcon size={17} />
          </button>
          <button type="button" className="hud-btn" onClick={() => toggleMuted()} aria-label="静音" title="静音 [M]">
            <SoundIcon muted={muted} size={17} />
          </button>
        </div>

        {!isTouch && phase === "playing" && round === 1 ? (
          <div className="hud-hint">
            {mode === "cpu" ? (
              <><kbd>A</kbd><kbd>D</kbd> 移动 <i>·</i> <kbd>W</kbd> 跳 <kbd>S</kbd> 蹲 <i>·</i> <kbd>J</kbd> 轻拳 <kbd>K</kbd> 重拳 <kbd>L</kbd> 腿法 <i>·</i> <kbd>空格</kbd> 气功 <kbd>U</kbd> 升龙 <kbd>I</kbd> 超杀 <i>·</i> <kbd>Shift</kbd> 防御 <i>·</i> <kbd>Esc</kbd> 暂停</>
            ) : (
              <>P1: <kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd> + <kbd>J</kbd><kbd>K</kbd><kbd>L</kbd><kbd>空格</kbd><kbd>U</kbd><kbd>I</kbd><kbd>Shift</kbd> <i>·</i> P2: 方向键 + 小键盘 <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>5</kbd><kbd>4</kbd><kbd>6</kbd><kbd>0</kbd></>
            )}
          </div>
        ) : null}

        {combo && combo.hits >= 2 && phase === "playing" ? (
          <div key={`${combo.side}-${combo.hits}-${combo.damage}`} className={`combo-pop combo-${combo.side === 0 ? "left" : "right"}`} style={{ ["--accent" as string]: combo.side === 0 ? p1.accent : p2.accent, ["--accent2" as string]: combo.side === 0 ? p1.accent2 : p2.accent2 }}>
            <div className="combo-hits"><b>{combo.hits}</b><span>HITS</span></div>
            <div className="combo-label">连击 <i>·</i> 伤害 {combo.damage}</div>
          </div>
        ) : null}

        {lowTime ? <div className="low-time" aria-hidden="true" /> : null}
      </div>
    </>
  );
}
