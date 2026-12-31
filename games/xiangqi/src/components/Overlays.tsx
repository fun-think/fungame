/** 弹层：加载帷幕、暂停、终局结算、确认对话框、移动端棋谱抽屉。 */
import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { moveToEnglish } from "../game/engine.ts";
import { useT } from "../game/i18n.ts";
import {
  capturedCount,
  difficultyName,
  formatDuration,
  formatTime,
  modeText,
  reasonText,
} from "../game/labels.ts";
import { getElapsedMs, useGame, type MoveRecord } from "../game/store.ts";
import { KING, RED, pieceChar, type Side } from "../game/types.ts";
import { useView } from "../three/CameraRig.tsx";
import { Icon } from "./Icons.tsx";

/* ---------------- 加载帷幕 ---------------- */

export function LoadingVeil() {
  const { t } = useT();
  const { active, progress } = useProgress();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!active && progress >= 100) {
      const timer = window.setTimeout(() => setHidden(true), 520);
      return () => window.clearTimeout(timer);
    }
    setHidden(false);
  }, [active, progress]);

  if (hidden) return null;
  const done = !active && progress >= 100;
  return (
    <div className={`loading-veil ${done ? "is-done" : ""}`} aria-live="polite">
      <div className="loading-card">
        <span className="loading-seal">{t("seal.brand")}</span>
        <p className="loading-title">{t("loading.title")}</p>
        <p className="loading-sub">{t("loading.sub")}</p>
        <div className="loading-bar">
          <i style={{ width: `${Math.max(6, Math.round(progress))}%` }} />
        </div>
        <span className="loading-num">{Math.round(progress)}%</span>
      </div>
    </div>
  );
}

/* ---------------- 暂停 ---------------- */

export function PauseOverlay() {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const mode = useGame((s) => s.mode);
  const difficulty = useGame((s) => s.difficulty);
  const history = useGame((s) => s.history);
  const elapsedMs = useGame((s) => s.elapsedMs);
  const muted = useGame((s) => s.muted);
  const resume = useGame((s) => s.resume);
  const restart = useGame((s) => s.restart);
  const toMenu = useGame((s) => s.toMenu);
  const toggleMute = useGame((s) => s.toggleMute);
  const resetCamera = useView((s) => s.resetCamera);

  if (phase !== "paused") return null;

  return (
    <div className="modal-backdrop" onPointerDown={resume}>
      <div
        className="modal pause-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("pause.aria")}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <span className="modal-kicker">{t("pause.kicker")}</span>
        <h2>{t("pause.title")}</h2>
        <p className="modal-lead">{t("pause.lead")}</p>
        <div className="pause-facts">
          <span>{modeText(mode)}</span>
          <i />
          <span>{mode === "ai" ? difficultyName(difficulty) : t("mode.localSame")}</span>
          <i />
          <span>{t("pause.moves", { n: history.length })}</span>
          <i />
          <span>{t("pause.time", { time: formatTime(elapsedMs) })}</span>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={resume} autoFocus>
            <Icon name="play" size={16} />
            {t("pause.resume")}
          </button>
          <button type="button" className="btn" onClick={restart}>
            <Icon name="restart" size={16} />
            {t("pause.restart")}
          </button>
          <button type="button" className="btn" onClick={toMenu}>
            <Icon name="home" size={16} />
            {t("pause.menu")}
          </button>
        </div>
        <div className="pause-toggles">
          <button type="button" onClick={toggleMute}>
            <Icon name={muted ? "mute" : "sound"} size={15} />
            {muted ? t("pause.soundOff") : t("pause.soundOn")}
          </button>
          <button type="button" onClick={resetCamera}>
            <Icon name="camera" size={15} />
            {t("pause.resetView")}
          </button>
        </div>
        <p className="modal-tip">{t("pause.tip")}</p>
      </div>
    </div>
  );
}

/* ---------------- 终局结算 ---------------- */

