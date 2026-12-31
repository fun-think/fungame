import { create } from "zustand";
import type { Difficulty, FighterId, GameMode, MatchResult } from "./types";

export type Phase = "menu" | "playing" | "paused" | "over";

export type BannerVar = string | number | { key: string };

export interface Banner {
  id: number;
  kind: "round" | "fight" | "ko" | "perfect" | "timeup" | "super" | "draw";
  text: string;
  /** 副标题 i18n key 与变量（变量值可为 { key } 以随语言切换） */
  subKey?: string;
  subVars?: Record<string, BannerVar>;
}

export interface Flash {
  id: number;
  kind: "heavy" | "ko" | "super" | "victory" | "defeat" | "clash";
}

export interface ComboInfo {
  side: 0 | 1;
  hits: number;
  damage: number;
}

export interface CutIn {
  id: number;
  side: 0 | 1;
  fighter: FighterId;
}

interface ConfigState {
  mode: GameMode;
  difficulty: Difficulty;
  playerId: FighterId;
  opponentId: FighterId;
}

interface GameStore extends ConfigState {
  phase: Phase;
  muted: boolean;
  best: number;
  round: number;
  timeLeft: number;
  rounds: [number, number];
  hp: [number, number];
  meter: [number, number];
  combo: ComboInfo | null;
  banner: Banner | null;
  flash: Flash | null;
  cutIn: CutIn | null;
  result: MatchResult | null;
  resultReady: boolean;
  isTouch: boolean;
  setPhase: (phase: Phase) => void;
  setMuted: (muted: boolean) => void;
  setConfig: (patch: Partial<ConfigState>) => void;
  patch: (patch: Partial<GameStore>) => void;
  loadBest: () => void;
}

const BEST_KEY = "fungame.fighter.best.v1";

function readBest(): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "menu",
  muted: false,
  best: 0,
  mode: "cpu",
  difficulty: "fighter",
  playerId: "yan",
  opponentId: "lei",
  round: 1,
  timeLeft: 60,
  rounds: [0, 0],
  hp: [100, 100],
  meter: [32, 32],
  combo: null,
  banner: null,
  flash: null,
  cutIn: null,
  result: null,
  resultReady: false,
  isTouch: false,
  setPhase: (phase) => set({ phase }),
  setMuted: (muted) => set({ muted }),
  setConfig: (patch) => {
    const next = { ...get(), ...patch } as ConfigState;
    // in single-player the opponent is always the other fighter
    if (patch.playerId && !("opponentId" in patch)) {
      next.opponentId = patch.playerId === "yan" ? "lei" : "yan";
    }
    set({ mode: next.mode, difficulty: next.difficulty, playerId: next.playerId, opponentId: next.opponentId });
  },
  patch: (patch) => set(patch),
  loadBest: () => set({ best: readBest() }),
}));

export function saveBest(score: number): number {
  const prev = readBest();
  const best = Math.max(prev, score);
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // ignore storage errors
  }
  return best;
}
