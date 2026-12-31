/** 游戏内 HUD：爱心 / 海星与连击倍率 / 分数与最佳 / 速度档进度 / 暂停与静音 / 中央提示横幅 / 底部操作提示。 */
import { useEffect, useRef, useState } from "react";
import { SPEED_TIERS } from "../game/constants";
import { prefersReducedMotion } from "../game/feel";
import { useT } from "../game/i18n";
import { setMuted, togglePause } from "../game/session";
import { useGameStore, type Phase } from "../game/store";
import { HeartIcon, PauseIcon, SoundOffIcon, SoundOnIcon, StarfishIcon } from "./icons";

function punch(el: HTMLElement | null, scale = 1.18) {
  if (!el || prefersReducedMotion() || typeof el.animate !== "function") return;
  el.animate([{ transform: `scale(${scale})` }, { transform: "scale(1)" }], { duration: 160, easing: "ease-out" });
}

export function Hud() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const distance = useGameStore((s) => s.distance);
  const starfish = useGameStore((s) => s.starfish);
  const hearts = useGameStore((s) => s.hearts);
  const combo = useGameStore((s) => s.combo);
  const mult = useGameStore((s) => s.mult);
  const comboRatio = useGameStore((s) => s.comboRatio);
  const speedTier = useGameStore((s) => s.speedTier);
  const tierProgress = useGameStore((s) => s.tierProgress);
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const callout = useGameStore((s) => s.callout);

  const starsRef = useRef<HTMLDivElement>(null);
  const prevStars = useRef(0);
  const prevHearts = useRef(hearts);
  const prevPhase = useRef<Phase>(phase);
  const [hurt, setHurt] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    setTouch(typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false));
  }, []);

  useEffect(() => {
    if (starfish > prevStars.current) punch(starsRef.current, 1.22);
    prevStars.current = starfish;
  }, [starfish]);

  useEffect(() => {
    if (hearts < prevHearts.current) {
      setHurt(true);
      const t = window.setTimeout(() => setHurt(false), 420);
      prevHearts.current = hearts;
      return () => window.clearTimeout(t);
    }
    prevHearts.current = hearts;
    return undefined;
  }, [hearts]);

  useEffect(() => {
    let timer = 0;
    if (phase === "playing" && prevPhase.current !== "playing" && prevPhase.current !== "paused") {
      setShowHint(true);
      timer = window.setTimeout(() => setShowHint(false), 7500);
    } else if (phase === "menu" || phase === "over") {
      setShowHint(false);
    }
    prevPhase.current = phase;
    return () => window.clearTimeout(timer);
  }, [phase]);

  const hidden = phase === "menu";
  const faded = phase === "over";
  const speedTierName = t(`tier.${speedTier}`);

  return (
    <div className={`hud${hidden ? " hud--hidden" : ""}${faded ? " hud--faded" : ""}${phase === "paused" ? " hud--paused" : ""}`}>
      <div className="hud__tl">
        <div className={`hud__hearts${hurt ? " is-hurt" : ""}`} aria-label={t("hud.heartsAria", { hearts })}>
          {[0, 1, 2].map((i) => (
            <HeartIcon key={i} className={`ico ico--heart${i < hearts ? "" : " is-lost"}`} />
          ))}
        </div>
        <div className="hud__pills">
          <div ref={starsRef} className="pill pill--stars" aria-label={t("hud.starsAria", { starfish })}>
            <StarfishIcon className="ico ico--star" />
            <b>{starfish}</b>
            <span className={`pill__mult${mult > 1 ? " is-hot" : ""}`}>×{mult.toFixed(1)}</span>
          </div>
          {combo >= 2 && phase === "playing" ? (
            <div key={combo} className="pill pill--combo">
              {t("hud.combo")} <b>{combo}</b>
              <i className="pill__bar" style={{ width: `${Math.round(comboRatio * 100)}%` }} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="hud__tier" aria-label={t("hud.tierAria", { name: speedTierName })}>
        <span className="hud__tier-name">{speedTierName}</span>
        <div className="hud__tier-track">
          {SPEED_TIERS.map((tier, i) => (
            <div key={tier.name} className={`tier-seg${i < speedTier ? " is-done" : ""}${i === speedTier ? " is-cur" : ""}`}>
              <span style={{ width: i < speedTier ? "100%" : i === speedTier ? `${Math.round(tierProgress * 100)}%` : "0%" }} />
            </div>
          ))}
        </div>
        <span className="hud__tier-lv">{speedTier + 1}/4</span>
      </div>

      <div className="hud__tr">
        <div className="hud__score">
          <div className="hud__score-value">{score.toLocaleString()}</div>
          <div className="hud__score-meta">{t("hud.scoreMeta", { distance, best: best.score.toLocaleString() })}</div>
        </div>
        <div className="hud__btns">
          {phase === "playing" || phase === "paused" ? (
            <button type="button" className="hud__btn" onClick={() => togglePause()} aria-label={t("a11y.pause")} title={t("a11y.pauseTitle")}>
              <PauseIcon />
            </button>
          ) : null}
          <button
            type="button"
            className="hud__btn"
            onClick={() => setMuted(!muted)}
            aria-label={muted ? t("a11y.soundOn") : t("a11y.mute")}
            title={muted ? t("hud.soundTitle") : t("hud.muteTitle")}
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          </button>
        </div>
      </div>

      {callout && (phase === "playing" || phase === "paused") ? (
        <div key={callout.id} className={`callout callout--${callout.tone}`} role="status">
          <div className="callout__title">{callout.title}</div>
          <div className="callout__sub">{callout.sub}</div>
        </div>
      ) : null}

      <div className={`hud__hint${showHint && phase === "playing" ? " is-visible" : ""}`}>
        {touch ? t("hud.hintTouch") : t("hud.hintKeyboard")}
      </div>
    </div>
  );
}
