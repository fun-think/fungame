/** 对局 HUD：血条（带延迟白条）、回合胜点、计时器、气槽、连击计数、操作提示与暂停/静音按钮 */
import { Fragment } from "react";
import { FIGHTERS, ROUNDS_TO_WIN, SUPER_COST } from "../game/constants";
import { useT } from "../game/i18n";
import { toggleMuted, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { PauseIcon, SoundIcon } from "./icons";

/** HUD 底部操作提示（按组渲染，避免拼接整句） */
const CPU_HINTS: { keys: string[]; labelKey: string }[] = [
  { keys: ["A", "D"], labelKey: "key.short.move" },
  { keys: ["W"], labelKey: "key.short.jump" },
  { keys: ["S"], labelKey: "key.short.crouch" },
  { keys: ["J"], labelKey: "key.short.light" },
  { keys: ["K"], labelKey: "key.short.heavy" },
  { keys: ["L"], labelKey: "key.short.kick" },
  { keys: ["space"], labelKey: "key.short.special" },
  { keys: ["U"], labelKey: "key.short.uppercut" },
  { keys: ["I"], labelKey: "key.short.super" },
  { keys: ["Shift"], labelKey: "key.short.guard" },
  { keys: ["Esc"], labelKey: "key.short.pause" },
];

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

function Meter({ value, side, name, meterName }: { value: number; side: 0 | 1; name: string; meterName: string }) {
  const v = Math.max(0, Math.min(100, value));
  const full = v >= SUPER_COST;
  return (
    <div className={`meter-wrap ${side === 0 ? "p1" : "p2"} ${full ? "full" : ""}`}>
      <div className="meter-label">
        <span className="meter-name">{meterName}</span>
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
  const { t } = useT();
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
  const p1Label = mode === "2p" ? "P1" : t("hud.player");
  const p2Label = mode === "2p" ? "P2" : t(`difficulty.${difficulty}.tag`);
  const meterName = t("hud.meterName");

  return (
    <>
      <div className={`hud ${phase === "over" ? "hud-over" : ""}`}>
        <div className="hud-top">
          <div className="hud-player p1" style={{ ["--accent" as string]: p1.accent, ["--accent2" as string]: p1.accent2 }}>
            <div className="hud-info">
              <span className="hud-tag">{p1Label}</span>
              <span className="hud-name">{t(`fighter.${playerId}.name`)}</span>
              <span className="hud-sub">{t(`fighter.${playerId}.sub`)}</span>
            </div>
            <div className="hud-pips">
              {Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (
                <i key={i} className={`pip ${i < rounds[0] ? "won" : ""}`} />
              ))}
            </div>
            <HealthBar hp={hp[0]} max={maxHp} side={0} />
          </div>

          <div className={`hud-timer ${lowTime ? "danger" : ""} ${matchPoint ? "final" : ""}`}>
            <div className="timer-round">{matchPoint ? t("hud.finalRound") : t("hud.round", { round })}</div>
            <div className="timer-num">{String(Math.max(0, Math.ceil(timeLeft))).padStart(2, "0")}</div>
            <div className="timer-tag">{matchPoint ? t("hud.matchPoint") : t("hud.bestOf3")}</div>
          </div>

          <div className="hud-player p2" style={{ ["--accent" as string]: p2.accent, ["--accent2" as string]: p2.accent2 }}>
            <div className="hud-info">
              <span className="hud-name">{t(`fighter.${opponentId}.name`)}</span>
              <span className="hud-tag">{p2Label}</span>
              <span className="hud-sub">{t(`fighter.${opponentId}.sub`)}</span>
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
          <Meter value={meter[0]} side={0} name={t(`fighter.${playerId}.superName`)} meterName={meterName} />
          <div className="hud-center-hint">
            {mode === "cpu" ? (
              <span>{t("hud.difficultyHint", { level: t(`difficulty.${difficulty}`) })}</span>
            ) : (
              <span>{t("hud.localHint")}</span>
            )}
          </div>
          <Meter value={meter[1]} side={1} name={t(`fighter.${opponentId}.superName`)} meterName={meterName} />
        </div>

        <div className="hud-side-btns">
          <button type="button" className="hud-btn" onClick={() => togglePause()} aria-label={t("hud.pause")} title={t("hud.pauseTitle")}>
            <PauseIcon size={17} />
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={() => toggleMuted()}
            aria-label={muted ? t("hud.unmute") : t("hud.mute")}
            title={muted ? t("hud.unmuteTitle") : t("hud.muteTitle")}
          >
            <SoundIcon muted={muted} size={17} />
          </button>
        </div>

        {!isTouch && phase === "playing" && round === 1 ? (
          <div className="hud-hint">
            {mode === "cpu" ? (
              CPU_HINTS.map((h, i) => (
                <Fragment key={h.labelKey}>
                  {i > 0 ? <i>·</i> : null}
                  <span className="hint-group">
                    {h.keys.map((k) => (
                      <kbd key={k}>{k === "space" ? t("kbd.space") : k}</kbd>
                    ))}
                    {t(h.labelKey)}
                  </span>
                </Fragment>
              ))
            ) : (
              <>
                <span className="hint-group">
                  <b>P1:</b>
                  {["A", "D", "W", "S"].map((k) => (
                    <kbd key={k}>{k}</kbd>
                  ))}
                  <span>+</span>
                  {["J", "K", "L", "space", "U", "I", "Shift"].map((k) => (
                    <kbd key={k}>{k === "space" ? t("kbd.space") : k}</kbd>
                  ))}
                </span>
                <i>·</i>
                <span className="hint-group">
                  <b>{t("hud.p2Prefix")}</b>
                  {t("hud.p2Devices")}
                  {["1", "2", "3", "5", "4", "6", "0"].map((k) => (
                    <kbd key={k}>{k}</kbd>
                  ))}
                </span>
              </>
            )}
          </div>
        ) : null}

        {combo && combo.hits >= 2 && phase === "playing" ? (
          <div key={`${combo.side}-${combo.hits}-${combo.damage}`} className={`combo-pop combo-${combo.side === 0 ? "left" : "right"}`} style={{ ["--accent" as string]: combo.side === 0 ? p1.accent : p2.accent, ["--accent2" as string]: combo.side === 0 ? p1.accent2 : p2.accent2 }}>
            <div className="combo-hits"><b>{combo.hits}</b><span>HITS</span></div>
            <div className="combo-label">{t("combo.label")} <i>·</i> {t("combo.damage", { damage: combo.damage })}</div>
          </div>
        ) : null}

        {lowTime ? <div className="low-time" aria-hidden="true" /> : null}
      </div>
    </>
  );
}
