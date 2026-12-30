import { useEffect, useRef, useState } from "react";
import { COMBO_WINDOW, INTERMISSION_TIME, STAGES, comboTier } from "../game/constants";
import { continueNow, requestHint, requestShuffle, setMuted, togglePause } from "../game/session";
import { useGameStore, type Toast } from "../game/store";
import { IconClock, IconHint, IconMute, IconPause, IconShuffle, IconSound, IconSpark } from "./icons";

const STAGE_SEALS = ["壹", "贰", "叁"];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Hud() {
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

  const stage = STAGES[stageIndex] ?? STAGES[0];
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
    <div className="hud" aria-label="游戏状态">
      <div className="hud-row">
        <div className="hud-group">
          <div className="capsule stage-chip">
            <span className="stage-badge">{STAGE_SEALS[stageIndex] ?? "壹"}</span>
            <div className="chip-stack">
              <b>
                {stage.no} · {stage.name}
              </b>
              <small>
                STAGE {stageIndex + 1}/{STAGES.length} · {stage.nameEn}
              </small>
            </div>
          </div>
          <div className="capsule score-chip">
            <div className="chip-stack">
              <small>鉴宝分</small>
              <b className="score-value">{score.toLocaleString("en-US")}</b>
            </div>
            <span className="best-mini">最高 {best.toLocaleString("en-US")}</span>
          </div>
        </div>

        <div className="hud-center">
          <div className={`timer-wrap ${warn ? "warn" : ""}`}>
            <div className="capsule timer-chip">
              <IconClock width={18} height={18} />
              <b>{fmtTime(time)}</b>
              <span>剩余时间</span>
            </div>
            <div className="time-bar" aria-hidden="true">
              <i style={{ width: `${timePct * 100}%` }} />
            </div>
          </div>
          <div className={`combo-wrap ${combo >= 3 ? "hot" : ""} ${tier ? "tier" : ""}`}>
            <div className="combo-line">
              {combo >= 3 ? <IconSpark width={14} height={14} /> : null}
              <span className="combo-label">{tier ? tier.label : "连击"}</span>
              <b className="combo-count">{combo > 0 ? `${combo} 连击` : "5 秒内连续消除可升倍"}</b>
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
              <small>待消除</small>
              <b>
                {remainingPairs}
                <em> / {totalPairs} 对</em>
              </b>
            </div>
          </div>
          <div className="hud-actions">
            <button
              type="button"
              className="hud-btn"
              onClick={() => requestHint()}
              disabled={!canAct || hintsLeft <= 0}
              title="提示一对可消除的珍宝 (H)"
              aria-label={`提示，剩余 ${hintsLeft} 次`}
            >
              <IconHint width={18} height={18} />
              <span className="hud-btn-label">提示</span>
              <i>{hintsLeft}</i>
            </button>
            <button
              type="button"
              className="hud-btn"
              onClick={() => requestShuffle()}
              disabled={!canAct || shufflesLeft <= 0}
              title="重新排布剩余珍宝 (S)"
              aria-label={`重排，剩余 ${shufflesLeft} 次`}
            >
              <IconShuffle width={18} height={18} />
              <span className="hud-btn-label">重排</span>
              <i>{shufflesLeft}</i>
            </button>
            <button
              type="button"
              className="hud-btn round"
              onClick={() => togglePause()}
              disabled={!playing || inIntermission}
              title="暂停 (Esc / P)"
              aria-label="暂停"
            >
              <IconPause width={18} height={18} />
            </button>
            <button
              type="button"
              className="hud-btn round"
              onClick={() => setMuted(!muted)}
              title={muted ? "开启音效 (M)" : "静音 (M)"}
              aria-label={muted ? "开启音效" : "静音"}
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
            <span className="inter-seal">过</span>
            <div>
              <small>
                {cleared.no} · {cleared.nameEn} CLEARED
              </small>
              <h2>
                {cleared.no} · {cleared.name} 鉴宝完成
              </h2>
            </div>
            <div className="inter-bonus">
              <small>过关奖励</small>
              <b>+{info.bonus.toLocaleString("en-US")}</b>
            </div>
          </div>
          <p className="inter-detail">
            剩余 {Math.ceil(info.timeLeft)} 秒 × 10 = +{Math.ceil(info.timeLeft) * 10} · 下一层 500 + 剩余秒数 × 10
          </p>
          <div className="inter-bar" aria-hidden="true">
            <i style={{ width: `${Math.max(0, Math.min(1, 1 - intermission / INTERMISSION_TIME)) * 100}%` }} />
          </div>
          <button type="button" className="inter-next" onClick={() => continueNow()}>
            <span>
              即将开启 {next.no} · {next.name}
            </span>
            <b>{next.cols} × {next.rows} · {next.kinds} 种珍宝 · {next.time} 秒</b>
            <em>Enter / 点击立即前往</em>
          </button>
        </div>
      ) : null}
    </div>
  );
}
