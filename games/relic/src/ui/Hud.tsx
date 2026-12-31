import { useEffect, useRef, useState } from "react";
import { COMBO_WINDOW, INTERMISSION_TIME, STAGES, comboTier } from "../game/constants";
import { useT } from "../game/i18n";
import { continueNow, requestHint, requestShuffle, setMuted, togglePause } from "../game/session";
import { useGameStore, type Toast } from "../game/store";
import { IconClock, IconHint, IconMute, IconPause, IconShuffle, IconSound, IconSpark } from "./icons";

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Hud() {
  const { locale, t } = useT();
  const phase = useGameStore((s) => s.phase);
  const stageIndex = useGameStore((s) => s.stageIndex);
  const score = useGameStore((s) => s.score);
  const best = useGameStore((s) => s.best);
  const combo = useGameStore((s) => s.combo);
  const mult = useGameStore((s) => s.mult);
  const comboTimer = useGameStore((s) => s.comboTimer);
  const time = useGameStore((s) => s.time);
  const timeTotal = useGameStore((s) => s.timeTotal);
  const remainingPairs = useGameStore((s) => s.remainingPairs);
  const totalPairs = useGameStore((s) => s.totalPairs);
  const hintsLeft = useGameStore((s) => s.hintsLeft);
  const shufflesLeft = useGameStore((s) => s.shufflesLeft);
  const intermission = useGameStore((s) => s.intermission);
  const intermissionInfo = useGameStore((s) => s.intermissionInfo);
  const muted = useGameStore((s) => s.muted);
  const toast = useGameStore((s) => s.toast);

  const [shownToast, setShownToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!toast) return;
    setShownToast(toast);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setShownToast(null), 1900);
    return () => window.clearTimeout(toastTimer.current);
  }, [toast]);

  if (phase === "menu") return null;

  const playing = phase === "playing";
  const inIntermission = playing && intermission > 0 && !!intermissionInfo;
  const canAct = playing && !inIntermission;
  const tier = comboTier(combo);
  const timePct = Math.max(0, Math.min(1, time / Math.max(1, timeTotal)));
  const comboPct = combo > 0 ? Math.max(0, Math.min(1, comboTimer / COMBO_WINDOW)) : 0;
  const warn = time <= 10 && playing && !inIntermission;
  const info = intermissionInfo;
  const cleared = info ? STAGES[info.stage] : null;
  const next = info ? STAGES[info.stage + 1] : null;

  return (
    <div className="hud" aria-label={t("hud.aria")} data-locale={locale}>
      <div className="hud-row">
        <div className="hud-group">
          <div className="capsule stage-chip">
            <span className="stage-badge">{t(`stage.seal.${stageIndex}`)}</span>
            <div className="chip-stack">
              <b>
                {t("hud.stageTitle", {
                  no: t(`stage.no.${stageIndex}`),
                  name: t(`stage.name.${stageIndex}`),
                })}
              </b>
              <small>
                {t("hud.stageSub", {
                  n: stageIndex + 1,
                  total: STAGES.length,
                  nameEn: t(`stage.nameEn.${stageIndex}`),
                })}
              </small>
            </div>
          </div>
          <div className="capsule score-chip">
            <div className="chip-stack">
              <small>{t("hud.score")}</small>
              <b className="score-value">{score.toLocaleString("en-US")}</b>
            </div>
            <span className="best-mini">{t("hud.best", { best: best.toLocaleString("en-US") })}</span>
          </div>
        </div>

        <div className="hud-center">
          <div className={`timer-wrap ${warn ? "warn" : ""}`}>
            <div className="capsule timer-chip">
              <IconClock width={18} height={18} />
              <b>{fmtTime(time)}</b>
              <span>{t("hud.timeLeft")}</span>
            </div>
            <div className="time-bar" aria-hidden="true">
              <i style={{ width: `${timePct * 100}%` }} />
            </div>
          </div>
          <div className={`combo-wrap ${combo >= 3 ? "hot" : ""} ${tier ? "tier" : ""}`}>
            <div className="combo-line">
              {combo >= 3 ? <IconSpark width={14} height={14} /> : null}
              <span className="combo-label">{tier ? t(tier.labelKey) : t("hud.combo")}</span>
              <b className="combo-count">{combo > 0 ? t("hud.comboCount", { n: combo }) : t("hud.comboHint")}</b>
              <span className="combo-mult">×{mult}</span>
            </div>
            <div className="combo-bar" aria-hidden="true">
              <i style={{ width: `${comboPct * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="hud-group end">
          <div className="capsule pairs-chip">
            <div className="chip-stack">
              <small>{t("hud.pairs")}</small>
              <b>
                {remainingPairs}
                <em>{t("hud.pairsOf", { total: totalPairs })}</em>
              </b>
            </div>
          </div>
          <div className="hud-actions">
            <button
              type="button"
              className="hud-btn"
              onClick={() => requestHint()}
              disabled={!canAct || hintsLeft <= 0}
              title={t("hud.hintTitle")}
              aria-label={t("hud.hintAria", { n: hintsLeft })}
            >
              <IconHint width={18} height={18} />
              <span className="hud-btn-label">{t("hud.hint")}</span>
              <i>{hintsLeft}</i>
            </button>
            <button
              type="button"
              className="hud-btn"
              onClick={() => requestShuffle()}
              disabled={!canAct || shufflesLeft <= 0}
              title={t("hud.shuffleTitle")}
              aria-label={t("hud.shuffleAria", { n: shufflesLeft })}
            >
              <IconShuffle width={18} height={18} />
              <span className="hud-btn-label">{t("hud.shuffle")}</span>
              <i>{shufflesLeft}</i>
            </button>
            <button
              type="button"
              className="hud-btn round"
              onClick={() => togglePause()}
              disabled={!playing || inIntermission}
              title={t("hud.pauseTitle")}
              aria-label={t("hud.pause")}
            >
              <IconPause width={18} height={18} />
            </button>
            <button
              type="button"
              className="hud-btn round"
              onClick={() => setMuted(!muted)}
              title={muted ? t("hud.unmuteTitle") : t("hud.muteTitle")}
              aria-label={muted ? t("hud.unmute") : t("hud.mute")}
            >
              {muted ? <IconMute width={18} height={18} /> : <IconSound width={18} height={18} />}
            </button>
          </div>
        </div>
      </div>

      {shownToast && phase !== "over" ? (
        <div key={shownToast.id} className={`toast ${shownToast.tone}`} role="status">
          {shownToast.text}
        </div>
      ) : null}

      {inIntermission && info && cleared && next ? (
        <div className="intermission" role="status">
          <div className="inter-head">
            <span className="inter-seal">{t("hud.interSeal")}</span>
            <div>
              <small>
                {t("hud.interClearedSub", {
                  n: info.stage + 1,
                  no: t(`stage.no.${info.stage}`),
                  nameEn: t(`stage.nameEn.${info.stage}`),
                })}
              </small>
              <h2>
                {t("hud.interTitle", {
                  no: t(`stage.no.${info.stage}`),
                  name: t(`stage.name.${info.stage}`),
                })}
              </h2>
            </div>
            <div className="inter-bonus">
              <small>{t("hud.interBonus")}</small>
              <b>+{info.bonus.toLocaleString("en-US")}</b>
            </div>
          </div>
          <p className="inter-detail">
            {t("hud.interDetail", { sec: Math.ceil(info.timeLeft), bonus: Math.ceil(info.timeLeft) * 10 })}
          </p>
          <div className="inter-bar" aria-hidden="true">
            <i style={{ width: `${Math.max(0, Math.min(1, 1 - intermission / INTERMISSION_TIME)) * 100}%` }} />
          </div>
          <button type="button" className="inter-next" onClick={() => continueNow()}>
            <span>
              {t("hud.interNext", {
                no: t(`stage.no.${info.stage + 1}`),
                name: t(`stage.name.${info.stage + 1}`),
              })}
            </span>
            <b>
              {t("stage.stats", { cols: next.cols, rows: next.rows, kinds: next.kinds, time: next.time })}
            </b>
            <em>{t("hud.interEnter")}</em>
          </button>
        </div>
      ) : null}
    </div>
  );
}
