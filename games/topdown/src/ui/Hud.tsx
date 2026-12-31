/** 战斗 HUD：等级 / 生命 / 经验、章节倒计时与首领血条、分数击破、连击倍率、武器构筑与冲刺 / 星爆技能。 */
import { RUN_DURATION, UPGRADE_DEFS, WEAPON_IDS, comboNext } from "../game/constants";
import { useT } from "../game/i18n";
import { setMuted, triggerDash, triggerUlt, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { BurstIcon, DashIcon, PauseIcon, SoundIcon } from "./icons";

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function Pips({ level, max, color }: { level: number; max: number; color: string }) {
  return (
    <span className="pips" aria-label={`${level}/${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} style={{ background: i < level ? color : undefined }} />
      ))}
    </span>
  );
}

export function Hud() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const best = useGameStore((s) => s.best);
  const kills = useGameStore((s) => s.kills);
  const enemies = useGameStore((s) => s.enemies);
  const time = useGameStore((s) => s.time);
  const chapter = useGameStore((s) => s.chapter);
  const chapterColor = useGameStore((s) => s.chapterColor);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);
  const level = useGameStore((s) => s.level);
  const xp = useGameStore((s) => s.xp);
  const xpNeed = useGameStore((s) => s.xpNeed);
  const combo = useGameStore((s) => s.combo);
  const comboMult = useGameStore((s) => s.comboMult);
  const ult = useGameStore((s) => s.ult);
  const ultReady = useGameStore((s) => s.ultReady);
  const dashCd = useGameStore((s) => s.dashCd);
  const dashCdMax = useGameStore((s) => s.dashCdMax);
  const boss = useGameStore((s) => s.boss);
  const weapons = useGameStore((s) => s.weapons);
  const passives = useGameStore((s) => s.passives);
  const toast = useGameStore((s) => s.toast);
  const levelUpOpen = useGameStore((s) => s.levelUpOpen);
  const muted = useGameStore((s) => s.muted);

  if (phase === "menu") return null;

  const remaining = Math.max(0, RUN_DURATION - time);
  const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (xp / Math.max(1, xpNeed)) * 100));
  const dashReady = dashCd <= 0.02;
  const dashRatio = dashReady ? 1 : Math.max(0, 1 - dashCd / dashCdMax);
  const ultRatio = ultReady ? 1 : Math.max(0, Math.min(1, ult / 100));
  const comboPct = combo > 0 ? Math.min(100, (combo / comboNext(combo)) * 100) : 0;
  const passiveCount = Object.values(passives).reduce((a, b) => a + b, 0);
  const inGame = phase === "playing" && !levelUpOpen;
  const nextMult = comboMult >= 5 ? 5 : comboMult === 4 ? 5 : comboMult === 3 ? 4 : comboMult === 2 ? 3 : comboMult === 1.5 ? 2 : 1.5;
  const chapterName = t(`chapter.${chapter}.name`);
  const chapterTag = t(`chapter.${chapter}.tag`);
  const bossName = boss ? t(boss.final ? "boss.finalName" : "boss.name") : "";

  return (
    <div className={`hud ${inGame ? "" : "hud-dim"} ${boss ? "has-boss" : ""}`}>
      <div className="hud-top">
        {/* ---------- hero vitals ---------- */}
        <div className="status-card glass">
          <div className={`lv-badge ${level >= 20 ? "max" : ""}`}>
            <span>LV</span>
            <b>{level}</b>
          </div>
          <div className="vitals">
            <div className="vital-line">
              <span className="vital-label">{t("hud.hp")}</span>
              <div className={`bar hp ${hpPct <= 32 ? "low" : ""}`}>
                <i style={{ width: `${hpPct}%` }} />
                <span className="bar-sheen" />
              </div>
              <span className="vital-num">
                {hp}
                <small>/{maxHp}</small>
              </span>
            </div>
            <div className="vital-line xp-line">
              <span className="vital-label xp">{t("hud.xp")}</span>
              <div className="bar xp">
                <i style={{ width: `${xpPct}%` }} />
              </div>
              <span className="vital-num dim">
                {xp}
                <small>/{xpNeed}</small>
              </span>
            </div>
          </div>
        </div>

        {/* ---------- timer / chapter / boss ---------- */}
        <div className="center-stack">
          <div className="timer-card glass" style={{ ["--chapter" as string]: chapterColor }}>
            <div className="chapter-line">
              <span className="chapter-idx">{t("hud.chapter", { n: chapter })}</span>
              <b>{chapterName}</b>
              <small>{chapterTag}</small>
            </div>
            <div className="timer-main">
              <span className="timer-label">{t("hud.dawn")}</span>
              <b className={remaining <= 15 ? "urgent" : ""}>{fmtTime(remaining)}</b>
            </div>
            <div className="chapter-pips" aria-hidden="true">
              {[1, 2, 3, 4].map((i) => (
                <i key={i} className={i < chapter ? "done" : i === chapter ? "now" : ""} />
              ))}
            </div>
          </div>

          {boss ? (
            <div className={`boss-bar glass ${boss.final ? "final" : ""}`}>
              <div className="boss-head">
                <span className="boss-tag">{boss.final ? t("hud.bossFinalTag") : t("hud.bossTag")}</span>
                <b>{bossName}</b>
                <span className="boss-pct">{Math.ceil((boss.hp / Math.max(1, boss.maxHp)) * 100)}%</span>
              </div>
              <div className="boss-track">
                <i style={{ width: `${Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100))}%` }} />
                <span className="boss-track-mark" />
              </div>
            </div>
          ) : null}
        </div>

        {/* ---------- score & utility ---------- */}
        <div className="right-stack">
          <div className="score-card glass">
            <div className="score-head">
              <span>{t("hud.score")}</span>
              <small>{t("hud.best", { best: Math.max(best, score).toLocaleString("en-US") })}</small>
            </div>
            <b className="score-val">{score.toLocaleString("en-US")}</b>
            <div className="score-sub">
              <span>
                <i className="ico-dot gold" />
                {t("hud.kills")} <b>{kills}</b>
              </span>
              <span>
                <i className="ico-dot violet" />
                {t("hud.enemies")} <b>{enemies}</b>
              </span>
            </div>
          </div>
          <div className="util-btns">
            <button type="button" className="icon-btn glass" onClick={() => togglePause()} aria-label={t("hud.pauseTitle")} title={t("hud.pauseTitle")}>
              <PauseIcon size={16} />
            </button>
            <button
              type="button"
              className="icon-btn glass"
              onClick={() => setMuted(!muted)}
              aria-label={muted ? t("a11y.soundOn") : t("a11y.mute")}
              title={muted ? t("hud.soundTitle") : t("hud.muteTitle")}
            >
              <SoundIcon size={16} muted={muted} />
            </button>
          </div>
        </div>
      </div>

      {/* ---------- combo ---------- */}
      {combo >= 2 ? (
        <div className={`combo-display tier-${Math.round(comboMult * 2)}`}>
          <div className="combo-mult">
            <span>×</span>
            {comboMult % 1 === 0 ? comboMult.toFixed(0) : comboMult.toFixed(1)}
          </div>
          <div className="combo-info">
            <b>{t("hud.combo", { n: combo })}</b>
            <span>{t("hud.comboNext", { next: nextMult })}</span>
          </div>
          <div className="combo-track">
            <i style={{ width: `${comboPct}%` }} />
          </div>
        </div>
      ) : null}

      {/* ---------- toast ---------- */}
      {toast ? (
        <div key={toast.id} className={`hud-toast tone-${toast.tone}`}>
          <span className="toast-gem" />
          {toast.text}
          <span className="toast-gem" />
        </div>
      ) : null}

      {inGame && ultReady ? <div className="ult-callout">{t("hud.ultReady")}</div> : null}

      {/* ---------- bottom dock ---------- */}
      <div className="hud-bottom">
        <div className="weapon-dock glass">
          <div className="dock-title">
            <span>{t("hud.dock")}</span>
            <small>{passiveCount > 0 ? t("hud.passiveCount", { n: passiveCount }) : t("hud.autoFire")}</small>
          </div>
          <div className="weapon-list">
            {WEAPON_IDS.map((id) => {
              const lv = weapons[id];
              const def = UPGRADE_DEFS[id];
              return (
                <div key={id} className={`weapon-slot ${lv > 0 ? "owned" : "locked"} ${lv >= 5 ? "maxed" : ""}`} style={{ ["--wc" as string]: def.color }}>
                  <span className="w-ico">{t(`upgrade.${id}.icon`)}</span>
                  <span className="w-meta">
                    <b>{t(`upgrade.${id}.name`)}</b>
                    <Pips level={lv} max={5} color={def.color} />
                  </span>
                  {lv >= 5 ? <span className="w-max">MAX</span> : null}
                </div>
              );
            })}
          </div>
        </div>

        <div className="skills">
          <button
            type="button"
            className={`skill-btn dash ${dashReady ? "ready" : ""}`}
            onClick={() => inGame && triggerDash()}
            aria-label={t("skill.dash")}
            title={t("skill.dashTitle")}
          >
            <span className="skill-cd" style={{ background: `conic-gradient(rgba(5,4,20,0.78) ${(1 - dashRatio) * 360}deg, transparent 0deg)` }} />
            <DashIcon size={24} />
            <span className="skill-name">{t("skill.dash")}</span>
            <span className="skill-key">{t("skill.dashKey")}</span>
          </button>
          <button
            type="button"
            className={`skill-btn ult ${ultReady ? "ready" : ""}`}
            onClick={() => inGame && triggerUlt()}
            aria-label={t("skill.ultAria")}
            title={t("skill.ultTitle")}
          >
            <span className="skill-cd" style={{ background: `conic-gradient(rgba(5,4,20,0.8) ${(1 - ultRatio) * 360}deg, transparent 0deg)` }} />
            <BurstIcon size={28} />
            <span className="skill-name">{ultReady ? t("skill.ultReady") : `${t("skill.ultShort")} ${Math.floor(ult)}%`}</span>
            <span className="skill-key">E</span>
          </button>
        </div>
      </div>
    </div>
  );
}
