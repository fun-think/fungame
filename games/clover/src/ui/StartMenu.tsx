/** 开屏菜单：ComfyUI 四叶草奇旅主视觉背景 + 关卡卡片 + 操作说明。 */
import { useState } from "react";
import { useT } from "../game/i18n";
import { LEVEL_META, LEVEL_COUNT } from "../game/levels";
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { TEX } from "../scene/assets";

export function StartMenu() {
  const { locale, t } = useT();
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const [level, setLevel] = useState(0);
  const picked = LEVEL_META[Math.min(level, LEVEL_COUNT - 1)];

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${TEX.backdrop})` }}>
      <div className="menu-shade" aria-hidden="true" />
      <button
        type="button"
        className="menu-mute"
        onClick={() => setMuted(!muted)}
        aria-label={muted ? t("menu.unmute") : t("menu.mute")}
      >
        {muted ? t("menu.soundOff") : t("menu.soundOn")}
      </button>

      <div className="menu-inner">
        <section className="menu-hero">
          <div className="hero-eyebrow">
            <span className="eyebrow-line" />
            <span>{t("brand.subtitle")}</span>
          </div>
          <h1 className="hero-title">
            <span>{t("brand.titleA")}</span>
            {locale === "en" ? " " : null}
            <span className="accent">{t("brand.titleB")}</span>
          </h1>
          <p className="hero-en">{t("brand.heroEn")}</p>
          <p className="hero-poem">{t("menu.poem")}</p>
          <p className="hero-desc">{t("menu.desc")}</p>

          <ul className="hero-features">
            <li>
              <b>{t("menu.feature1Title")}</b>
              <span>{t("menu.feature1Desc")}</span>
            </li>
            <li>
              <b>{t("menu.feature2Title")}</b>
              <span>{t("menu.feature2Desc")}</span>
            </li>
            <li>
              <b>{t("menu.feature3Title")}</b>
              <span>{t("menu.feature3Desc")}</span>
            </li>
          </ul>

          <div className="menu-record">
            {t("menu.best")} <b>{best}</b>
            <span className="sep">|</span>
            {t("menu.recordInfo")}
          </div>

          <div className="level-cards" role="radiogroup" aria-label={t("menu.levelGroupAria")}>
            {LEVEL_META.map((m, i) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={level === i}
                className={`level-card theme-${m.theme} ${level === i ? "is-on" : ""}`}
                onClick={() => setLevel(i)}
                onDoubleClick={() => startRun(i)}
              >
                <span className="level-id">{m.id}</span>
                <span className="level-name">{t(`level.${m.id}`)}</span>
                <span className="level-theme">
                  {t(`theme.${m.theme}`)} · {t(`level.${m.id}.en`)}
                </span>
              </button>
            ))}
          </div>

          <button type="button" className="cta" onClick={() => startRun(Math.min(level, LEVEL_COUNT - 1))}>
            <span className="cta-main">
              {level === 0 ? t("menu.start") : t("menu.ctaFrom", { id: picked.id, name: t(`level.${picked.id}`) })}
            </span>
            <span className="cta-sub">{t("menu.ctaSub", { name: t(`level.${picked.id}.en`).toUpperCase() })}</span>
          </button>
        </section>

        <section className="menu-panel" aria-label={t("menu.panelAria")}>
          <span className="panel-corner tl" />
          <span className="panel-corner tr" />
          <span className="panel-corner bl" />
          <span className="panel-corner br" />
          <header className="panel-head">
            <div>
              <span className="panel-kicker">{t("menu.kicker")}</span>
              <h2>{t("menu.guideTitle")}</h2>
            </div>
            <span className="panel-stamp">{t("menu.stamp")}</span>
          </header>

          <ul className="keys">
            <li>
              <span className="key-group"><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd></span>
              <span>{t("key.move")}</span>
            </li>
            <li>
              <span className="key-group"><kbd>{t("key.space")}</kbd> / <kbd>W</kbd> / <kbd>↑</kbd></span>
              <span>{t("key.jump")}</span>
            </li>
            <li>
              <span className="key-group"><kbd>Shift</kbd> / <kbd>X</kbd></span>
              <span>{t("key.run")}</span>
            </li>
            <li>
              <span className="key-group"><kbd>Esc</kbd> / <kbd>P</kbd></span>
              <span>{t("key.pause")}</span>
            </li>
            <li>
              <span className="key-group"><kbd>M</kbd></span>
              <span>{t("key.mute")}</span>
            </li>
            <li>
              <span className="key-group"><kbd>{t("key.gamepadKbd")}</kbd></span>
              <span>{t("key.gamepad")}</span>
            </li>
          </ul>

          <ol className="panel-rules">
            <li>
              <span>01</span>{t("rule.1")}
            </li>
            <li>
              <span>02</span>{t("rule.2")}
            </li>
            <li>
              <span>03</span>{t("rule.3")}
            </li>
          </ol>
        </section>
      </div>

      <footer className="menu-foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI TRELLIS2</span>
        <span>BLENDER 5.2</span>
        <span>WEB AUDIO</span>
      </footer>
    </div>
  );
}
