/** 开屏菜单：ComfyUI 水上乐园主视觉 + 标题 + 障碍图鉴 + 操作指南 + 最高纪录。 */
import { useT } from "../game/i18n";
import { setMuted, startRun, unlockAudio } from "../game/session";
import { useGameStore } from "../game/store";
import { TEX } from "../scene/assets";
import {
  BarricadeIcon,
  BrandMark,
  BuoyIcon,
  DuckIcon,
  RingIcon,
  SoundOffIcon,
  SoundOnIcon,
  StarfishIcon,
  TrophyIcon,
} from "./icons";

export function StartMenu() {
  const { locale, t } = useT();
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

  const start = () => {
    unlockAudio();
    startRun();
  };

  return (
    <div className="menu" style={{ backgroundImage: `url(${TEX.backdrop})` }}>
      <div className="menu__wash" aria-hidden="true" />
      <div className="menu__sparkles" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      <header className="menu__top">
        <div className="brand">
          <BrandMark className="brand__mark" />
          <div>
            <p className="brand__eyebrow">{t("brand.eyebrow")}</p>
            <p className="brand__sub">{t("brand.subtitle")}</p>
          </div>
        </div>
        <button
          type="button"
          className="icon-pill"
          onClick={() => setMuted(!muted)}
          aria-label={muted ? t("a11y.soundOn") : t("a11y.mute")}
        >
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          <span>{muted ? t("menu.muted") : t("menu.sound")}</span>
        </button>
      </header>

      <main className="menu__main">
        <section className="hero">
          <p className="hero__kicker">
            <span className="hero__dot" />
            {t("hero.kicker")}
          </p>
          <h1 className={`hero__title${locale === "en" ? " is-en" : ""}`}>
            <span>{t("brand.title1")}</span>
            <em>{t("brand.title2")}</em>
          </h1>
          <p className={`hero__en${locale === "en" ? " is-en" : ""}`}>{t("hero.en")}</p>
          <p className="hero__tagline">{t("hero.tagline")}</p>
          <p className="hero__desc">{t("hero.desc")}</p>

          <div className="hazards" aria-label={t("hazards.aria")}>
            <div className="hazard">
              <BuoyIcon />
              <div>
                <b>{t("hazard.buoy.name")}</b>
                <span>{t("hazard.buoy.desc")}</span>
              </div>
            </div>
            <div className="hazard">
              <RingIcon />
              <div>
                <b>{t("hazard.ring.name")}</b>
                <span>{t("hazard.ring.desc")}</span>
              </div>
            </div>
            <div className="hazard">
              <BarricadeIcon />
              <div>
                <b>{t("hazard.barricade.name")}</b>
                <span>{t("hazard.barricade.desc")}</span>
              </div>
            </div>
            <div className="hazard hazard--gold">
              <StarfishIcon />
              <div>
                <b>{t("hazard.starfish.name")}</b>
                <span>{t("hazard.starfish.desc")}</span>
              </div>
            </div>
            <div className="hazard hazard--gold">
              <DuckIcon />
              <div>
                <b>{t("hazard.duck.name")}</b>
                <span>{t("hazard.duck.desc")}</span>
              </div>
            </div>
          </div>

          <div className="menu__cta-row">
            <button type="button" className="cta" onClick={start}>
              <span className="cta__main">{t("menu.start")}</span>
              <span className="cta__sub">{t("menu.startSub")}</span>
            </button>
            <div className="record">
              <span className="record__label">
                <TrophyIcon /> {t("menu.best")}
              </span>
              <b className="record__score">{best.score.toLocaleString()}</b>
              <span className="record__sub">
                {t("menu.bestSub", { distance: best.distance, combo: best.maxCombo })}
              </span>
            </div>
          </div>
        </section>

        <aside className="guide glass" aria-label={t("guide.aria")}>
          <header className="guide__head">
            <div>
              <span className="guide__kicker">{t("guide.kicker")}</span>
              <h2>{t("guide.title")}</h2>
            </div>
            <span className="guide__stamp">{t("guide.stamp")}</span>
          </header>
          <ul className="keys">
            <li>
              <span className="keys__k">
                <kbd>←</kbd>
                <kbd>→</kbd>
                <i>/</i>
                <kbd>A</kbd>
                <kbd>D</kbd>
              </span>
              <span>{t("guide.keysLane")}</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>{t("guide.keySpace")}</kbd>
                <i>/</i>
                <kbd>↑</kbd>
                <kbd>W</kbd>
              </span>
              <span>{t("guide.keysJump")}</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>{t("guide.keyTouch")}</kbd>
              </span>
              <span>{t("guide.keysTouch")}</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>{t("guide.keyMouse")}</kbd>
              </span>
              <span>{t("guide.keysMouse")}</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>Esc</kbd>
                <kbd>M</kbd>
              </span>
              <span>{t("guide.keysSystem")}</span>
            </li>
          </ul>
          <ol className="rules">
            <li>
              <span>01</span>
              {t("guide.rule1")}
            </li>
            <li>
              <span>02</span>
              {t("guide.rule2")}
            </li>
            <li>
              <span>03</span>
              {t("guide.rule3")}
            </li>
          </ol>
        </aside>
      </main>

      <footer className="menu__foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI Z-IMAGE · TRELLIS2</span>
        <span>BLENDER 5.2</span>
        <span>WEB AUDIO</span>
      </footer>
    </div>
  );
}
