import { WEAPONS } from "../game/config/weapons";
import { useGameStore } from "../game/store";

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

export function HUD() {
  const phase = useGameStore((state) => state.phase);
  const health = useGameStore((state) => state.health);
  const weaponId = useGameStore((state) => state.weaponId);
  const magazine = useGameStore((state) => state.magazine);
  const reserve = useGameStore((state) => state.reserve);
  const wave = useGameStore((state) => state.wave);
  const enemiesRemaining = useGameStore((state) => state.enemiesRemaining);
  const score = useGameStore((state) => state.score);
  const boss = useGameStore((state) => state.boss);
  const countdownValue = useGameStore((state) => state.countdownValue);
  const intermission = useGameStore((state) => state.intermissionSecondsLeft);
  const lastDamage = useGameStore((state) => state.lastDamage);
  const lastHit = useGameStore((state) => state.lastHit);
  const announcement = useGameStore((state) => state.announcement);

  if (phase === "title" || phase === "results") return null;

  const weapon = WEAPONS[weaponId];
  const healthRatio = Math.max(0, Math.min(1, health / 100));
  const lowHealth = health <= 30;
  const bossRatio = boss ? Math.max(0, boss.health / boss.maxHealth) : 0;

  return (
    <div className="hud">
      {lowHealth && <div className="low-health-vignette" />}

      <div className="hud-top">
        <div className="wave-block">
          <div className="eyebrow">WAVE</div>
          <div className="wave-value">
            {wave > 0 ? String(wave).padStart(2, "0") : "--"}
            <span className="wave-total">/10</span>
          </div>
          {enemiesRemaining > 0 && (
            <div className="enemy-count">剩余目标 {enemiesRemaining}</div>
          )}
        </div>
        <div className="score-block">
          <div className="eyebrow">SCORE</div>
          <div className="score-value">{formatNumber(score)}</div>
        </div>
      </div>

      {boss && (
        <div className="boss-hud">
          <div className="boss-name-row">
            <span className="boss-name">{boss.name}</span>
            <span className="boss-phase">PHASE {boss.phase}</span>
          </div>
          <div className="boss-bar">
            <div className="boss-bar-fill" style={{ width: `${bossRatio * 100}%` }} />
            <div className="boss-bar-ticks" />
          </div>
        </div>
      )}

      <div className="crosshair" aria-hidden>
        <span className="crosshair-line top" />
        <span className="crosshair-line bottom" />
        <span className="crosshair-line left" />
        <span className="crosshair-line right" />
        <span className="crosshair-dot" />
      </div>

      {lastHit && phase === "playing" && (
        <div
          key={`hitmarker-${lastHit.id}`}
          className={`hitmarker ${lastHit.headshot ? "headshot" : ""}`}
          aria-hidden
        >
          <i />
          <i />
        </div>
      )}

      {lastDamage && (
        <>
          <div
            key={`damage-arc-${lastDamage.id}`}
            className="damage-direction"
            style={{ transform: `rotate(${lastDamage.angleDeg}deg)` }}
            aria-hidden
          >
            <span />
          </div>
          <div key={`damage-flash-${lastDamage.id}`} className="damage-flash" aria-hidden />
        </>
      )}

      <div className="hud-bottom">
        <div className={`health-block ${lowHealth ? "low" : ""}`}>
          <div className="eyebrow">VITALS</div>
          <div className="health-row">
            <span className="health-value">{Math.ceil(health)}</span>
            <span className="health-max">/ 100</span>
          </div>
          <div className="health-bar">
            <div className="health-bar-fill" style={{ width: `${healthRatio * 100}%` }} />
          </div>
        </div>
        <div className="weapon-block">
          <div className="weapon-name-row">
            <span className="weapon-code">{weapon.code}</span>
            <span className="weapon-name">{weapon.name}</span>
          </div>
          <div className="ammo-row">
            <span className={`ammo-mag ${magazine === 0 ? "empty" : ""}`}>
              {String(magazine).padStart(2, "0")}
            </span>
            <span className="ammo-divider">/</span>
            <span className="ammo-reserve">{reserve === null ? "∞" : String(reserve).padStart(3, "0")}</span>
          </div>
          <div className="weapon-slots">
            {(["pistol", "rifle", "shotgun"] as const).map((id, index) => (
              <span key={id} className={id === weaponId ? "active" : ""}>
                {index + 1}
              </span>
            ))}
          </div>
        </div>
      </div>

      {phase === "countdown" && (
        <div className="countdown-overlay">
          <div className="countdown-label">进入仓库</div>
          <div className="countdown-value">{countdownValue > 0 ? countdownValue : "GO"}</div>
        </div>
      )}

      {phase === "playing" && intermission > 0 && (
        <div className="intermission-overlay">
          <div className="intermission-kicker">区域暂时安全</div>
          <div className="intermission-title">下一波倒计时</div>
          <div className="intermission-time">{Math.ceil(intermission)}s</div>
          <div className="intermission-hint">按 F 立即开始</div>
        </div>
      )}

      {announcement && (
        <div key={`announcement-${announcement.id}`} className="announcement">
          {announcement.text}
        </div>
      )}
    </div>
  );
}
