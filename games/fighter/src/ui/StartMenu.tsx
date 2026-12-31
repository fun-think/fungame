/** 开屏主菜单：ComfyUI 主视觉 + 斗士选择 + 难度/模式 + 操作速查 */
import { Fragment, type ReactNode } from "react";
import { audio } from "../game/audio";
import { DIFFICULTY_LABEL, DIFFICULTY_ORDER, FIGHTERS } from "../game/constants";
import { useT } from "../game/i18n";
import { startMatch, toggleMuted } from "../game/session";
import { useGameStore } from "../game/store";
import type { Difficulty, FighterId } from "../game/types";
import { ART } from "../scene/assets";
import { ArrowRightIcon, BoltIcon, CpuIcon, FlameIcon, ShieldIcon, SoundIcon, SwordIcon, TrophyIcon, UsersIcon } from "./icons";

const STAT_KEYS: (keyof typeof FIGHTERS.yan.stats)[] = ["power", "speed", "qi", "defense"];

const QUICK_KEYS: { keys: string[]; labelKey: string }[] = [
  { keys: ["A", "D"], labelKey: "key.short.move" },
  { keys: ["W"], labelKey: "key.short.jump" },
  { keys: ["S"], labelKey: "key.short.crouch" },
  { keys: ["J", "K", "L"], labelKey: "key.short.attacks" },
  { keys: ["SPACE"], labelKey: "key.short.special" },
  { keys: ["U"], labelKey: "key.short.uppercut" },
  { keys: ["I"], labelKey: "key.short.super" },
  { keys: ["Shift"], labelKey: "key.short.guard" },
];