export function GameOverOverlay({
  open,
  onDismiss,
  onRestart,
  onMenu,
}: {
  open: boolean;
  onDismiss: () => void;
  onRestart: () => void;
  onMenu: () => void;
}) {
  const { locale, t } = useT();
  const phase = useGame((s) => s.phase);
  const mode = useGame((s) => s.mode);
  const difficulty = useGame((s) => s.difficulty);
  const playerSide = useGame((s) => s.playerSide);
  const result = useGame((s) => s.result);
  const history = useGame((s) => s.history);
  const elapsedMs = useGame((s) => s.elapsedMs);
  const turnStartedAt = useGame((s) => s.turnStartedAt);
  const capturedByRed = useGame((s) => s.capturedByRed);
  const capturedByBlack = useGame((s) => s.capturedByBlack);

  if (phase !== "over" || !result || !open) return null;

  const { winner, reason } = result;
  const isDraw = winner === 0;
  const playerWon = !isDraw && winner === playerSide;
  const outcome = isDraw ? "draw" : mode === "local" ? "local" : playerWon ? "win" : "lose";
  const elapsed = getElapsedMs({ phase, elapsedMs, turnStartedAt });
  const levelName = difficultyName(difficulty);
  const reasonLabel = reasonText(reason);
  const sideShort = (side: Side) => t(side === RED ? "side.redShort" : "side.blackShort");

  let seal: string;
  let title: string;
  let lead: string;
  if (winner === 0) {
    seal = t("result.drawSeal");
    title = t("result.titleDraw");
    lead = t("result.leadDraw", { reason: reasonLabel });
  } else if (mode === "local") {
    seal = pieceChar(KING * winner);
    title = winner === RED ? t("result.titleRed") : t("result.titleBlack");
    lead = t("result.leadLocal", {
      player: t(winner === RED ? "result.playerOne" : "result.playerTwo"),
      side: sideShort(winner),
      reason: reasonLabel,
    });
  } else if (playerWon) {
    seal = t("result.winSeal");
    title = t("result.titleWin");
    lead = t("result.leadWin", { side: sideShort(winner), level: levelName, reason: reasonLabel });
  } else {
    seal = t("result.loseSeal");
    title = t("result.titleLose");
    lead = t("result.leadLose", { level: levelName, side: sideShort(winner), reason: reasonLabel });
  }

  // 英文模式下「和 / 胜 / 负」用单词印章，需要缩小字号；本地双人仍用帥/將棋子字
  const wordSeal = locale === "en" && (isDraw || mode !== "local");

  return (
    <div className="modal-backdrop">
      <div className={`modal over-modal outcome-${outcome}`} role="dialog" aria-modal="true" aria-label={t("result.aria")}>
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <div className="over-head">
          <div className={`over-seal ${winner === RED ? "red" : ""}${wordSeal ? " is-word" : ""}`}>
            <span>{seal}</span>
          </div>
          <div className="over-title-wrap">
            <span className="modal-kicker">{t("result.kicker", { mode: modeText(mode) })}</span>
            <h2>{title}</h2>
            <p className="modal-lead">{lead}</p>
          </div>
        </div>

        <div className="over-stats">
          <div className="stat">
            <span>{t("result.moves")}</span>
            <b>{history.length}</b>
            <small>{t("result.movesUnit")}</small>
          </div>
          <div className="stat">
            <span>{t("result.time")}</span>
            <b>{formatTime(elapsed)}</b>
            <small>{formatDuration(elapsed)}</small>
          </div>
          <div className="stat">
            <span>{t("result.captures")}</span>
            <b>
              {capturedCount(capturedByRed)}
              <em> : </em>
              {capturedCount(capturedByBlack)}
            </b>
            <small>{t("result.capturesSub")}</small>
          </div>
          <div className="stat">
            <span>{t("result.opponent")}</span>
            <b className="stat-text">{mode === "ai" ? levelName : t("mode.localTwo")}</b>
            <small>
              {mode === "ai"
                ? playerSide === RED
                  ? t("result.youPlayRed")
                  : t("result.youPlayBlack")
                : t("result.redFirst")}
            </small>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={onRestart} autoFocus>
            <Icon name="restart" size={16} />
            {t("result.again")}
          </button>
          <button type="button" className="btn" onClick={onDismiss}>
            {t("result.viewBoard")}
          </button>
          <button type="button" className="btn" onClick={onMenu}>
            <Icon name="home" size={16} />
            {t("result.menu")}
          </button>
        </div>
        <p className="modal-tip">{t("result.tip")}</p>
      </div>
    </div>
  );
}

