/** 游戏状态机（zustand）：离散局面 + 历史快照 + AI 调度 + 音效/BGM 场景切换。 */
import { create } from "zustand";
import { findBestMove } from "./ai.ts";
import { aiClient } from "./aiClient.ts";
import { audio, type AudioScene, type SfxName } from "./audio.ts";
import { applyMove, createInitialBoard, getStatus, moveToChinese, positionKey } from "./engine.ts";
import {
  BLACK,
  RED,
  SOLDIER,
  sideOf,
  typeOf,
  type Difficulty,
  type EndReason,
  type Mode,
  type Move,
  type Phase,
  type Side,
} from "./types.ts";

export interface PlayerStats {
  wins: number;
  losses: number;
  draws: number;
}

export interface GameResult {
  winner: Side | 0;
  reason: EndReason;
}

export interface Snapshot {
  board: Int8Array;
  turn: Side;
  capturedByRed: number[];
  capturedByBlack: number[];
  noProgress: number;
  moveCount: number;
  repetition: Record<string, number>;
  elapsedMs: number;
}

export interface MoveRecord {
  /** 1 起始的手数 */
  ply: number;
  side: Side;
  move: Move;
  notation: string;
  gaveCheck: boolean;
  captured: number;
  before: Snapshot;
}

export type FxKind =
  | "start"
  | "select"
  | "move"
  | "capture"
  | "check"
  | "hint"
  | "undo"
  | "invalid"
  | "win"
  | "lose"
  | "draw";

export interface FxEvent {
  id: number;
  kind: FxKind;
  from?: number;
  to?: number;
  side?: Side;
  captured?: number;
}

export interface StartOptions {
  mode?: Mode;
  difficulty?: Difficulty;
  playerSide?: Side;
}

const STATS_KEY = "xiangqi.stats.v1";
const MAX_NO_PROGRESS = 120; // 60 回合无吃子、无兵卒移动判和
const REPETITION_LIMIT = 3;
export const HINTS_PER_GAME = 3;

let fxSeq = 0;
let aiRun = 0;
const nextFx = (kind: FxKind, extra: Partial<FxEvent> = {}): FxEvent => ({
  id: ++fxSeq,
  kind,
  ...extra,
});

type PersistHook = (data: unknown) => void;
let persistHook: PersistHook | null = null;
/** 由 fungame.ts 注入，将战绩同步给宿主存档 */
export function setPersistHook(fn: PersistHook | null): void {
  persistHook = fn;
}

function loadStats(): PlayerStats {
  try {
    if (typeof localStorage === "undefined") return { wins: 0, losses: 0, draws: 0 };
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { wins: 0, losses: 0, draws: 0 };
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    const clamp = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
    return { wins: clamp(parsed.wins), losses: clamp(parsed.losses), draws: clamp(parsed.draws) };
  } catch {
    return { wins: 0, losses: 0, draws: 0 };
  }
}

function saveStats(stats: PlayerStats): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // 忽略隐私模式 / 存储配额错误
  }
  try {
    persistHook?.(stats);
  } catch {
    // ignore
  }
}

function recordOutcome(stats: PlayerStats, mode: Mode, playerSide: Side, winner: Side | 0): PlayerStats {
  if (mode !== "ai") return stats;
  if (winner === 0) return { ...stats, draws: stats.draws + 1 };
  if (winner === playerSide) return { ...stats, wins: stats.wins + 1 };
  return { ...stats, losses: stats.losses + 1 };
}

function outcomeSound(mode: Mode, playerSide: Side, winner: Side | 0): SfxName {
  if (winner === 0) return "draw";
  if (mode !== "ai") return "win";
  return winner === playerSide ? "win" : "lose";
}

function sceneFor(phase: Phase): AudioScene {
  return phase;
}

export interface XiangqiStore {
  phase: Phase;
  mode: Mode;
  difficulty: Difficulty;
  /** 人机模式下玩家执子；本地双人固定为红方在下方 */
  playerSide: Side;
  board: Int8Array;
  turn: Side;
  selected: number | null;
  legal: Move[];
  history: MoveRecord[];
  capturedByRed: number[];
  capturedByBlack: number[];
  inCheck: boolean;
  aiThinking: boolean;
  hint: Move | null;
  hintLoading: boolean;
  hintsLeft: number;
  lastMove: { from: number; to: number; captured: number; side: Side } | null;
  result: GameResult | null;
  noProgress: number;
  repetition: Record<string, number>;
  elapsedMs: number;
  turnStartedAt: number;
  moveCount: number;
  fx: FxEvent;
  gameId: number;
  muted: boolean;
  stats: PlayerStats;
  /** 每步落子后递增，供 3D 层做单次事件（音频/动效）去重 */
  eventSeq: number;