/** 占位符模板渲染：{token} 替换为对应 ReactNode，便于英文自由调整语序 */
function RichText({ template, tokens }: { template: string; tokens: Record<string, ReactNode> }) {
  const parts = template.split(/(\{[a-zA-Z0-9_]+\})/g);
  return (
    <>
      {parts.map((part, index) => {
        const match = /^\{([a-zA-Z0-9_]+)\}$/.exec(part);
        if (match && match[1] in tokens) return <Fragment key={index}>{tokens[match[1]]}</Fragment>;
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

function KeyStrip({ tokens, spaceLabel }: { tokens: string[]; spaceLabel: string }) {
  return (
    <>
      {tokens.map((k) =>
        k === "+" ? <span key={k}>+</span> : <kbd key={k}>{k === "SPACE" ? spaceLabel : k}</kbd>,
      )}
    </>
  );
}

function FighterCard({ id, selected, side, onPick }: { id: FighterId; selected: boolean; side: "p1" | "p2"; onPick?: () => void }) {
  const { t } = useT();
  const f = FIGHTERS[id];
  const Icon = f.element === "fire" ? FlameIcon : BoltIcon;
  const portrait = id === "yan" ? ART.portraitYan : ART.portraitLei;
  return (
    <button
      type="button"
      className={`fighter-card element-${f.element} ${selected ? "selected" : ""}`}
      onClick={() => { if (onPick) { audio.unlock(); audio.sfx("ui_select"); onPick(); } }}
      aria-pressed={selected}
      style={{ ["--accent" as string]: f.accent, ["--accent2" as string]: f.accent2 }}
    >
      <div className="fc-art" style={{ backgroundImage: `url(${portrait})` }}>
        <span className="fc-tag">{side === "p1" ? "PLAYER 1" : "RIVAL"}</span>
        <span className="fc-elem"><Icon size={15} /> {t(`fighter.${id}.element`)}</span>
      </div>
      <div className="fc-body">
        <div className="fc-name-row">
          <div>
            <div className="fc-name">{t(`fighter.${id}.name`)}</div>
            <div className="fc-en">{t(`fighter.${id}.roman`)}</div>
          </div>
          <div className="fc-title">{t(`fighter.${id}.title`)}</div>
        </div>
        <div className="fc-stats">
          {STAT_KEYS.map((k) => (
            <div className="fc-stat" key={k}>
              <span>{t(`stat.${k}`)}</span>
              <div className="fc-pips">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= f.stats[k] ? "on" : ""} />)}</div>
            </div>
          ))}
        </div>
        <p className="fc-quote">“{t(`fighter.${id}.quote`)}”</p>
      </div>
      <span className="fc-check">{selected ? t("menu.selected") : t("menu.pick")}</span>
    </button>
  );
}

export function StartMenu() {
  const { locale, t } = useT();
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const mode = useGameStore((s) => s.mode);
  const difficulty = useGameStore((s) => s.difficulty);
  const playerId = useGameStore((s) => s.playerId);
  const opponentId = useGameStore((s) => s.opponentId);
  const setConfig = useGameStore((s) => s.setConfig);

  const pickFighter = (id: FighterId) => {
    setConfig({ playerId: id, opponentId: id === "yan" ? "lei" : "yan" });
  };
  const pickDifficulty = (d: Difficulty) => {
    audio.unlock();
    audio.sfx("ui");
    setConfig({ difficulty: d });
  };
  const pickMode = (m: "cpu" | "2p") => {
    audio.unlock();
    audio.sfx("ui");
    setConfig({ mode: m });
  };
  const launch = () => {
    audio.unlock();
    audio.sfx("ui_select");
    startMatch();
  };

  const p1Name = t(`fighter.${playerId}.name`);
  const p2Name = t(`fighter.${opponentId}.name`);

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${ART.keyart})` }}>
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-embers" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} style={{ left: `${6 + ((i * 41) % 88)}%`, top: `${20 + ((i * 57) % 68)}%`, animationDelay: `${(i * 0.63) % 5}s`, animationDuration: `${4 + (i % 5) * 0.9}s`, ["--c" as string]: i % 2 === 0 ? "#ffb347" : "#5fe6ff" }} />
        ))}
      </div>

      <header className="menu-top">
        <div className="brand-chip">
          <span className="brand-dot" />
          <span>{t("menu.brandChip")}</span>
        </div>
        <div className="menu-top-right">
          <div className="best-chip">
            <TrophyIcon size={16} />
            <span className="best-label">{t("menu.best")}</span>
            <b>{best > 0 ? best.toLocaleString("en-US") : "—"}</b>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => { audio.unlock(); toggleMuted(); }}
            aria-label={muted ? t("hud.unmute") : t("hud.mute")}
            title={muted ? t("hud.unmuteTitle") : t("hud.muteTitle")}
          >
            <SoundIcon muted={muted} size={18} />
          </button>
        </div>
      </header>

      <main className="menu-grid">
        <section className="menu-hero">
          <div className="hero-kicker"><span className="kicker-line" /><span>{t("menu.heroKicker")}</span></div>
          <h1 className="hero-title" aria-label={t("brand.title")}>
            <span className="title-cn">{t("menu.titleA")}</span>
            <span className="title-cn title-vs">{t("menu.titleB")}</span>
            <span className="title-burst" aria-hidden="true">✦</span>
          </h1>
          {locale === "zh" ? (
            <p className="hero-en">
              <span className="en-fire">BLAZE</span> <em>&amp;</em> <span className="en-thunder">THUNDER</span>{" "}
              <small>{t("brand.subtitle")}</small>
            </p>
          ) : (
            <p className="hero-en hero-en-sub"><span>{t("brand.subtitle")}</span></p>
          )}
          <p className="hero-desc">
            <RichText
              template={t("menu.heroDesc")}
              tokens={{
                fire: <b className="fire">{t("fighter.yan.name")}</b>,
                thunder: <b className="thunder">{t("fighter.lei.name")}</b>,
                hl: <span className="hl">{t("menu.heroHl")}</span>,
              }}
            />
          </p>

          <div className="feature-row">
            <div className="feature-chip tone-fire"><FlameIcon size={18} /><span><b>{t("fighter.yan.name")}</b><small>{t("menu.chipYan")}</small></span></div>
            <div className="feature-chip tone-thunder"><BoltIcon size={18} /><span><b>{t("fighter.lei.name")}</b><small>{t("menu.chipLei")}</small></span></div>
            <div className="feature-chip tone-gold"><SwordIcon size={18} /><span><b>{t("menu.chipComboTitle")}</b><small>{t("menu.chipComboSub")}</small></span></div>
            <div className="feature-chip tone-violet"><ShieldIcon size={18} /><span><b>{t("menu.chipDefTitle")}</b><small>{t("menu.chipDefSub")}</small></span></div>
          </div>

          <div className="menu-actions">
            <button type="button" className="cta" onClick={launch}>
              <span className="cta-glow" aria-hidden="true" />
              <span className="cta-main"><SwordIcon size={22} /> {t("menu.ctaStart")}</span>
              <span className="cta-sub">PRESS ENTER · BEST OF 3</span>
              <ArrowRightIcon className="cta-arrow" size={22} />
            </button>
            <div className="menu-quickkeys">
              {QUICK_KEYS.map((h) => (
                <span key={h.labelKey}>
                  {h.keys.map((k) => (
                    <kbd key={k}>{k === "SPACE" ? t("kbd.space") : k}</kbd>
                  ))}
                  {t(h.labelKey)}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="menu-panel">
          <div className="panel-head">
            <div>
              <h2>{t("menu.panelTitle")}</h2>
              <p>{t("menu.panelSub")}</p>
            </div>
            <span className="panel-vs"><b className="fire">{p1Name}</b> <em>VS</em> <b className="thunder">{p2Name}</b></span>
          </div>

          <div className="fighter-grid">
            <FighterCard id="yan" selected={playerId === "yan"} side="p1" onPick={() => pickFighter("yan")} />
            <FighterCard id="lei" selected={playerId === "lei"} side="p1" onPick={() => pickFighter("lei")} />
          </div>

          <div className="option-rows">
            <div className="option-row">
              <span className="option-label">{t("menu.modeLabel")}</span>
              <div className="seg-group">
                <button type="button" className={`seg-btn ${mode === "cpu" ? "active" : ""}`} onClick={() => pickMode("cpu")}><CpuIcon size={16} /> {t("menu.modeCpu")}</button>
                <button type="button" className={`seg-btn ${mode === "2p" ? "active" : ""}`} onClick={() => pickMode("2p")}><UsersIcon size={16} /> {t("menu.mode2p")}</button>
              </div>
            </div>
            <div className={`option-row ${mode === "2p" ? "dim" : ""}`}>
              <span className="option-label">{t("menu.diffLabel")}</span>
              <div className="seg-group diff-group">
                {DIFFICULTY_ORDER.map((d) => (
                  <button key={d} type="button" disabled={mode === "2p"} className={`seg-btn diff-${d} ${difficulty === d && mode === "cpu" ? "active" : ""}`} onClick={() => pickDifficulty(d)} title={t(`difficulty.${d}.desc`)}>
                    {t(`difficulty.${d}`)}
                  </button>
                ))}
              </div>
            </div>
            <p className="option-hint">
              {mode === "cpu" ? (
                <RichText
                  template={t("menu.diffHint")}
                  tokens={{
                    name: <b>{t(`difficulty.${difficulty}`)}</b>,
                    desc: t(`difficulty.${difficulty}.desc`),
                    bonus: DIFFICULTY_LABEL[difficulty].bonus,
                  }}
                />
              ) : (
                <RichText
                  template={t("menu.p2Hint")}
                  tokens={{
                    p1keys: <KeyStrip tokens={["A", "D", "W", "S", "+", "J", "K", "L", "SPACE", "U", "I"]} spaceLabel={t("kbd.space")} />,
                    p2keys: <KeyStrip tokens={["1", "2", "3", "5", "4", "6", "0"]} spaceLabel={t("kbd.space")} />,
                  }}
                />
              )}
            </p>
          </div>

          <button type="button" className="cta cta-panel" onClick={launch}>
            <span className="cta-glow" aria-hidden="true" />
            <span className="cta-main"><FlameIcon size={20} /> {mode === "2p" ? t("menu.cta2p") : t("menu.ctaCpu", { name: p2Name })}</span>
            <span className="cta-sub">
              {mode === "2p" ? "LOCAL VERSUS · BEST OF 3" : `${t(`difficulty.${difficulty}.tag`)} CPU · BEST OF 3`}
            </span>
            <ArrowRightIcon className="cta-arrow" size={20} />
          </button>
        </section>
      </main>

      <footer className="menu-foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI Z-IMAGE → TRELLIS.2</span>
        <span>ACE-STEP 1.5</span>
        <span>{t("menu.footAnim")}</span>
      </footer>
    </div>
  );
}
