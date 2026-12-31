/** 开屏主菜单：ComfyUI 主视觉 + 标题 + 核心玩法亮点 + 操作速查 + 最高分。 */
import { useT } from "../game/i18n";
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { ART } from "../scene/assets";
import { ArrowRightIcon, BurstIcon, SoundIcon } from "./icons";

const FEATURES = [
  { id: "orbit", tone: "teal" },
  { id: "bolt", tone: "gold" },
  { id: "nova", tone: "violet" },
  { id: "meteor", tone: "orange" },
] as const;

export function StartMenu() {
  const { locale, t } = useT();
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${ART.keyart})` }}>
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-fireflies" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} style={{ left: `${8 + ((i * 37) % 84)}%`, top: `${14 + ((i * 53) % 72)}%`, animationDelay: `${(i * 0.7) % 4}s`, animationDuration: `${3.4 + (i % 4) * 0.8}s` }} />
        ))}
      </div>

      <header className="menu-top">
        <div className="brand-chip">
          <span className="brand-dot" />
          <span>{t("menu.brandChip")}</span>
        </div>
        <div className="menu-top-right">
          <div className="best-chip">
            <span className="best-label">{t("menu.bestLabel")}</span>
            <b>{best > 0 ? best.toLocaleString("en-US") : "—"}</b>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMuted(!muted)}
            aria-label={muted ? t("a11y.soundOn") : t("a11y.mute")}
            title={muted ? t("hud.soundTitle") : t("hud.muteTitle")}
          >
            <SoundIcon muted={muted} size={18} />
          </button>
        </div>
      </header>

      <main className="menu-main">
        <section className="menu-hero">
          <div className="hero-kicker">
            <span className="kicker-line" />
            <span>{t("menu.kicker")}</span>
          </div>

          <h1 className={`hero-title${locale === "en" ? " is-en" : ""}`} aria-label={t("brand.title")}>
            <span className="title-cn">{t("brand.title1")}</span>
            <span className="title-cn accent">{t("brand.title2")}</span>
            <span className="title-star" aria-hidden="true">✦</span>
          </h1>
          <p className={`hero-en${locale === "en" ? " is-en" : ""}`}>{t("brand.subtitle")}</p>
          <p className="hero-poem">{t("menu.poem")}</p>
          <p className="hero-desc">{t("menu.desc")}</p>

          <div className="feature-row" aria-label={t("menu.featureAria")}>
            {FEATURES.map((f) => (
              <div key={f.id} className={`feature-chip tone-${f.tone}`}>
                <span className="feature-ico">{t(`upgrade.${f.id}.icon`)}</span>
                <span className="feature-txt">
                  <b>{t(`upgrade.${f.id}.name`)}</b>
                  <small>{t(`menu.feature.${f.id}`)}</small>
                </span>
              </div>
            ))}
          </div>

          <div className="menu-actions">
            <button type="button" className="cta" onClick={() => startRun()}>
              <span className="cta-glow" aria-hidden="true" />
              <span className="cta-main">
                <BurstIcon size={24} />
                {t("menu.start")}
              </span>
              <span className="cta-sub">{t("menu.startSub")}</span>
              <ArrowRightIcon className="cta-arrow" size={22} />
            </button>
            <div className="menu-quickkeys" aria-label={t("menu.quickAria")}>
              <span><kbd>WASD</kbd> {t("menu.quickMove")}</span>
              <span><kbd>{t("menu.quickSpace")}</kbd> {t("menu.quickDash")}</span>
              <span><kbd>E</kbd> {t("menu.quickUlt")}</span>
              <span><kbd>1 2 3</kbd> {t("menu.quickPick")}</span>
              <span><kbd>Esc</kbd> {t("menu.quickPause")}</span>
            </div>
          </div>

          <div className="menu-foes" aria-label={t("menu.foesAria")}>
            <span className="foes-label">{t("menu.foesLabel")}</span>
            <span className="foe-dot violet">{t("enemy.gloop")}</span>
            <span className="foe-dot orange">{t("enemy.spikebug")}</span>
            <span className="foe-dot blue">{t("enemy.gloomstone")}</span>
            <span className="foe-dot magenta">{t("enemy.spitter")}</span>
            <span className="foe-dot boss">{t("menu.bossFoe", { name: t("boss.name") })}</span>
          </div>
        </section>
      </main>

      <footer className="menu-foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI Z-IMAGE → TRELLIS2</span>
        <span>ACE-STEP 1.5</span>
        <span>BLENDER 5.2</span>
      </footer>
    </div>
  );
}
