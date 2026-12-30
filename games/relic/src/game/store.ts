import { create } from "zustand";
import type { Rank } from "./constants";

export type Phase = "menu" | "playing" | "paused" | "over";

export interface IntermissionInfo {
  stage: number;
  bonus: number;
  timeLeft: number;
}

export interface ResultInfo {
  won: boolean;
  reason: "clear" | "timeout";
  score: number;
  best: number;
  newBest: boolean;
  rank: Rank;
  rankTitle: string;
  rankTitleEn: string;
  stagesCleared: number;
  stageReached: number;
  matches: number;
  totalPairs: number;
  maxCombo: number;
  hintsUsed: number;
  shufflesUsed: number;
  autoShuffles: number;
  invalidTries: number;
  timeLeft: number;
  clearBonus: number;
  victoryBonus: number;
  elapsed: number;
}

export interface Toast {
  id: number;
  text: string;
  tone: "gold" | "green" | "red";
}

export interface Flash {
  id: number;
  kind: "gold" | "green" | "red";
}

interface GameStore {
  phase: Phase;
  stageIndex: number;
  layoutVersion: number;
  rows: number;
  cols: number;
  score: number;
  best: number;
  combo: number;
  mult: number;
  comboTimer: number;
  comboWindow: number;
  time: number;
  timeTotal: number;
  remainingPairs: number;
  totalPairs: number;
  hintsLeft: number;
  hintsTotal: number;
  shufflesLeft: number;
  shufflesTotal: number;
  intermission: number;
  intermissionInfo: IntermissionInfo | null;
  muted: boolean;
  toast: Toast | null;
  flash: Flash | null;
  result: ResultInfo | null;
  patch: (patch: Partial<GameStore>) => void;
  say: (text: string, tone?: Toast["tone"]) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "menu",
  stageIndex: 0,
  layoutVersion: 0,
  rows: 6,
  cols: 8,
  score: 0,
  best: 0,
  combo: 0,
  mult: 1,
  comboTimer: 0,
  comboWindow: 5,
  time: 75,
  timeTotal: 75,
  remainingPairs: 24,
  totalPairs: 24,
  hintsLeft: 3,
  hintsTotal: 3,
  shufflesLeft: 3,
  shufflesTotal: 3,
  intermission: 0,
  intermissionInfo: null,
  muted: false,
  toast: null,
  flash: null,
  result: null,
  patch: (patch) => set(patch),
  say: (text, tone = "gold") => set({ toast: { text, tone, id: (get().toast?.id ?? 0) + 1 } }),
}));
