/** 对局 HUD：双方手札、行棋状态、棋谱侧栏、操作按钮与移动端底栏。 */
import { useEffect, useMemo, useRef, useState } from "react";
import { moveToEnglish } from "../game/engine.ts";
import { useT } from "../game/i18n.ts";
import { getElapsedMs, HINTS_PER_GAME, useGame, type MoveRecord } from "../game/store.ts";
import {
  capturedCount,
  difficultyName,
  formatTime,
  modeText,
} from "../game/labels.ts";
import {
  BLACK,
  KING,
  RED,
  pieceChar,
  type Difficulty,
  type Mode,
  type Phase,
  type Side,
} from "../game/types.ts";
import { useView } from "../three/CameraRig.tsx";
import { Icon } from "./Icons.tsx";

export interface HudProps {
  onResign: () => void;
  onRestart: () => void;
  onOpenMoves: () => void;
}

function useTicker(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/** 棋谱记法：中文用中文记谱，英文用英文记谱（由落子前局面实时推算） */
function useNotation() {
  const { locale } = useT();
  return (record: MoveRecord) =>
    locale === "en" ? moveToEnglish(record.before.board, record.move) : record.notation;
}

function CapturedChips({ pieces, tint }: { pieces: number[]; tint: "red" | "black" }) {
  const { t } = useT();
  const shown = pieces.slice(-8);
  const extra = pieces.length - shown.length;
  if (!pieces.length) return <span className="captured-empty">{t("hud.capturedEmpty")}</span>;
  return (
    <span className={`captured-chips ${tint}`} aria-label={t("hud.capturedAria", { n: pieces.length })}>
      {shown.map((p, i) => (
        <span key={i} className="cap-chip">
          {pieceChar(p)}
        </span>
      ))}
      {extra > 0 ? <span className="cap-more">+{extra}</span> : null}
    </span>
  );
}

function PlayerCard({
  side,
  mode,
  difficulty,
  playerSide,
  turn,
  phase,
  inCheck,
  captured,
}: {
  side: Side;
  mode: Mode;
  difficulty: Difficulty;
  playerSide: Side;
  turn: Side;
  phase: Phase;
  inCheck: boolean;
  captured: number[];
}) {
  const { t } = useT();
  const active = phase === "playing" && turn === side;
  const thinking = active && mode === "ai" && turn !== playerSide;
  const checked = phase !== "menu" && inCheck && turn === side;

  let role: string;
  let isAi = false;
  if (mode === "ai") {
    if (side === playerSide) {
      role = t("hud.you");
    } else {
      role = difficultyName(difficulty);
      isAi = true;
    }
  } else {
    role = side === RED ? t("hud.player1") : t("hud.player2");
  }

  return (
    <div
      className={[
        "player-card",
        side === RED ? "side-red" : "side-black",
        active ? "is-active" : "",
        checked ? "is-checked" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="player-seal" aria-hidden="true">
        <span>{pieceChar(KING * side)}</span>
      </div>
      <div className="player-body">
        <div className="player-head">
          <span className="player-side">{t(side === RED ? "side.red" : "side.black")}</span>
          <span className={`player-role ${isAi ? "is-ai" : ""}`}>
            <Icon name={isAi ? "cpu" : "user"} size={12} strokeWidth={2} />
            {role}
          </span>
        </div>
        <div className="player-state">
          {thinking ? (
            <span className="thinking">
              {t("hud.thinking")}
              <span className="dots">
                <i />
                <i />
                <i />
              </span>
            </span>
          ) : checked ? (
            <span className="check-word">{t("hud.inCheck")}</span>
          ) : active ? (
            <span className="active-word">{t("hud.toMove")}</span>
          ) : (
            <span className="idle-word">{phase === "over" ? t("hud.over") : t("hud.waiting")}</span>
          )}
          <span className="cap-label">{t("hud.captured", { n: capturedCount(captured) })}</span>
        </div>
        <div className="player-captured">
          <CapturedChips pieces={captured} tint={side === RED ? "black" : "red"} />
        </div>
      </div>
      {active ? <span className="turn-ribbon" aria-hidden="true" /> : null}
    </div>
  );
}

function MoveTable({
  history,
  compact = false,
  scrollRef,
}: {
  history: MoveRecord[];
  compact?: boolean;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const { t } = useT();
  const notation = useNotation();
  const rows = useMemo(() => {
    const out: { n: number; red?: MoveRecord; black?: MoveRecord; redIdx: number; blackIdx: number }[] = [];
    for (let i = 0; i < history.length; i += 2) {
      out.push({ n: i / 2 + 1, red: history[i], black: history[i + 1], redIdx: i, blackIdx: i + 1 });
    }
    return out;
  }, [history]);

  const lastIdx = history.length - 1;

  if (!rows.length) {
    return (
      <div className={`move-empty ${compact ? "compact" : ""}`}>
        <span className="seal-mini">{t("seal.brand")}</span>
        <p>{t("hud.moveEmptyTitle")}</p>
        <small>{t("hud.moveEmptyHint")}</small>
      </div>
    );
  }

  return (
    <div className={`move-table ${compact ? "compact" : ""}`} ref={scrollRef}>
      {rows.map((row) => {
        const redText = row.red ? notation(row.red) : "";
        const blackText = row.black ? notation(row.black) : "";
        return (
          <div key={row.n} className="move-row">
            <span className="move-no">{row.n}</span>
            <span className={`move-cell red ${row.redIdx === lastIdx ? "is-last" : ""}`} title={redText || undefined}>
              {redText}
              {row.red?.gaveCheck ? <em>{t("move.check")}</em> : null}
            </span>
            <span className={`move-cell black ${row.blackIdx === lastIdx ? "is-last" : ""}`} title={blackText || undefined}>
              {blackText}
              {row.black?.gaveCheck ? <em>{t("move.check")}</em> : null}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function GameHud({ onResign, onRestart, onOpenMoves }: HudProps) {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const mode = useGame((s) => s.mode);
  const difficulty = useGame((s) => s.difficulty);
  const playerSide = useGame((s) => s.playerSide);
  const turn = useGame((s) => s.turn);
  const history = useGame((s) => s.history);
  const capturedByRed = useGame((s) => s.capturedByRed);
  const capturedByBlack = useGame((s) => s.capturedByBlack);
  const inCheck = useGame((s) => s.inCheck);
  const aiThinking = useGame((s) => s.aiThinking);
  const hintsLeft = useGame((s) => s.hintsLeft);
  const hintLoading = useGame((s) => s.hintLoading);
  const elapsedMs = useGame((s) => s.elapsedMs);
  const turnStartedAt = useGame((s) => s.turnStartedAt);
  const muted = useGame((s) => s.muted);
  const fx = useGame((s) => s.fx);
  const result = useGame((s) => s.result);
  const undo = useGame((s) => s.undo);
  const requestHint = useGame((s) => s.requestHint);
  const toggleMute = useGame((s) => s.toggleMute);
  const pause = useGame((s) => s.pause);
  const resume = useGame((s) => s.resume);
  const toMenu = useGame((s) => s.toMenu);
  const resetCamera = useView((s) => s.resetCamera);

  const now = useTicker(phase === "playing");
  const elapsed = getElapsedMs({ phase, elapsedMs, turnStartedAt }, now);
  const listRef = useRef<HTMLDivElement>(null);

  // 将军印章 / 锦囊提示气泡（只存事件 id，文案随语言实时切换）
  const [stamp, setStamp] = useState<number | null>(null);
  const [hintToast, setHintToast] = useState<number | null>(null);

  useEffect(() => {
    if (fx.id === 0) return;
    const isMateCheck = inCheck && (fx.kind === "win" || fx.kind === "lose" || fx.kind === "draw");
    if (fx.kind === "check" || isMateCheck) {
      setStamp(fx.id);
      const timer = window.setTimeout(() => setStamp(null), 1500);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.id]);

  useEffect(() => {
    if (fx.kind !== "hint") return;
    setHintToast(fx.id);
    const timer = window.setTimeout(() => setHintToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [fx.id, fx.kind]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [history.length]);

  if (phase === "menu") return null;

  const humanCanAct =
    phase === "playing" && (mode === "local" || (turn === playerSide && !aiThinking));
  const canUndo =
    phase === "playing" &&
    (mode === "local" ? history.length > 0 : history.some((r) => r.side === playerSide));
  const canHint = humanCanAct && hintsLeft > 0 && !hintLoading;

  const turnSideText = t(turn === RED ? "side.red" : "side.black");
  const statusText =
    phase === "paused"
      ? t("hud.statusPaused")
      : phase === "over"
        ? result?.winner === 0
          ? t("hud.statusDraw")
          : t("hud.statusWin", { side: t(result?.winner === RED ? "side.red" : "side.black") })
        : aiThinking
          ? t("hud.statusThinking", { side: turnSideText })
          : t("hud.statusTurn", { side: turnSideText });

  const detailText = mode === "ai" ? difficultyName(difficulty) : t("mode.localSame");

  const utilsBar = (
    <div className="hud-utils">
      <button
        type="button"
        className="util-btn"
        aria-label={muted ? t("hud.unmute") : t("hud.mute")}
        title={`${muted ? t("hud.unmute") : t("hud.mute")} (M)`}
        onClick={toggleMute}
      >
        <Icon name={muted ? "mute" : "sound"} size={18} />
      </button>
      <button
        type="button"
        className="util-btn"
        aria-label={t("hud.resetView")}
        title={`${t("hud.resetView")} (C)`}
        onClick={resetCamera}
      >
        <Icon name="camera" size={18} />
      </button>
      {phase === "over" ? (
        <button type="button" className="util-btn" aria-label={t("hud.home")} title={t("hud.home")} onClick={toMenu}>
          <Icon name="home" size={18} />
        </button>
      ) : (
        <button
          type="button"
          className="util-btn"
          aria-label={phase === "paused" ? t("hud.resume") : t("hud.pause")}
          title={`${phase === "paused" ? t("hud.resume") : t("hud.pause")} (Esc)`}
          onClick={() => (phase === "paused" ? resume() : pause())}
        >
          <Icon name={phase === "paused" ? "play" : "pause"} size={18} />
        </button>
      )}
    </div>
  );

  return (
    <div className="hud">
      {/* ---- 顶部：桌面居中三栏 / 移动端两行 ---- */}
      <div className="hud-top">
        {/* 移动端第一行左侧：品牌 + 状态（桌面端隐藏，由 .top-center 展示） */}
        <div className="mobile-head">
          <div className="brand-mini">
            <span className="brand-seal">{t("seal.brand")}</span>
            <span className="brand-name">{t("brand.title")}</span>
          </div>
          <div className={`turn-pill ${inCheck && phase !== "over" ? "is-check" : ""}`}>
            {aiThinking ? <span className="pulse-dot" /> : null}
            <span>{statusText}</span>
            {inCheck && phase === "playing" ? <b>{t("hud.check")}</b> : null}
          </div>
        </div>

        {utilsBar}

        <div className="hud-users">
          <PlayerCard
            side={RED}
            mode={mode}
            difficulty={difficulty}
            playerSide={playerSide}
            turn={turn}
            phase={phase}
            inCheck={inCheck}
            captured={capturedByRed}
          />
          <div className="top-center">
            <div className="brand-mini">
              <span className="brand-seal">{t("seal.brand")}</span>
              <span className="brand-name">{t("brand.title")}</span>
            </div>
            <div className={`turn-pill ${inCheck && phase !== "over" ? "is-check" : ""}`}>
              {aiThinking ? <span className="pulse-dot" /> : null}
              <span>{statusText}</span>
              {inCheck && phase === "playing" ? <b>{t("hud.check")}</b> : null}
            </div>
          </div>
          <PlayerCard
            side={BLACK}
            mode={mode}
            difficulty={difficulty}
            playerSide={playerSide}
            turn={turn}
            phase={phase}
            inCheck={inCheck}
            captured={capturedByBlack}
          />
        </div>
      </div>

      {/* ---- 右侧棋谱面板（桌面） ---- */}
      <aside className="side-panel" aria-label={t("hud.moveLog")}>
        <div className="panel-corner tl" />
        <div className="panel-corner tr" />
        <div className="panel-corner bl" />
        <div className="panel-corner br" />
        <div className="side-head">
          <div>
            <h3>{t("hud.moveLog")}</h3>
            <span className="side-sub">{t("hud.sideSub", { mode: modeText(mode), detail: detailText })}</span>
          </div>
          <div className="clock" title={t("hud.elapsedTitle")}>
            <span>{formatTime(elapsed)}</span>
            <small>{t("hud.time")}</small>
          </div>
        </div>
        <div className="side-list-wrap">
          <MoveTable history={history} scrollRef={listRef} />
        </div>
        <div className="side-meta">
          <span>{t("hud.moveNo", { n: history.length })}</span>
          <span>{t("hud.hints", { left: hintsLeft, total: HINTS_PER_GAME })}</span>
        </div>
        <div className="side-actions">
          <button type="button" className="act-btn" disabled={!canUndo} onClick={undo}>
            <Icon name="undo" size={18} />
            <span>{t("hud.undo")}</span>
            <kbd>U</kbd>
          </button>
          <button type="button" className="act-btn" disabled={!canHint} onClick={requestHint}>
            <Icon name="bulb" size={18} />
            <span>{hintLoading ? t("hud.hintLoading") : t("hud.hint")}</span>
            <em>{hintsLeft}</em>
          </button>
          <button
            type="button"
            className="act-btn danger"
            disabled={phase !== "playing"}
            onClick={onResign}
          >
            <Icon name="flag" size={18} />
            <span>{t("hud.resign")}</span>
          </button>
          <button type="button" className="act-btn" disabled={phase === "over"} onClick={onRestart}>
            <Icon name="restart" size={18} />
            <span>{t("hud.restart")}</span>
          </button>
        </div>
      </aside>

      {/* ---- 桌面左下角操作提示 ---- */}
      <div className="hud-tip">
        <span>{t("hud.tip")}</span>
      </div>

      {/* ---- 移动端 / 窄屏底栏 ---- */}
      <div className="mobile-dock" role="toolbar" aria-label={t("hud.dockAria")}>
        <button type="button" className="dock-btn" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" size={20} />
          <span>{t("hud.undo")}</span>
        </button>
        <button type="button" className="dock-btn" disabled={!canHint} onClick={requestHint}>
          <span className="dock-badge">{hintsLeft}</span>
          <Icon name="bulb" size={20} />
          <span>{hintLoading ? t("hud.hintLoadingShort") : t("hud.hint")}</span>
        </button>
        <button type="button" className="dock-btn" onClick={onOpenMoves}>
          <Icon name="scroll" size={20} />
          <span>{t("hud.moveLog")}</span>
        </button>
        <button
          type="button"
          className="dock-btn danger"
          disabled={phase !== "playing"}
          onClick={onResign}
        >
          <Icon name="flag" size={20} />
          <span>{t("hud.resign")}</span>
        </button>
        <button type="button" className="dock-btn" disabled={phase === "over"} onClick={onRestart}>
          <Icon name="restart" size={20} />
          <span>{t("hud.restart")}</span>
        </button>
      </div>

      {/* ---- 将军印章 / 锦囊提示 ---- */}
      {stamp ? (
        <div key={stamp} className="check-stamp" aria-live="assertive">
          <span>{t("hud.check")}</span>
        </div>
      ) : null}
      {hintToast ? (
        <div key={hintToast} className="toast hint-toast" role="status">
          <Icon name="spark" size={16} />
          <span>{t("hud.hintToast")}</span>
        </div>
      ) : null}
    </div>
  );
}
