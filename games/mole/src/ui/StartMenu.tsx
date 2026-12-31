/** 开屏菜单：ComfyUI 花园主视觉背景 + 标题 + 地鼠图鉴 + 操作说明。 */
import { useT } from "../game/i18n";
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { TEX } from "../scene/assets";
import { BombIcon, CrownIcon, HelmetIcon, MoleFaceIcon } from "./icons";

export function StartMenu() {
  const { t } = useT();
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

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
            <span className="accent">{t("brand.titleB")}</span>
          </h1>
          <p className="hero-en">{t("brand.heroEn")}</p>
          <p className="hero-poem">{t("menu.poem")}</p>
          <p className="hero-desc">{t("menu.desc")}</p>

          <div className="almanac" aria-label={t("menu.almanacAria")}>
            <div className="almanac-card">
              <MoleFaceIcon className="almanac-ico" />
              <div>
                <b>{t("almanac.mole.name")}</b>
                <span>{t("almanac.mole.desc")}</span>
              </div>
            </div>
            <div className="almanac-card gold">
              <CrownIcon className="almanac-ico" />
              <div>
                <b>{t("almanac.golden.name")}</b>
                <span>{t("almanac.golden.desc")}</span>
              </div>
            </div>
            <div className="almanac-card steel">
              <HelmetIcon className="almanac-ico" />
              <div>
                <b>{t("almanac.helmet.name")}</b>
                <span>{t("almanac.helmet.desc")}</span>
              </div>
            </div>
            <div className="almanac-card bomb">
              <BombIcon className="almanac-ico" />
              <div>
                <b>{t("almanac.bomb.name")}</b>
                <span>{t("almanac.bomb.desc")}</span>
              </div>
            </div>
          </div>

          <div className="menu-record">
            {t("menu.best")} <b>{best}</b>
            <span className="sep">|</span>
            {t("menu.recordInfo")}
          </div>

          <button type="button" className="cta" onClick={() => startRun()}>
            <span className="cta-main">{t("menu.start")}</span>
            <span className="cta-sub">{t("menu.ctaSub")}</span>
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
              <span className="key-group">
                <kbd>{t("key.mouse")}</kbd> / <kbd>{t("key.touch")}</kbd>
              </span>
              <span>{t("key.mouseDesc")}</span>
            </li>
            <li>
              <span className="key-group">
                <kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd> / <kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / <kbd>Z</kbd><kbd>X</kbd><kbd>C</kbd>
              </span>
              <span>{t("key.gridDesc")}</span>
            </li>
            <li>
              <span className="key-group">
                <kbd>{t("key.arrows")}</kbd> + <kbd>{t("key.space")}</kbd>
              </span>
              <span>{t("key.arrowsDesc")}</span>
            </li>
            <li>
              <span className="key-group">
                <kbd>F</kbd> / <kbd>{t("key.rightClick")}</kbd>
              </span>
              <span>{t("key.frenzyDesc")}</span>
            </li>
            <li>
              <span className="key-group">
                <kbd>Esc</kbd> / <kbd>M</kbd>
              </span>
              <span>{t("key.escDesc")}</span>
            </li>
            <li>
              <span className="key-group">
                <kbd>{t("key.gamepadKbd")}</kbd>
              </span>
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
