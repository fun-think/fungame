/** 弹层：加载帷幕、暂停、终局结算、确认对话框、移动端棋谱抽屉。 */
import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import {
  capturedCount,
  difficultyName,
  formatDurationZh,
  formatTime,
  MODE_TEXT,
  REASON_TEXT,
} from "../game/labels.ts";
import { getElapsedMs, useGame } from "../game/store.ts";
import { RED, sideLabel } from "../game/types.ts";
import { useView } from "../three/CameraRig.tsx";
import { Icon } from "./Icons.tsx";

/* ---------------- 加载帷幕 ---------------- */

export function LoadingVeil() {
  const { active, progress } = useProgress();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!active && progress >= 100) {
      const t = window.setTimeout(() => setHidden(true), 520);
      return () => window.clearTimeout(t);
    }
    setHidden(false);
  }, [active, progress]);

  if (hidden) return null;
  const done = !active && progress >= 100;
  return (
    <div className={`loading-veil ${done ? "is-done" : ""}`} aria-live="polite">
      <div className="loading-card">
        <span className="loading-seal">弈</span>
        <p className="loading-title">正在布阵</p>
        <p className="loading-sub">点亮灯笼 · 拂拭棋盘 · 陈列棋子</p>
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
        aria-label="棋局暂停"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <span className="modal-kicker">暂歇</span>
        <h2>棋局暂歇</h2>
        <p className="modal-lead">茶尚温，局未冷。想好了再落子也不迟。</p>
        <div className="pause-facts">
          <span>{MODE_TEXT[mode]}</span>
          <i />
          <span>{mode === "ai" ? difficultyName(difficulty) : "同屏对弈"}</span>
          <i />
          <span>已行 {history.length} 手</span>
          <i />
          <span>用时 {formatTime(elapsedMs)}</span>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={resume} autoFocus>
            <Icon name="play" size={16} />
            继续对弈
          </button>
          <button type="button" className="btn" onClick={restart}>
            <Icon name="restart" size={16} />
            重新开局
          </button>
          <button type="button" className="btn" onClick={toMenu}>
            <Icon name="home" size={16} />
            返回开屏
          </button>
        </div>
        <div className="pause-toggles">
          <button type="button" onClick={toggleMute}>
            <Icon name={muted ? "mute" : "sound"} size={15} />
            {muted ? "音效已关" : "音效开启"}
          </button>
          <button type="button" onClick={resetCamera}>
            <Icon name="camera" size={15} />
            重置视角
          </button>
        </div>
        <p className="modal-tip">Esc 返回棋局 · 按右键拖动可绕棋盘观察</p>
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

  let seal: string;
  let title: string;
  let lead: string;
  if (isDraw) {
    seal = "和";
    title = "握手言和";
    lead = `${REASON_TEXT[reason]}，棋逢对手，各留一分敬意。`;
  } else if (mode === "local") {
    seal = winner === RED ? "帥" : "將";
    title = `${sideLabel(winner)}胜`;
    lead = `玩家${winner === RED ? "一" : "二"}执${winner === RED ? "红" : "黑"}取胜 · ${REASON_TEXT[reason]}`;
  } else if (playerWon) {
    seal = "胜";
    title = "你赢了";
    lead = `你执${winner === RED ? "红" : "黑"}击败了「${difficultyName(difficulty)}」· ${REASON_TEXT[reason]}`;
  } else {
    seal = "负";
    title = "惜败";
    lead = `「${difficultyName(difficulty)}」执${winner === RED ? "红" : "黑"}取胜 · ${REASON_TEXT[reason]}`;
  }

  return (
    <div className="modal-backdrop">
      <div className={`modal over-modal outcome-${outcome}`} role="dialog" aria-modal="true" aria-label="对局结算">
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <div className="over-head">
          <div className={`over-seal ${winner === RED ? "red" : ""}`}>
            <span>{seal}</span>
          </div>
          <div className="over-title-wrap">
            <span className="modal-kicker">{MODE_TEXT[mode]} · 终局</span>
            <h2>{title}</h2>
            <p className="modal-lead">{lead}</p>
          </div>
        </div>

        <div className="over-stats">
          <div className="stat">
            <span>手数</span>
            <b>{history.length}</b>
            <small>手</small>
          </div>
          <div className="stat">
            <span>用时</span>
            <b>{formatTime(elapsed)}</b>
            <small>{formatDurationZh(elapsed)}</small>
          </div>
          <div className="stat">
            <span>吃子</span>
            <b>
              {capturedCount(capturedByRed)}
              <em> : </em>
              {capturedCount(capturedByBlack)}
            </b>
            <small>红 : 黑</small>
          </div>
          <div className="stat">
            <span>对手</span>
            <b className="stat-text">{mode === "ai" ? difficultyName(difficulty) : "同屏双人"}</b>
            <small>{mode === "ai" ? `你执${playerSide === RED ? "红" : "黑"}` : "红方先行"}</small>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={onRestart} autoFocus>
            <Icon name="restart" size={16} />
            再来一局
          </button>
          <button type="button" className="btn" onClick={onDismiss}>
            查看棋盘
          </button>
          <button type="button" className="btn" onClick={onMenu}>
            <Icon name="home" size={16} />
            返回开屏
          </button>
        </div>
        <p className="modal-tip">按 Enter 再来一局 · Esc 收起结算查看棋盘</p>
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
        aria-label={resign ? "确认认输" : "确认重新开局"}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <div className="confirm-mark">
          <Icon name={resign ? "flag" : "restart"} size={22} />
        </div>
        <h2>{resign ? "确认认输？" : "重新开局？"}</h2>
        <p className="modal-lead">
          {resign
            ? "认输将直接判定本局告负，棋谱与用时不再保留。"
            : "当前棋局与棋谱将被清空，双方回到初始阵型重新对弈。"}
        </p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onCancel}>
            再想想
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${resign ? "danger" : "primary"}`}
            onClick={onConfirm}
          >
            {resign ? "确认认输" : "重新开局"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 移动端棋谱抽屉 ---------------- */

export function MoveSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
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

  const rows: { n: number; red?: string; black?: string; redCheck?: boolean; blackCheck?: boolean; redLast?: boolean; blackLast?: boolean }[] = [];
  for (let i = 0; i < history.length; i += 2) {
    rows.push({
      n: i / 2 + 1,
      red: history[i]?.notation,
      black: history[i + 1]?.notation,
      redCheck: history[i]?.gaveCheck,
      blackCheck: history[i + 1]?.gaveCheck,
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
        aria-label="棋谱"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h3>棋谱</h3>
            <span>
              {MODE_TEXT[mode]} · {mode === "ai" ? difficultyName(difficulty) : "同屏对弈"} · 第 {history.length} 手
            </span>
          </div>
          <div className="sheet-right">
            <div className="clock">
              <span>{formatTime(elapsed)}</span>
              <small>用时</small>
            </div>
            <button type="button" className="util-btn" aria-label="关闭棋谱" onClick={onClose}>
              <Icon name="close" size={18} />
            </button>
          </div>
        </header>
        <div className="sheet-meta">
          <span>锦囊剩余 {hintsLeft} 次</span>
          <span>{rows.length ? `共 ${rows.length} 回合` : "尚未落子"}</span>
        </div>
        <div className="sheet-body" ref={listRef}>
          {rows.length === 0 ? (
            <div className="move-empty compact">
              <span className="seal-mini">弈</span>
              <p>枰间未落一子</p>
              <small>点击己方棋子，再点金色落点即可行棋</small>
            </div>
          ) : (
            <div className="move-table compact">
              {rows.map((row) => (
                <div key={row.n} className="move-row">
                  <span className="move-no">{row.n}</span>
                  <span className={`move-cell red ${row.redLast ? "is-last" : ""}`}>
                    {row.red ?? ""}
                    {row.redCheck ? <em>将</em> : null}
                  </span>
                  <span className={`move-cell black ${row.blackLast ? "is-last" : ""}`}>
                    {row.black ?? ""}
                    {row.blackCheck ? <em>将</em> : null}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