/* ---------------- 确认弹窗（认输 / 重开） ---------------- */

export function ConfirmDialog({
  open,
  kind,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  kind: "resign" | "restart";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useT();
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) confirmRef.current?.focus();
  }, [open]);
  if (!open) return null;
  const resign = kind === "resign";
  return (
    <div className="modal-backdrop" onPointerDown={onCancel}>
      <div
        className="modal confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-label={resign ? t("confirm.resignAria") : t("confirm.restartAria")}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <div className="confirm-mark">
          <Icon name={resign ? "flag" : "restart"} size={22} />
        </div>
        <h2>{resign ? t("confirm.resignTitle") : t("confirm.restartTitle")}</h2>
        <p className="modal-lead">
          {resign ? t("confirm.resignDesc") : t("confirm.restartDesc")}
        </p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onCancel}>
            {t("confirm.cancel")}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${resign ? "danger" : "primary"}`}
            onClick={onConfirm}
          >
            {resign ? t("confirm.resign") : t("confirm.restart")}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 移动端棋谱抽屉 ---------------- */

export function MoveSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { locale, t } = useT();
  const history = useGame((s) => s.history);
  const mode = useGame((s) => s.mode);
  const difficulty = useGame((s) => s.difficulty);
  const phase = useGame((s) => s.phase);
  const elapsedMs = useGame((s) => s.elapsedMs);
  const turnStartedAt = useGame((s) => s.turnStartedAt);
  const hintsLeft = useGame((s) => s.hintsLeft);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [open, history.length]);

  if (!open) return null;
  const elapsed = getElapsedMs({ phase, elapsedMs, turnStartedAt });
  const notationOf = (record?: MoveRecord) =>
    !record ? "" : locale === "en" ? moveToEnglish(record.before.board, record.move) : record.notation;

  const rows: {
    n: number;
    red?: MoveRecord;
    black?: MoveRecord;
    redLast?: boolean;
    blackLast?: boolean;
  }[] = [];
  for (let i = 0; i < history.length; i += 2) {
    rows.push({
      n: i / 2 + 1,
      red: history[i],
      black: history[i + 1],
      redLast: i === history.length - 1,
      blackLast: i + 1 === history.length - 1,
    });
  }

  return (
    <div className="sheet-backdrop" onPointerDown={onClose}>
      <div
        className="move-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t("sheet.aria")}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h3>{t("sheet.title")}</h3>
            <span>
              {t("sheet.sub", {
                mode: modeText(mode),
                detail: mode === "ai" ? difficultyName(difficulty) : t("mode.localSame"),
                n: history.length,
              })}
            </span>
          </div>
          <div className="sheet-right">
            <div className="clock">
              <span>{formatTime(elapsed)}</span>
              <small>{t("sheet.time")}</small>
            </div>
            <button type="button" className="util-btn" aria-label={t("sheet.closeAria")} onClick={onClose}>
              <Icon name="close" size={18} />
            </button>
          </div>
        </header>
        <div className="sheet-meta">
          <span>{t("sheet.hintsLeft", { n: hintsLeft })}</span>
          <span>{rows.length ? t("sheet.turns", { n: rows.length }) : t("sheet.noMoves")}</span>
        </div>
        <div className="sheet-body" ref={listRef}>
          {rows.length === 0 ? (
            <div className="move-empty compact">
              <span className="seal-mini">{t("seal.brand")}</span>
              <p>{t("hud.moveEmptyTitle")}</p>
              <small>{t("hud.moveEmptySheetHint")}</small>
            </div>
          ) : (
            <div className="move-table compact">
              {rows.map((row) => {
                const redText = notationOf(row.red);
                const blackText = notationOf(row.black);
                return (
                  <div key={row.n} className="move-row">
                    <span className="move-no">{row.n}</span>
                    <span className={`move-cell red ${row.redLast ? "is-last" : ""}`} title={redText || undefined}>
                      {redText}
                      {row.red?.gaveCheck ? <em>{t("move.check")}</em> : null}
                    </span>
                    <span className={`move-cell black ${row.blackLast ? "is-last" : ""}`} title={blackText || undefined}>
                      {blackText}
                      {row.black?.gaveCheck ? <em>{t("move.check")}</em> : null}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
