/** 游戏内 HUD：任务面板、罗盘、潜行状态、首领血条、生命 / 弹药、准星与命中反馈、标记、提示与播报。 */
import { useEffect, useState } from "react";
import { WEAPON_ORDER } from "../game/config";
import { useT } from "../game/i18n";
import { useGameStore } from "../game/store";
import type { Marker } from "../game/types";
import { IS_TOUCH } from "../scene/layout";
import { IconAlarm, IconBinoc, IconCross, IconCrown, IconChest, IconEye, IconFlag, IconFlame, IconSkull, WEAPON_ICON } from "./icons";

const DEG = Math.PI / 180;

function wrapDeg(a: number): number {
  let x = ((a + 180) % 360 + 360) % 360 - 180;
  return x;
}

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function Hitmarker() {
  const hit = useGameStore((s) => s.hit);
  const [show, setShow] = useState<{ id: number; crit: boolean; kill: boolean } | null>(null);
  useEffect(() => {
    if (!hit) return;
    setShow(hit);
    const t = setTimeout(() => setShow((cur) => (cur && cur.id === hit.id ? null : cur)), hit.kill ? 300 : 170);
    return () => clearTimeout(t);
  }, [hit]);
  if (!show) return null;
  return (
    <div key={show.id} className={`hitmarker${show.crit ? " crit" : ""}${show.kill ? " kill" : ""}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}

function HurtArc() {
  const hurt = useGameStore((s) => s.hurt);
  const [show, setShow] = useState<{ id: number; dirDeg: number } | null>(null);
  useEffect(() => {
    if (!hurt) return;
    setShow(hurt);
    const t = setTimeout(() => setShow((cur) => (cur && cur.id === hurt.id ? null : cur)), 700);
    return () => clearTimeout(t);
  }, [hurt]);
  if (!show) return null;
  return (
    <div className="hurt-wrap" aria-hidden="true">
      <div className="hurt-arc" style={{ transform: `rotate(${show.dirDeg}deg)` }} />
    </div>
  );
}

function MarkerView({ m }: { m: Marker }) {
  if (!m.onScreen) return null;
  const dist = `${Math.max(1, Math.round(m.dist))}m`;
  let body: React.ReactNode = null;
  let cls = "marker " + m.kind;
  if (m.kind === "tag") {
    cls += " tag-" + (m.type ?? "militia");
    body = (
      <>
        <div className="marker-diamond" />
        {m.hp !== undefined && m.maxHp ? (
          <div className="marker-hp">
            <i style={{ width: `${Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100))}%` }} />
          </div>
        ) : null}
        <span className="marker-dist">{dist}</span>
      </>
    );
  } else if (m.kind === "flag") {
    if (m.ready) cls += " ready";
    body = (
      <>
        <IconFlag size={20} />
        <span className="marker-dist">{dist}</span>
      </>
    );
  } else if (m.kind === "alarm") {
    body = (
      <>
        <IconAlarm size={18} />
        <span className="marker-dist">{dist}</span>
      </>
    );
  } else if (m.kind === "boss") {
    body = (
      <>
        <IconSkull size={22} />
        <span className="marker-dist">{dist}</span>
      </>
    );
  } else if (m.kind === "chest") {
    body = (
      <>
        <IconChest size={17} />
        <span className="marker-dist">{dist}</span>
      </>
    );
  }
  return (
    <div className={cls} style={{ left: `${m.sx}%`, top: `${m.sy}%` }}>
      {body}
    </div>
  );
}

export function Hud() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);
  const medkits = useGameStore((s) => s.medkits);
  const maxMedkits = useGameStore((s) => s.maxMedkits);
  const firebombs = useGameStore((s) => s.firebombs);
  const maxFirebombs = useGameStore((s) => s.maxFirebombs);
  const weaponSlots = useGameStore((s) => s.weaponSlots);
  const slot = useGameStore((s) => s.slot);
  const reloadPct = useGameStore((s) => s.reloadPct);
  const xp = useGameStore((s) => s.xp);
  const level = useGameStore((s) => s.level);
  const xpNext = useGameStore((s) => s.xpNext);
  const xpFloor = useGameStore((s) => s.xpFloor);
  const outposts = useGameStore((s) => s.outposts);
  const stealth = useGameStore((s) => s.stealth);
  const alarm = useGameStore((s) => s.alarm);
  const prompt = useGameStore((s) => s.prompt);
  const markers = useGameStore((s) => s.markers);
  const compass = useGameStore((s) => s.compass);
  const tagged = useGameStore((s) => s.tagged);
  const callout = useGameStore((s) => s.callout);
  const feed = useGameStore((s) => s.feed);
  const boss = useGameStore((s) => s.boss);
  const ads = useGameStore((s) => s.ads);
  const binoc = useGameStore((s) => s.binoc);
  const crouch = useGameStore((s) => s.crouch);
  const heading = useGameStore((s) => s.heading);
  const difficulty = useGameStore((s) => s.difficulty);
  const time = useGameStore((s) => s.time);
  const perkOpen = useGameStore((s) => s.perkOptions !== null);
  const revivePrompt = useGameStore((s) => s.revivePrompt);

  if (phase !== "playing" && phase !== "paused") return null;

  const cur = weaponSlots.find((w) => w.id === slot);
  const headingDeg = ((heading / DEG) % 360 + 360) % 360;
  const hpPct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const xpPct = xpNext > xpFloor ? Math.max(0, Math.min(1, (xp - xpFloor) / (xpNext - xpFloor))) : 0;
  const pre = outposts.filter((o) => o.id !== "keep");
  const preDone = pre.filter((o) => o.liberated).length;
  const keep = outposts.find((o) => o.id === "keep");
  const anyReady = outposts.some((o) => o.flagReady && !o.liberated);
  let objectiveKey: string;
  if (keep?.liberated) objectiveKey = "hud.liberatedAll";
  else if (preDone >= 3) objectiveKey = keep?.flagReady ? "hud.raiseFlag" : "hud.enterKeep";
  else if (anyReady) objectiveKey = "hud.raiseFlag";
  else objectiveKey = "hud.liberateAll";

  const stealthState = stealth.combat ? "combat" : stealth.awareness > 0.4 ? "suspicious" : "hidden";
  const stealthKey = stealthState === "combat" ? "hud.combat" : stealthState === "suspicious" ? "hud.suspicious" : stealth.hidden ? "hud.hidden" : "hud.hidden";

  const CARDINALS: Record<number, string> = {
    0: t("compass.n"),
    90: t("compass.e"),
    180: t("compass.s"),
    270: t("compass.w"),
  };
  const ticks: React.ReactNode[] = [];
  for (let d = 0; d < 360; d += 15) {
    const rel = wrapDeg(d - headingDeg);
    if (Math.abs(rel) > 74) continue;
    const left = 50 + (rel / 74) * 50;
    const card = CARDINALS[d];
    ticks.push(
      <div key={d} className={`compass-tick${card ? " card" : ""}`} style={{ left: `${left}%` }}>
        {card ? <span>{card}</span> : <i />}
      </div>,
    );
  }
  const showScope = ads && slot === "sniper";
  const hideCross = binoc || showScope || perkOpen || revivePrompt;
  const WeaponIcon = WEAPON_ICON[slot];
  const alarmText = alarm ? (alarm.waveNow ? t("hud.alarmWaveNow") : t("hud.alarmBanner", { n: alarm.timeLeft })) : "";

  return (
    <div className={`hud${phase === "paused" ? " is-paused" : ""}${IS_TOUCH ? " is-touch" : ""}`}>
      {/* 低血量红晕 */}
      {hpPct <= 0.34 && hp > 0 ? <div className="low-hp" aria-hidden="true" /> : null}

      {/* 左上：任务与据点 */}
      <div className="hud-tl panel">
        <div className="mission-head">
          <span className="mission-chip">{t("brand.title")}</span>
          <span className="mission-diff">{t(`diff.${difficulty}.name`)}</span>
          <span className="mission-time">{fmtTime(time)}</span>
        </div>
        <div className="mission-obj">
          <span className="obj-label">{t("hud.objective")}</span>
          <span className="obj-text">{t(objectiveKey)}</span>
        </div>
        <div className="outpost-list">
          {outposts.map((o) => {
            const name = t(`op.${o.id}.name`);
            let status: React.ReactNode;
            if (o.liberated) {
              status = (
                <>
                  <span className="st ok">{t("hud.liberated")}</span>
                  {o.silent ? <span className="st silent">{t("hud.silent")}</span> : null}
                </>
              );
            } else if (o.flagReady) {
              status = <span className="st ready">{t("hud.cleared")}</span>;
            } else {
              status = (
                <>
                  <span className="st">{t("hud.guards", { n: o.alive })}</span>
                  {o.alarmTriggered ? <span className="st alarm">{t("hud.alarm")}</span> : null}
                  {o.alarmDisabled ? <span className="st safe">{t("hud.alarmOff")}</span> : null}
                  {o.pendingReinforce > 0 ? <span className="st alarm">{t("hud.reinforce", { n: o.pendingReinforce })}</span> : null}
                </>
              );
            }
            return (
              <div key={o.id} className={`outpost-row${o.liberated ? " is-done" : o.flagReady ? " is-ready" : ""}${o.alive > 0 && !o.liberated ? "" : " is-clear"}`}>
                <IconFlag size={15} />
                <span className="op-name">{name}</span>
                <span className="op-status">{status}</span>
              </div>
            );
          })}
        </div>
        <div className="xp-row">
          <span className="xp-lv">{t("hud.level", { n: level })}</span>
          <div className="xp-bar">
            <i style={{ width: `${xpPct * 100}%` }} />
          </div>
          <span className="xp-num">{xp}</span>
        </div>
      </div>

      {/* 顶部中央：罗盘 + 警报 */}
      <div className="hud-tc">
        <div className="compass">
          <div className="compass-strip">
            {ticks}
            {compass.map((c) => {
              const rel = wrapDeg(c.rel / DEG);
              if (Math.abs(rel) > 74) return null;
              const left = 50 + (rel / 74) * 50;
              const Icon = c.kind === "flag" ? IconFlag : c.kind === "alarm" ? IconAlarm : c.kind === "boss" ? IconSkull : IconChest;
              return (
                <div key={c.id} className={`compass-pin pin-${c.kind}${c.ready ? " ready" : ""}`} style={{ left: `${left}%` }}>
                  <Icon size={13} />
                </div>
              );
            })}
          </div>
          <div className="compass-notch" />
        </div>
        {alarm ? (
          <div className="alarm-banner">
            <IconAlarm size={16} />
            <span>{alarmText}</span>
          </div>
        ) : null}
        {boss ? (
          <div className="boss-bar">
            <div className="boss-head">
              <IconCrown size={16} />
              <span className="boss-name">{t("hud.boss")}</span>
              {boss.phase2 ? <span className="boss-phase">{t("hud.bossPhase2")}</span> : null}
            </div>
            <div className="boss-track">
              <i style={{ width: `${Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100))}%` }} />
            </div>
          </div>
        ) : null}
        {callout ? (
          <div key={callout.id} className={`callout tone-${callout.tone}`}>
            <div className="callout-title">{t(callout.titleKey, callout.vars)}</div>
            {callout.subKey ? <div className="callout-sub">{t(callout.subKey, callout.vars)}</div> : null}
          </div>
        ) : null}
      </div>

      {/* 右上：潜行状态 / 标记数 */}
      <div className="hud-tr">
        <div className={`stealth-pill st-${stealthState}`}>
          <IconEye size={18} />
          <span>{t(stealthKey)}</span>
          <div className="awareness">
            <i style={{ width: `${Math.min(100, (stealthState === "combat" ? 1 : stealth.awareness) * 100)}%` }} />
          </div>
        </div>
        {tagged > 0 ? (
          <div className="tagged-pill">
            <IconBinoc size={15} />
            <span>{t("hud.tagged", { n: tagged })}</span>
          </div>
        ) : null}
        {binoc ? <div className="hint-pill">{t("hud.binoc")}</div> : null}
      </div>

      {/* 左下：生命 / 医疗 / 燃烧瓶 */}
      <div className="hud-bl panel">
        <div className="vitals-top">
          <span className="v-label">{t("hud.hp")}</span>
          <span className={`v-num${hpPct <= 0.34 ? " low" : ""}`}>
            {hp}
            <small>/{maxHp}</small>
          </span>
        </div>
        <div className="hp-track">
          <i className={hpPct <= 0.34 ? "low" : hpPct <= 0.6 ? "mid" : ""} style={{ width: `${hpPct * 100}%` }} />
        </div>
        <div className="consumables">
          <div className="consumable" title={t("ctrl.heal")}>
            <span className="keycap">H</span>
            <div className="pips">
              {Array.from({ length: Math.max(maxMedkits, medkits) }).map((_, i) => (
                <i key={i} className={`pip med${i < medkits ? " on" : ""}`}>
                  <IconCross size={11} />
                </i>
              ))}
            </div>
            <span className="c-count">{medkits}</span>
          </div>
          <div className="consumable" title={t("ctrl.throw")}>
            <span className="keycap">G</span>
            <div className="pips">
              {Array.from({ length: Math.max(maxFirebombs, firebombs) }).map((_, i) => (
                <i key={i} className={`pip fire${i < firebombs ? " on" : ""}`}>
                  <IconFlame size={11} />
                </i>
              ))}
            </div>
            <span className="c-count">{firebombs}</span>
          </div>
        </div>
      </div>

      {/* 右下：武器与弹药 */}
      <div className="hud-br panel">
        <div className="weapon-main">
          <div className="weapon-name">
            <WeaponIcon size={18} />
            <span>{t(`weapon.${slot}`)}</span>
          </div>
          <div className="ammo">
            {slot === "molotov" ? (
              <>
                <span className="ammo-cur">×{firebombs}</span>
              </>
            ) : (
              <>
                <span className={`ammo-cur${cur && cur.ammo <= Math.max(1, Math.ceil((WEAPON_MAX[slot] ?? 30) * 0.2)) ? " low" : ""}`}>{cur?.ammo ?? 0}</span>
                <span className="ammo-res">/ {cur?.reserve ?? 0}</span>
              </>
            )}
          </div>
        </div>
        {cur?.reloading ? (
          <div className="reload-track">
            <i style={{ width: `${Math.min(100, reloadPct * 100)}%` }} />
            <span>{t("hud.reloading")}</span>
          </div>
        ) : null}
        <div className="slot-strip">
          {WEAPON_ORDER.map((id, i) => {
            const w = weaponSlots.find((s) => s.id === id);
            const Icon = WEAPON_ICON[id];
            return (
              <div key={id} className={`slot${slot === id ? " cur" : ""}${w?.owned ? "" : " locked"}`}>
                <span className="slot-key">{i + 1}</span>
                <Icon size={17} />
              </div>
            );
          })}
        </div>
      </div>

      {/* 中下：互动提示 */}
      {prompt && !perkOpen && !revivePrompt ? (
        <div className={`prompt${prompt.kind === "flagLocked" ? " locked" : ""}`}>
          <span className="keycap big">E</span>
          <span>{t(prompt.labelKey)}</span>
        </div>
      ) : null}

      {/* 击杀 / 经验播报 */}
      {feed.length > 0 ? (
        <div className="feed">
          {feed.map((f) => (
            <div key={f.id} className={`feed-item tone-${f.tone}`}>
              {t(f.key, f.vars)}
            </div>
          ))}
        </div>
      ) : null}

      {/* 准星 */}
      {!hideCross ? (
        <div className={`crosshair${ads ? " ads" : ""}${crouch ? " crouch" : ""}`} aria-hidden="true">
          <i className="ch-t" />
          <i className="ch-b" />
          <i className="ch-l" />
          <i className="ch-r" />
          <i className="ch-dot" />
        </div>
      ) : null}
      <Hitmarker />
      <HurtArc />

      {/* 望远镜遮罩 */}
      {binoc ? (
        <div className="binoc-overlay" aria-hidden="true">
          <div className="binoc-ring" />
          <div className="binoc-reticle">
            <i />
            <i />
          </div>
          <div className="binoc-label">{t("hud.binoc")}</div>
          {tagged > 0 ? <div className="binoc-count">{t("hud.tagged", { n: tagged })}</div> : null}
        </div>
      ) : null}

      {/* 狙击镜遮罩 */}
      {showScope ? (
        <div className="scope-overlay" aria-hidden="true">
          <div className="scope-lens" />
          <div className="scope-cross">
            <i className="sc-h" />
            <i className="sc-v" />
            <i className="sc-dot" />
          </div>
          <div className="scope-label">{t(`weapon.${slot}`)}</div>
        </div>
      ) : null}

      {/* 世界标记 */}
      <div className="markers">
        {markers.map((m) => (
          <MarkerView key={m.id} m={m} />
        ))}
      </div>
    </div>
  );
}

const WEAPON_MAX: Record<string, number> = { pistol: 12, rifle: 30, shotgun: 6, sniper: 5 };

