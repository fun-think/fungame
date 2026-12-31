import type { CSSProperties } from "react";
import { STAGES, RELICS } from "../game/constants";
import { useT } from "../game/i18n";
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { relicThumb } from "../scene/assets";
import { IconHint, IconLink, IconMute, IconSound, IconSpark } from "./icons";

const BASE = import.meta.env.BASE_URL || "/";

export function StartMenu() {
  const { locale, t } = useT();
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

  return (
    <section className="menu" aria-label={t("menu.aria")} data-locale={locale}>
      <div className="menu-bg" style={{ backgroundImage: `url(${BASE}art/backdrop.jpg)` }} aria-hidden="true" />
      <div className="menu-shade" aria-hidden="true" />

      <header className="menu-top">
        <div className="menu-brand">
          <span className="brand-seal">{t("brand.seal")}</span>
          <div>
            <b>{t("brand.title")}</b>
            <small>{t("brand.subtitle")}</small>
          </div>
        </div>
        <button
          type="button"
          className="glass-btn"
          onClick={() => setMuted(!muted)}
          aria-label={muted ? t("menu.soundOffAria") : t("menu.soundOnAria")}
          title={muted ? t("menu.soundOffTitle") : t("menu.soundOnTitle")}
        >
          {muted ? <IconMute /> : <IconSound />}
          <span>{muted ? t("menu.soundOff") : t("menu.soundOn")}</span>
        </button>
      </header>

      <div className="menu-main">
        <div className="menu-hero">
          <p className="eyebrow">
            <IconSpark width={15} height={15} />
            {t("menu.eyebrow")}
          </p>
          <h1 className="logo">
            <span className="logo-cn">{t("brand.title")}</span>
            <span className="logo-en">{t("brand.subtitle")}</span>
          </h1>
          <p className="tagline">
            {t("menu.taglinePre")}
            <b>{t("menu.taglineHi")}</b>
            {t("menu.taglinePost")}
          </p>
          <ul className="rule-row" aria-label={t("menu.rulesAria")}>
            <li>
              <IconLink width={17} height={17} />
              <div>
                <b>{t("menu.rule1Title")}</b>
                <span>{t("menu.rule1Desc")}</span>
              </div>
            </li>
            <li>
              <span className="rule-glyph">≤ 2</span>
              <div>
                <b>{t("menu.rule2Title")}</b>
                <span>{t("menu.rule2Desc")}</span>
              </div>
            </li>
            <li>
              <span className="rule-glyph jade">{t("menu.rule3Glyph")}</span>
              <div>
                <b>{t("menu.rule3Title")}</b>
                <span>{t("menu.rule3Desc")}</span>
              </div>
            </li>
          </ul>
        </div>

        <div className="stage-block">
          <div className="section-label">
            <span>{t("menu.stageLabel")}</span>
            <small>{t("menu.stageLabelSmall")}</small>
          </div>
          <ol className="stage-row">
            {STAGES.map((st, i) => (
              <li key={st.id} className="stage-card">
                <span className="stage-seal">{t(`stage.seal.${i}`)}</span>
                <div className="stage-info">
                  <small>{t(`stage.cardLabel.${i}`)}</small>
                  <b>{t(`stage.name.${i}`)}</b>
                  <span>{t("stage.stats", { cols: st.cols, rows: st.rows, kinds: st.kinds, time: st.time })}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="menu-actions">
          <button type="button" className="cta" onClick={() => startRun()}>
            <span className="cta-main">{t("menu.start")}</span>
            <span className="cta-sub">{t("menu.startSub")}</span>
          </button>
          <div className="best-card">
            <small>{t("menu.bestLabel")}</small>
            <b>{best > 0 ? best.toLocaleString("en-US") : t("menu.bestEmpty")}</b>
            <span>{best > 0 ? t("menu.bestTag") : t("menu.bestEmptyTag")}</span>
          </div>
        </div>

        <p className="menu-hint">
          <IconHint width={14} height={14} />
          {t("menu.hintMouse")} · <kbd>←↑↓→</kbd> {t("menu.hintMove")} <kbd>Enter</kbd> {t("menu.hintSelect")} ·{" "}
          <kbd>H</kbd> {t("menu.hintHint")} · <kbd>S</kbd> {t("menu.hintShuffle")} · <kbd>Esc</kbd> {t("menu.hintPause")} ·{" "}
          <kbd>M</kbd> {t("menu.hintMute")}
        </p>
      </div>

      <aside className="menu-side" aria-label={t("menu.codexAria")}>
        <div className="compendium">
          <div className="compendium-head">
            <b>{t("menu.codexTitle")}</b>
            <span>{t("menu.codexSub")}</span>
          </div>
          <div className="compendium-grid">
            {RELICS.map((r, i) => (
              <div key={r.id} className="relic-card" style={{ "--accent": r.color } as CSSProperties}>
                <div className="relic-thumb">
                  <img src={relicThumb(r.id)} alt={t(`relic.${r.id}`)} draggable={false} />
                </div>
                <div className="relic-meta">
                  <b>{t(`relic.${r.id}`)}</b>
                  <small>{t(`relic.${r.id}.sub`)}</small>
                </div>
                {i >= 8 ? <i className="relic-new">{t("menu.relicNew")}</i> : null}
              </div>
            ))}
          </div>
          <p className="compendium-foot">{t("menu.codexFoot")}</p>
        </div>
      </aside>
    </section>
  );
}
