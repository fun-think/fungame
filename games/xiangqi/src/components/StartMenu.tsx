/** 开屏菜单：全屏月夜山水挂画 + 棋力 / 执子 / 模式选择，点击「开始对弈」进入 3D 棋局。 */
import { useEffect, useState } from "react";
import { asset } from "../asset.ts";
import { useT } from "../game/i18n.ts";
import { DIFFICULTY_META } from "../game/labels.ts";
import { useGame } from "../game/store.ts";
import { RED, BLACK, KING, pieceChar, type Difficulty, type Mode, type Side } from "../game/types.ts";
import { Icon } from "./Icons.tsx";

export default function StartMenu() {
  const { locale, t } = useT();
  const phase = useGame((s) => s.phase);
  const startGame = useGame((s) => s.startGame);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const stats = useGame((s) => s.stats);

  const [mode, setMode] = useState<Mode>("ai");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [side, setSide] = useState<Side>(RED);

  const start = () => {
    startGame({ mode, difficulty, playerSide: mode === "ai" ? side : RED });
  };

  // 从对局返回菜单时，保留上次的选择
  useEffect(() => {
    if (phase !== "menu") return;
    const s = useGame.getState();
    setMode(s.mode);
    setDifficulty(s.difficulty);
    setSide(s.playerSide);
  }, [phase]);

  // Enter 直接开局（焦点在某个选项按钮上时交给按钮自身处理，避免误触）
  useEffect(() => {
    if (phase !== "menu") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat) return;
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement && !el.classList.contains("start-btn")) return;
      e.preventDefault();
      start();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, mode, difficulty, side]);

  if (phase !== "menu") return null;

  const hasRecord = stats.wins + stats.losses + stats.draws > 0;
  const diffName = t(`difficulty.${difficulty}.name`);
  const sideText = side === RED ? t("menu.sideRed") : t("menu.sideBlack");

  return (
    <div
      className="menu-screen"
      style={{ backgroundImage: `url(${asset("art/backdrop.jpg")})` }}
    >
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-grain" aria-hidden="true" />

      <div className="menu-inner">
        <section className="menu-hero">
          <div className="hero-eyebrow">
            <span className="eyebrow-line" />
            <span>{t("brand.subtitle")}</span>
          </div>
          <h1 className="hero-title" aria-label={t("brand.title")}>
            <span>{t("menu.titleA")}</span>
            <span>{t("menu.titleB")}</span>
          </h1>
          <div className="hero-sub">
            <span className="hero-seal" aria-hidden="true">{t("seal.brand")}</span>
            <div>
              <p className="hero-poem">{t("menu.poem")}</p>
              <p className="hero-desc">{t("menu.desc")}</p>
            </div>
          </div>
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
        </section>

        <section className="menu-panel" aria-label={t("menu.panelAria")}>
          <span className="panel-corner tl" />
          <span className="panel-corner tr" />
          <span className="panel-corner bl" />
          <span className="panel-corner br" />

          <header className="panel-head">
            <div>
              <span className="panel-kicker">{t("menu.panelKicker")}</span>
              <h2>{t("menu.panelTitle")}</h2>
            </div>
            {locale === "zh" ? <span className="panel-stamp" aria-hidden="true">{t("seal.stamp")}</span> : null}
          </header>

          <div className="field">
            <div className="field-label">
              <span>{t("menu.modeLabel")}</span>
            </div>
            <div className="mode-grid" role="radiogroup" aria-label={t("menu.modeLabel")}>
              <button
                type="button"
                role="radio"
                aria-checked={mode === "ai"}
                className={`mode-card ${mode === "ai" ? "is-on" : ""}`}
                onClick={() => setMode("ai")}
              >
                <span className="mode-icon">
                  <Icon name="cpu" size={20} />
                </span>
                <span className="mode-text">
                  <b>{t("mode.ai")}</b>
                  <small>{t("menu.modeAiSub")}</small>
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === "local"}
                className={`mode-card ${mode === "local" ? "is-on" : ""}`}
                onClick={() => setMode("local")}
              >
                <span className="mode-icon">
                  <Icon name="user" size={20} />
                </span>
                <span className="mode-text">
                  <b>{t("mode.local")}</b>
                  <small>{t("menu.modeLocalSub")}</small>
                </span>
              </button>
            </div>
          </div>

          {mode === "ai" ? (
            <>
              <div className="field">
                <div className="field-label">
                  <span>{t("menu.diffLabel")}</span>
                  <small>{t(`difficulty.${difficulty}.desc`)}</small>
                </div>
                <div className="diff-grid" role="radiogroup" aria-label={t("menu.diffAria")}>
                  {DIFFICULTY_META.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      role="radio"
                      aria-checked={difficulty === d.id}
                      className={`diff-card ${difficulty === d.id ? "is-on" : ""}`}
                      onClick={() => setDifficulty(d.id)}
                    >
                      <span className="diff-pips" aria-hidden="true">
                        {[0, 1, 2].map((i) => (
                          <i key={i} className={i < d.pips ? "on" : ""} />
                        ))}
                      </span>
                      <b>{t(`difficulty.${d.id}.name`)}</b>
                      <small>{t(`difficulty.${d.id}.tag`)}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <span>{t("menu.sideLabel")}</span>
                  <small>{side === RED ? t("menu.sideAiRed") : t("menu.sideAiBlack")}</small>
                </div>
                <div className="side-grid" role="radiogroup" aria-label={t("menu.sideAria")}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={side === RED}
                    className={`side-card red ${side === RED ? "is-on" : ""}`}
                    onClick={() => setSide(RED)}
                  >
                    <span className="side-seal">{pieceChar(KING)}</span>
                    <span>
                      <b>{t("menu.sideRed")}</b>
                      <small>{t("menu.firstMove")}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={side === BLACK}
                    className={`side-card black ${side === BLACK ? "is-on" : ""}`}
                    onClick={() => setSide(BLACK)}
                  >
                    <span className="side-seal">{pieceChar(-KING)}</span>
                    <span>
                      <b>{t("menu.sideBlack")}</b>
                      <small>{t("menu.secondMove")}</small>
                    </span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="local-note">
              <span className="side-seal red">{pieceChar(KING)}</span>
              <p>
                <b>{t("menu.localRedFirst")}</b>
                <small>{t("menu.localNote")}</small>
              </p>
            </div>
          )}

          <button type="button" className="start-btn" onClick={start}>
            <span className="start-btn-glow" aria-hidden="true" />
            <span className="start-btn-main">{t("menu.start")}</span>
            <span className="start-btn-sub">
              {mode === "ai"
                ? t("menu.startAiSub", { level: diffName, side: sideText })
                : t("menu.startLocalSub")}
            </span>
          </button>

          <footer className="panel-foot">
            <div className="record">
              {hasRecord ? (
                <>
                  <span>
                    {t("menu.wins")} <b>{stats.wins}</b>
                  </span>
                  <span>
                    {t("menu.draws")} <b>{stats.draws}</b>
                  </span>
                  <span>
                    {t("menu.losses")} <b>{stats.losses}</b>
                  </span>
                </>
              ) : (
                <span className="record-empty">{t("menu.recordEmpty")}</span>
              )}
            </div>
            <button
              type="button"
              className="sound-toggle"
              onClick={toggleMute}
              aria-label={muted ? t("menu.unmute") : t("menu.mute")}
            >
              <Icon name={muted ? "mute" : "sound"} size={16} />
              <span>{muted ? t("menu.soundOff") : t("menu.soundOn")}</span>
            </button>
          </footer>
          <p className="panel-tip">{t("menu.tip")}</p>
        </section>
      </div>

      <div className="menu-footnote">
        <span>{t("menu.footnote")}</span>
        {locale === "zh" ? <span className="vertical-poem" aria-hidden="true">{t("menu.verticalPoem")}</span> : null}
      </div>
    </div>
  );
}