  startGame: (opts?: StartOptions) => void;
  toMenu: () => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  resign: () => void;
  selectSquare: (sqIndex: number) => void;
  clearSelection: () => void;
  undo: () => void;
  requestHint: () => void;
  toggleMute: () => void;
  applyMuted: (muted: boolean) => void;
}

export const useGame = create<XiangqiStore>((set, get) => {
  const cancelAi = () => {
    aiRun++;
    aiClient.cancel();
  };

  const scheduleAi = () => {
    const s = get();
    if (s.phase !== "playing" || s.mode !== "ai" || s.turn === s.playerSide) return;
    const run = ++aiRun;
    set({ aiThinking: true, selected: null, hint: null });
    const started = Date.now();
    const difficulty = s.difficulty;
    aiClient.request(s.board, s.turn, difficulty).then((reply) => {
      const minDelay = difficulty === "easy" ? 420 : difficulty === "normal" ? 560 : 420;
      const wait = Math.max(0, minDelay - (Date.now() - started));
      globalThis.setTimeout(() => {
        if (run !== aiRun) return;
        const cur = get();
        if (cur.phase !== "playing" || cur.mode !== "ai" || cur.turn === cur.playerSide) return;
        if (!reply.move) return;
        commit(reply.move);
      }, wait);
    });
  };

  const commit = (move: Move): boolean => {
    const s = get();
    if (s.phase !== "playing") return false;
    const chosen = s.legal.find((m) => m.from === move.from && m.to === move.to);
    if (!chosen) return false;

    const side = s.turn;
    const now = Date.now();
    const elapsed = s.elapsedMs + Math.max(0, now - s.turnStartedAt);
    const before: Snapshot = {
      board: s.board,
      turn: s.turn,
      capturedByRed: s.capturedByRed,
      capturedByBlack: s.capturedByBlack,
      noProgress: s.noProgress,
      moveCount: s.moveCount,
      repetition: s.repetition,
      elapsedMs: s.elapsedMs,
    };
    const notation = moveToChinese(s.board, chosen);
    const board = applyMove(s.board, chosen);
    const capturedByRed =
      chosen.captured < 0 ? [...s.capturedByRed, chosen.captured] : s.capturedByRed;
    const capturedByBlack =
      chosen.captured > 0 ? [...s.capturedByBlack, chosen.captured] : s.capturedByBlack;
    const noProgress =
      chosen.captured !== 0 || typeOf(chosen.piece) === SOLDIER ? 0 : s.noProgress + 1;
    const nextTurn: Side = side === RED ? BLACK : RED;
    const repetition = { ...s.repetition };
    const key = positionKey(board, nextTurn);
    const count = (repetition[key] ?? 0) + 1;
    repetition[key] = count;
    const status = getStatus(board, nextTurn);
    const gaveCheck = status.inCheck;

    let phase: Phase = "playing";
    let result: GameResult | null = null;
    if (status.over) {
      phase = "over";
      result = { winner: status.winner, reason: status.reason as EndReason };
    } else if (count >= REPETITION_LIMIT) {
      phase = "over";
      result = { winner: 0, reason: "repetition" };
    } else if (noProgress >= MAX_NO_PROGRESS) {
      phase = "over";
      result = { winner: 0, reason: "no-progress" };
    }
    const finished = phase === "over" && result !== null;

    const record: MoveRecord = {
      ply: s.moveCount + 1,
      side,
      move: chosen,
      notation,
      gaveCheck,
      captured: chosen.captured,
      before,
    };
    let stats = s.stats;
    if (finished && result) {
      stats = recordOutcome(s.stats, s.mode, s.playerSide, result.winner);
      if (stats !== s.stats) saveStats(stats);
    }

    const fxKind: FxKind = finished
      ? result!.winner === 0
        ? "draw"
        : result!.winner === s.playerSide || s.mode === "local"
          ? "win"
          : "lose"
      : gaveCheck
        ? "check"
        : chosen.captured !== 0
          ? "capture"
          : "move";

    cancelAi();
    set({
      board,
      turn: nextTurn,
      legal: phase === "playing" ? status.moves : [],
      selected: null,
      hint: null,
      hintLoading: false,
      history: [...s.history, record],
      capturedByRed,
      capturedByBlack,
      inCheck: status.inCheck,
      lastMove: { from: chosen.from, to: chosen.to, captured: chosen.captured, side },
      phase,
      result,
      noProgress,
      repetition,
      elapsedMs: elapsed,
      turnStartedAt: now,
      moveCount: s.moveCount + 1,
      aiThinking: false,
      stats,
      fx: nextFx(fxKind, {
        from: chosen.from,
        to: chosen.to,
        side,
        captured: chosen.captured || undefined,
      }),
      eventSeq: s.eventSeq + 1,
    });

    // 音效与场景
    if (finished && result) {
      audio.sfx(chosen.captured !== 0 ? "capture" : "move");
      globalThis.setTimeout(() => audio.sfx(outcomeSound(s.mode, s.playerSide, result!.winner)), 380);
      audio.setScene("over");
    } else {
      audio.sfx(chosen.captured !== 0 ? "capture" : "move");
      if (gaveCheck) globalThis.setTimeout(() => audio.sfx("check"), 130);
    }

    if (phase === "playing" && s.mode === "ai" && nextTurn !== s.playerSide) {
      scheduleAi();
    }
    return true;
  };

  const finishByResign = () => {
    const s = get();
    if (s.phase !== "playing") return;
    const loser: Side = s.mode === "ai" ? s.playerSide : s.turn;
    const winner: Side = loser === RED ? BLACK : RED;
    const now = Date.now();
    const elapsed = s.elapsedMs + Math.max(0, now - s.turnStartedAt);
    const stats = recordOutcome(s.stats, s.mode, s.playerSide, winner);
    if (stats !== s.stats) saveStats(stats);
    cancelAi();
    const kind: FxKind = s.mode === "ai" && winner !== s.playerSide ? "lose" : "win";
    set({
      phase: "over",
      result: { winner, reason: "resign" },
      elapsedMs: elapsed,
      turnStartedAt: now,
      aiThinking: false,
      legal: [],
      selected: null,
      hint: null,
      hintLoading: false,
      stats,
      fx: nextFx(kind, { side: winner }),
      eventSeq: s.eventSeq + 1,
    });
    audio.sfx(outcomeSound(s.mode, s.playerSide, winner));
    audio.setScene("over");
  };

  return {
    phase: "menu",
    mode: "ai",
    difficulty: "normal",
    playerSide: RED,
    board: createInitialBoard(),
    turn: RED,
    selected: null,
    legal: getStatus(createInitialBoard(), RED).moves,
    history: [],
    capturedByRed: [],
    capturedByBlack: [],
    inCheck: false,
    aiThinking: false,
    hint: null,
    hintLoading: false,
    hintsLeft: HINTS_PER_GAME,
    lastMove: null,
    result: null,
    noProgress: 0,
    repetition: {},
    elapsedMs: 0,
    turnStartedAt: 0,
    moveCount: 0,
    fx: { id: 0, kind: "start" },
    gameId: 0,
    muted: false,
    stats: loadStats(),
    eventSeq: 0,

    startGame: (opts = {}) => {
      cancelAi();
      const s = get();
      const mode = opts.mode ?? s.mode;
      const difficulty = opts.difficulty ?? s.difficulty;
      const playerSide = mode === "local" ? RED : (opts.playerSide ?? s.playerSide);
      const board = createInitialBoard();
      const status = getStatus(board, RED);
      const key = positionKey(board, RED);
      audio.unlock();
      audio.startBgm();
      audio.setScene("playing");
      audio.sfx("start");
      set({
        phase: "playing",
        mode,
        difficulty,
        playerSide,
        board,
        turn: RED,
        selected: null,
        legal: status.moves,
        history: [],
        capturedByRed: [],
        capturedByBlack: [],
        inCheck: false,
        aiThinking: false,
        hint: null,
        hintLoading: false,
        hintsLeft: HINTS_PER_GAME,
        lastMove: null,
        result: null,
        noProgress: 0,
        repetition: { [key]: 1 },
        elapsedMs: 0,
        turnStartedAt: Date.now(),
        moveCount: 0,
        fx: nextFx("start"),
        gameId: s.gameId + 1,
        eventSeq: s.eventSeq + 1,
      });
      if (mode === "ai" && playerSide !== RED) scheduleAi();
    },

    toMenu: () => {
      cancelAi();
      const s = get();
      const board = createInitialBoard();
      const status = getStatus(board, RED);
      audio.startBgm();
      audio.setScene("menu");
      set({
        phase: "menu",
        board,
        turn: RED,
        selected: null,
        legal: status.moves,
        history: [],
        capturedByRed: [],
        capturedByBlack: [],
        inCheck: false,
        aiThinking: false,
        hint: null,
        hintLoading: false,
        hintsLeft: HINTS_PER_GAME,
        lastMove: null,
        result: null,
        noProgress: 0,
        repetition: {},
        elapsedMs: 0,
        turnStartedAt: 0,
        moveCount: 0,
        fx: nextFx("start"),
        gameId: s.gameId + 1,
      });
    },

    pause: () => {
      const s = get();
      if (s.phase !== "playing") return;
      cancelAi();
      const now = Date.now();
      set({
        phase: "paused",
        aiThinking: false,
        elapsedMs: s.elapsedMs + Math.max(0, now - s.turnStartedAt),
        turnStartedAt: now,
      });
      audio.setScene(sceneFor("paused"));
    },

    resume: () => {
      const s = get();
      if (s.phase !== "paused") return;
      set({ phase: "playing", turnStartedAt: Date.now() });
      audio.setScene("playing");
      if (s.mode === "ai" && s.turn !== s.playerSide) scheduleAi();
    },

    restart: () => {
      get().startGame();
    },

    resign: finishByResign,

    selectSquare: (sqIndex) => {
      const s = get();
      if (s.phase !== "playing") return;
      if (s.mode === "ai" && (s.turn !== s.playerSide || s.aiThinking)) return;
      const piece = s.board[sqIndex];

      if (s.selected !== null) {
        const target = s.legal.find((m) => m.from === s.selected && m.to === sqIndex);
        if (target) {
          commit(target);
          return;
        }
      }
      if (piece !== 0 && sideOf(piece) === s.turn) {
        if (s.selected === sqIndex) {
          set({ selected: null });
          return;
        }
        set({
          selected: sqIndex,
          hint: null,
          fx: nextFx("select", { from: sqIndex, to: sqIndex, side: s.turn }),
        });
        audio.sfx("select");
        return;
      }
      if (s.selected !== null) {
        // 点了非法目标或空白：取消选择，不打扰玩家
        set({ selected: null });
        return;
      }
      if (piece !== 0) {
        set({ fx: nextFx("invalid", { from: sqIndex, to: sqIndex }) });
        audio.sfx("invalid");
      }
    },

    clearSelection: () => {
      if (get().selected !== null) set({ selected: null });
    },

    undo: () => {
      const s = get();
      if (s.phase !== "playing" || s.history.length === 0) return;
      const hist = s.history.slice();
      let target: MoveRecord | null = null;
      if (s.mode === "ai") {
        while (hist.length) {
          const rec = hist.pop()!;
          if (rec.side === s.playerSide) {
            target = rec;
            break;
          }
        }
      } else {
        target = hist.pop() ?? null;
      }
      if (!target) return; // 黑方玩家在 AI 先行时无棋可悔
      cancelAi();
      const snap = target.before;
      const status = getStatus(snap.board, snap.turn);
      const prev = hist[hist.length - 1];
      set({
        board: snap.board,
        turn: snap.turn,
        selected: null,
        legal: status.moves,
        inCheck: status.inCheck,
        history: hist,
        capturedByRed: snap.capturedByRed,
        capturedByBlack: snap.capturedByBlack,
        noProgress: snap.noProgress,
        repetition: snap.repetition,
        elapsedMs: snap.elapsedMs,
        turnStartedAt: Date.now(),
        moveCount: snap.moveCount,
        lastMove: prev
          ? {
              from: prev.move.from,
              to: prev.move.to,
              captured: prev.move.captured,
              side: prev.side,
            }
          : null,
        aiThinking: false,
        hint: null,
        hintLoading: false,
        fx: nextFx("undo", prev ? { from: prev.move.from, to: prev.move.to } : {}),
        eventSeq: s.eventSeq + 1,
      });
      audio.sfx("undo");
    },

    requestHint: () => {
      const s = get();
      if (s.phase !== "playing" || s.hintsLeft <= 0 || s.hintLoading) return;
      if (s.mode === "ai" && (s.turn !== s.playerSide || s.aiThinking)) return;
      const turn = s.turn;
      const board = s.board;
      set({ hintLoading: true });
      const res = findBestMove(board, turn, "normal", { seed: (Date.now() & 0xffff) + 1 });
      const cur = get();
      if (cur.phase !== "playing" || cur.turn !== turn || cur.board !== board || !res.move) {
        set({ hintLoading: false });
        return;
      }
      set({
        hint: res.move,
        hintsLeft: cur.hintsLeft - 1,
        hintLoading: false,
        fx: nextFx("hint", { from: res.move.from, to: res.move.to, side: turn }),
      });
      audio.sfx("hint");
    },

    toggleMute: () => {
      const next = !get().muted;
      audio.setMuted(next);
      set({ muted: next });
    },

    applyMuted: (muted) => {
      audio.setMuted(muted);
      set({ muted });
    },
  };
});

/** 当前累计用时（毫秒）：HUD 定时器在 playing 阶段把进行中的这一段也算进去 */
export function getElapsedMs(s: Pick<XiangqiStore, "phase" | "elapsedMs" | "turnStartedAt">, now = Date.now()): number {
  if (s.phase === "playing") return s.elapsedMs + Math.max(0, now - s.turnStartedAt);
  return s.elapsedMs;
}
