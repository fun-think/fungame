/** 开屏菜单：茶馆夜景 + 场次选择（三档 AI），Enter 直接开局。 */
import { useEffect, useRef, useState } from "react";
import { asset } from "../asset.ts";
import { useT } from "../game/i18n.ts";
import { DIFFICULTY_META, difficultyInfo, formatNumber, seatName, seatTag, type Difficulty } from "../game/labels.ts";
import { useGame } from "../game/store.ts";
import { Icon } from "./Icons.tsx";

const FRIENDS = [
  { seat: 1 as const, img: "art/avatar_afu.jpg" },
  { seat: 2 as const, img: "art/avatar_xiaocui.jpg" },
  { seat: 0 as const, img: "art/avatar_you.jpg" },
];

export default function StartMenu({ onOpenRules }: { onOpenRules: () => void }) {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const startGame = useGame((s) => s.startGame);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const stats = useGame((s) => s.stats);
  const storeDifficulty = useGame((s) => s.difficulty);
  const [difficulty, setDifficulty] = useState<Difficulty>(storeDifficulty);
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase === "menu") setDifficulty(useGame.getState().difficulty);
  }, [phase]);

  const start = () => {
    startGame({ difficulty });
  };

  useEffect(() => {
    if (phase !== "menu") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat) return;
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement && !el.classList.contains("start-btn")) return;
      e.preventDefault();
      startRef.current?.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase]);

  if (phase !== "menu") return null;

  const hasRecord = stats.games > 0;
  const meta = difficultyInfo(difficulty);

  return (
    <div
      className="menu-screen"
      style={{ backgroundImage: `url(${asset("art/backdrop.jpg")})` }}
      aria-label={t("menu.settingsLabel")}
    >
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-grain" aria-hidden="true" />

      <div className="menu-inner">
        <section className="menu-hero">
          <div className="hero-brand" title={t("brand.subtitle")}>
            <img className="hero-emblem" src={asset("art/emblem.webp")} alt="" draggable={false} />
            <div className="hero-brand-text">
              <div className="hero-eyebrow">
                <span className="eyebrow-line" />
                {t("brand.eyebrow")}
              </div>
              <h1 className="hero-title">
                <span className="title-small">{t("brand.titlePrefix")}</span>
                <span className="title-big">{t("brand.titleMain")}</span>
              </h1>
              <p className="hero-en">{t("brand.heroEn")}</p>
            </div>
          </div>

          <div className="hero-copy">
            <p className="hero-poem">{t("menu.heroPoem")}</p>
            <p className="hero-desc">{t("menu.heroDesc")}</p>
          </div>

          <ul className="hero-features">
            <li>
              <span className="feat-icon red">
                <Icon name="cards" size={18} />
              </span>
              <div>
                <b>{t("menu.feat1Title")}</b>
                <small>{t("menu.feat1Desc")}</small>
              </div>
            </li>
            <li>
              <span className="feat-icon gold">
                <Icon name="bot" size={18} />
              </span>
              <div>
                <b>{t("menu.feat2Title")}</b>
                <small>{t("menu.feat2Desc")}</small>
              </div>
            </li>
            <li>
              <span className="feat-icon jade">
                <Icon name="spark" size={18} />
              </span>
              <div>
                <b>{t("menu.feat3Title")}</b>
                <small>{t("menu.feat3Desc")}</small>
              </div>
            </li>
          </ul>

          <div className="hero-friends" aria-hidden="true">
            {FRIENDS.map((f) => (
              <div className="friend-chip" key={f.seat}>
                <img src={asset(f.img)} alt="" draggable={false} />
                <div>
                  <b>{seatName(f.seat)}</b>
                  <small>{seatTag(f.seat)}</small>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="menu-panel" aria-label={t("menu.settingsLabel")}>
          <span className="panel-corner tl" />
          <span className="panel-corner tr" />
          <span className="panel-corner bl" />
          <span className="panel-corner br" />

          <header className="panel-head">
            <div>
              <span className="panel-kicker">{t("menu.kicker")}</span>
              <h2>{t("menu.chooseRoom")}</h2>
            </div>
            <span className="panel-stamp" aria-hidden="true">
              {t("menu.stamp")}
            </span>
          </header>

          <div className="room-list" role="radiogroup" aria-label={t("menu.roomListLabel")}>
            {DIFFICULTY_META.map((d) => {
              const info = difficultyInfo(d.id);
              const on = difficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`room-card room-${d.id} ${on ? "is-on" : ""}`}
                  onClick={() => setDifficulty(d.id)}
                >
                  <span className="room-pips" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                      <i key={i} className={i < d.pips ? "on" : ""} />
                    ))}
                  </span>
                  <span className="room-main">
                    <span className="room-title">
                      <b>{info.name}</b>
                      <em>{info.tag}</em>
                    </span>
                    <small className="room-desc">{info.desc}</small>
                    <small className="room-hint">
                      {info.room} · {info.hint}
                    </small>
                  </span>
                  <span className="room-radio" aria-hidden="true">
                    <i />
                  </span>
                </button>
              );
            })}
          </div>

          <button ref={startRef} type="button" className="start-btn" onClick={start}>
            <span className="start-btn-glow" aria-hidden="true" />
            <span className="start-btn-main">{t("menu.start")}</span>
            <span className="start-btn-sub">
              {meta.name} · {meta.room}
            </span>
          </button>

          <div className="panel-links">
            <button type="button" className="link-btn" onClick={onOpenRules}>
              <Icon name="help" size={16} />
              {t("menu.rules")}
            </button>
            <button type="button" className="link-btn" onClick={toggleMute} aria-pressed={muted}>
              <Icon name={muted ? "mute" : "sound"} size={16} />
              {muted ? t("menu.soundOff") : t("menu.soundOn")}
            </button>
          </div>

          <footer className="panel-foot">
            {hasRecord ? (
              <div className="record">
                <span>
                  {t("menu.recordWins")} <b>{stats.wins}</b>
                </span>
                <span>
                  {t("menu.recordLosses")} <b>{stats.losses}</b>
                </span>
                <span>
                  {t("menu.recordBestWin")} <b>{formatNumber(stats.bestWin)}</b>
                </span>
                <span>
                  {t("menu.recordStreak")} <b>{stats.streak}</b>
                </span>
              </div>
            ) : (
              <div className="record record-empty">{t("menu.recordEmpty")}</div>
            )}
          </footer>
          <p className="panel-tip">{t("menu.tip")}</p>
        </section>
      </div>

      <div className="menu-footnote">
        <span>{t("menu.footnote")}</span>
        <span className="vertical-poem" aria-hidden="true">
          {t("menu.footnotePoem")}
        </span>
      </div>
    </div>
  );
}
