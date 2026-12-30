/** 对局 HUD：双方手札、行棋状态、棋谱侧栏、操作按钮与移动端底栏。 */
import { useEffect, useMemo, useRef, useState } from "react";
import { getElapsedMs, HINTS_PER_GAME, useGame, type MoveRecord } from "../game/store.ts";
import {
  MODE_TEXT,
  capturedCount,
  difficultyName,
  formatTime,
} from "../game/labels.ts";
import {
  BLACK,
  RED,
  pieceChar,
  sideLabel,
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

function CapturedChips({ pieces, tint }: { pieces: number[]; tint: "red" | "black" }) {
  const shown = pieces.slice(-8);
  const extra = pieces.length - shown.length;
  if (!pieces.length) return <span className="captured-empty">未失一子</span>;
  return (
    <span className={`captured-chips ${tint}`} aria-label={`已吃 ${pieces.length} 子`}>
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
  const active = phase === "playing" && turn === side;
  const thinking = active && mode === "ai" && turn !== playerSide;
  const checked = phase !== "menu" && inCheck && turn === side;

  let role: string;
  let isAi = false;
  if (mode === "ai") {
    if (side === playerSide) {
      role = "你";
    } else {
      role = difficultyName(difficulty);
      isAi = true;
    }
  } else {
    role = side === RED ? "玩家一" : "玩家二";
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
        <span>{side === RED ? "帥" : "將"}</span>
      </div>
      <div className="player-body">
        <div className="player-head">
          <span className="player-side">{sideLabel(side)}</span>
          <span className={`player-role ${isAi ? "is-ai" : ""}`}>
            <Icon name={isAi ? "cpu" : "user"} size={12} strokeWidth={2} />
            {role}
          </span>
        </div>
        <div className="player-state">
          {thinking ? (
            <span className="thinking">
              思考中
              <span className="dots">
                <i />
                <i />
                <i />
              </span>
            </span>
          ) : checked ? (
            <span className="check-word">被将军</span>
          ) : active ? (
            <span className="active-word">行棋中</span>
          ) : (
            <span className="idle-word">{phase === "over" ? "终局" : "静候"}</span>
          )}
          <span className="cap-label">吃子 {capturedCount(captured)}</span>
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
        <span className="seal-mini">弈</span>
        <p>枰间未落一子</p>
        <small>红方先行 · 点击己方棋子开始对弈</small>
      </div>
    );
  }

  return (
    <div className={`move-table ${compact ? "compact" : ""}`} ref={scrollRef}>
      {rows.map((row) => (
        <div key={row.n} className="move-row">
          <span className="move-no">{row.n}</span>
          <span className={`move-cell red ${row.redIdx === lastIdx ? "is-last" : ""}`}>
            {row.red?.notation ?? ""}
            {row.red?.gaveCheck ? <em>将</em> : null}
          </span>
          <span className={`move-cell black ${row.blackIdx === lastIdx ? "is-last" : ""}`}>
            {row.black?.notation ?? ""}
            {row.black?.gaveCheck ? <em>将</em> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function GameHud({ onResign, onRestart, onOpenMoves }: HudProps) {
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

  // 将军印章 / 锦囊提示气泡
  const [stamp, setStamp] = useState<{ id: number; text: string } | null>(null);
  const [hintToast, setHintToast] = useState<{ id: number; text: string } | null>(null);

  useEffect(() => {
    if (fx.id === 0) return;
    const isMateCheck = inCheck && (fx.kind === "win" || fx.kind === "lose" || fx.kind === "draw");
    if (fx.kind === "check" || isMateCheck) {
      setStamp({ id: fx.id, text: "将军" });
      const t = window.setTimeout(() => setStamp(null), 1500);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.id]);

  useEffect(() => {
    if (fx.kind !== "hint") return;
    setHintToast({ id: fx.id, text: "锦囊妙计 · 沿金箭所指落子" });
    const t = window.setTimeout(() => setHintToast(null), 2600);
    return () => window.clearTimeout(t);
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

  const statusText =
    phase === "paused"
      ? "棋局暂歇"
      : phase === "over"
        ? result?.winner === 0
          ? "和棋终局"
          : `${result?.winner === RED ? "红方" : "黑方"}胜`
        : aiThinking
          ? `${sideLabel(turn)}对手落子中`
          : `${sideLabel(turn)}行棋`;

  const utilsBar = (
    <div className="hud-utils">
      <button
        type="button"
        className="util-btn"
        aria-label={muted ? "开启音效" : "静音"}
        title={muted ? "开启音效 (M)" : "静音 (M)"}
        onClick={toggleMute}
      >
        <Icon name={muted ? "mute" : "sound"} size={18} />
      </button>
      <button
        type="button"
        className="util-btn"
        aria-label="重置视角"
        title="重置视角 (C)"
        onClick={resetCamera}
      >
        <Icon name="camera" size={18} />
      </button>
      {phase === "over" ? (
        <button type="button" className="util-btn" aria-label="返回主页" title="返回主页" onClick={toMenu}>
          <Icon name="home" size={18} />
        </button>
      ) : (
        <button
          type="button"
          className="util-btn"
          aria-label={phase === "paused" ? "继续对局" : "暂停"}
          title={phase === "paused" ? "继续对局 (Esc)" : "暂停 (Esc)"}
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
            <span className="brand-seal">弈</span>
            <span className="brand-name">楚河汉界</span>
          </div>
          <div className={`turn-pill ${inCheck && phase !== "over" ? "is-check" : ""}`}>
            {aiThinking ? <span className="pulse-dot" /> : null}
            <span>{statusText}</span>
            {inCheck && phase === "playing" ? <b>将军</b> : null}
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
              <span className="brand-seal">弈</span>
              <span className="brand-name">楚河汉界</span>
            </div>
            <div className={`turn-pill ${inCheck && phase !== "over" ? "is-check" : ""}`}>
              {aiThinking ? <span className="pulse-dot" /> : null}
              <span>{statusText}</span>
              {inCheck && phase === "playing" ? <b>将军</b> : null}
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
      <aside className="side-panel" aria-label="棋谱">
        <div className="panel-corner tl" />
        <div className="panel-corner tr" />
        <div className="panel-corner bl" />
        <div className="panel-corner br" />
        <div className="side-head">
          <div>
            <h3>棋谱</h3>
            <span className="side-sub">
              {MODE_TEXT[mode]} · {mode === "ai" ? difficultyName(difficulty) : "同屏对弈"}
            </span>
          </div>
          <div className="clock" title="对局用时">
            <span>{formatTime(elapsed)}</span>
            <small>用时</small>
          </div>
        </div>
        <div className="side-list-wrap">
          <MoveTable history={history} scrollRef={listRef} />
        </div>
        <div className="side-meta">
          <span>第 {history.length} 手</span>
          <span>锦囊 {hintsLeft}/{HINTS_PER_GAME}</span>
        </div>
        <div className="side-actions">
          <button type="button" className="act-btn" disabled={!canUndo} onClick={undo}>
            <Icon name="undo" size={18} />
            <span>悔棋</span>
            <kbd>U</kbd>
          </button>
          <button type="button" className="act-btn" disabled={!canHint} onClick={requestHint}>
            <Icon name="bulb" size={18} />
            <span>{hintLoading ? "推演中…" : "锦囊"}</span>
            <em>{hintsLeft}</em>
          </button>
          <button
            type="button"
            className="act-btn danger"
            disabled={phase !== "playing"}
            onClick={onResign}
          >
            <Icon name="flag" size={18} />
            <span>认输</span>
          </button>
          <button type="button" className="act-btn" disabled={phase === "over"} onClick={onRestart}>
            <Icon name="restart" size={18} />
            <span>重开</span>
          </button>
        </div>
      </aside>

      {/* ---- 桌面左下角操作提示 ---- */}
      <div className="hud-tip">
        <span>左键落子</span>
        <i />
        <span>右键拖动视角</span>
        <i />
        <span>滚轮缩放</span>
        <i />
        <span>H 锦囊</span>
        <i />
        <span>Esc 暂停</span>
      </div>

      {/* ---- 移动端 / 窄屏底栏 ---- */}
      <div className="mobile-dock" role="toolbar" aria-label="对局操作">
        <button type="button" className="dock-btn" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" size={20} />
          <span>悔棋</span>
        </button>
        <button type="button" className="dock-btn" disabled={!canHint} onClick={requestHint}>
          <span className="dock-badge">{hintsLeft}</span>
          <Icon name="bulb" size={20} />
          <span>{hintLoading ? "推演" : "锦囊"}</span>
        </button>
        <button type="button" className="dock-btn" onClick={onOpenMoves}>
          <Icon name="scroll" size={20} />
          <span>棋谱</span>
        </button>
        <button
          type="button"
          className="dock-btn danger"
          disabled={phase !== "playing"}
          onClick={onResign}
        >
          <Icon name="flag" size={20} />
          <span>认输</span>
        </button>
        <button type="button" className="dock-btn" disabled={phase === "over"} onClick={onRestart}>
          <Icon name="restart" size={20} />
          <span>重开</span>
        </button>
      </div>

      {/* ---- 将军印章 / 锦囊提示 ---- */}
      {stamp ? (
        <div key={stamp.id} className="check-stamp" aria-live="assertive">
          <span>{stamp.text}</span>
        </div>
      ) : null}
      {hintToast ? (
        <div key={hintToast.id} className="toast hint-toast" role="status">
          <Icon name="spark" size={16} />
          <span>{hintToast.text}</span>
        </div>
      ) : null}
    </div>
  );
}
