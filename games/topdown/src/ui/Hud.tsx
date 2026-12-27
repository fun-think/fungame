import { useGame } from "../game/store";
import {
  PASSIVES,
  WEAPONS,
  weaponColor,
  weaponName,
  type PassiveKind,
  type WeaponKind,
} from "../game/config";
import { useShallow } from "zustand/react/shallow";

export function formatTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function Pips({ level, max }: { level: number; max: number }) {
  return (
    <span className="pips">
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < level ? "on" : ""} />
      ))}
    </span>
  );
}

export function Hud() {
  const hud = useGame(
    useShallow((s) => ({
      phase: s.phase,
      hp: s.hp,
      maxHp: s.maxHp,
      level: s.level,
      xp: s.xp,
      xpNext: s.xpNext,
      time: s.time,
      kills: s.kills,
      dash: s.dash,
      bossHp: s.bossHp,
      weapons: s.weapons,
      passives: s.passives,
      combo: s.combo,
      comboTime: s.comboTime,
      frenzy: s.frenzy,
      muted: s.muted,
      bossAlert: s.bossAlert,
      offersOpen: s.offers.length > 0,
      toggleMute: s.toggleMute,
    })),
  );

  if (hud.phase === "title") return null;

  const hpPct = Math.max(0, Math.min(1, hud.hp / hud.maxHp)) * 100;
  const xpPct = Math.max(0, Math.min(1, hud.xp / hud.xpNext)) * 100;
  const remaining = Math.max(0, 300 - hud.time);
  const comboBonus = Math.min(40, hud.combo);

  return (
    <>
      <div className="hud">
        <div className="hud-left">
          <div className="bar hp">
            <div className="bar-fill hp-fill" style={{ width: `${hpPct}%` }} />
            <span className="bar-label">
              生命 {Math.ceil(hud.hp)} / {Math.round(hud.maxHp)}
            </span>
          </div>
          <div className="bar xp">
            <div className="bar-fill xp-fill" style={{ width: `${xpPct}%` }} />
            <span className="bar-label">LV {hud.level}</span>
          </div>
        </div>

        <div className="hud-center">
          <div className="timer">{formatTime(hud.time)}</div>
          {hud.bossHp === null && <div className="timer-sub">剩余 {formatTime(remaining)}</div>}
          {hud.bossHp !== null && (
            <div className="boss">
              <div className="boss-name">吞噬者 · BOSS</div>
              <div className="bar boss-bar">
                <div className="bar-fill boss-fill" style={{ width: `${hud.bossHp * 100}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="hud-right">
          <div className="stat">
            <span className="stat-num">{hud.kills}</span>
            <span className="stat-label">击杀</span>
          </div>
          <button className="ghost-btn" onClick={hud.toggleMute} aria-label="toggle sound">
            声音 {hud.muted ? "关" : "开"}
          </button>
        </div>
      </div>

      {hud.combo >= 2 && (
        <div
          key={hud.frenzy ? "frenzy" : Math.floor(hud.combo / 10)}
          className={`combo ${hud.frenzy ? "frenzy" : ""}`}
        >
          <div className="combo-main">
            <span className="combo-x">×</span>
            <span className="combo-num">{hud.combo}</span>
          </div>
          <div className="combo-label">
            {hud.frenzy ? `狂暴 · 攻速移速提升` : `连杀 · 经验 +${comboBonus}%`}
          </div>
          <div className="combo-bar">
            <div className="combo-fill" style={{ width: `${hud.comboTime * 100}%` }} />
          </div>
        </div>
      )}

      <div className={`loadout${hud.offersOpen ? " tucked" : ""}`}>
        {hud.weapons.map((w) => {
          const def = WEAPONS[w.kind as WeaponKind];
          if (!def) return null;
          const evolved = w.level >= def.maxLevel;
          return (
            <div
              key={w.kind}
              className={`chip ${evolved ? "evolved" : ""}`}
              style={{ ["--accent" as string]: weaponColor(w.kind as WeaponKind, w.level) }}
            >
              <span className="chip-icon">{def.icon}</span>
              <span className="chip-name">{weaponName(w.kind as WeaponKind, w.level)}</span>
              <Pips level={w.level} max={def.maxLevel} />
            </div>
          );
        })}
        {hud.passives.map((p) => {
          const def = PASSIVES[p.kind as PassiveKind];
          if (!def) return null;
          return (
            <div key={p.kind} className="chip passive" style={{ ["--accent" as string]: def.color }}>
              <span className="chip-icon">{def.icon}</span>
              <span className="chip-name">{def.name}</span>
              <Pips level={p.level} max={def.maxLevel} />
            </div>
          );
        })}
      </div>

      {hud.bossAlert > 0 && (
        <div key={hud.bossAlert} className="boss-alert">
          警告 · 吞噬者接近
        </div>
      )}

      <div className="footer-hud">
        <div className="dash">
          <span className="dash-label">冲刺</span>
          <div className="dash-bar">
            <div className="dash-fill" style={{ width: `${Math.min(1, hud.dash) * 100}%` }} />
          </div>
          <span className="key">SPACE</span>
        </div>
        <div className="controls-hint">
          <span className="key">W</span>
          <span className="key">A</span>
          <span className="key">S</span>
          <span className="key">D</span>
          移动 · 自动攻击 · <span className="key">ESC</span> 暂停
        </div>
      </div>
    </>
  );
}
