import { create } from "zustand";

export type Phase = "menu" | "playing" | "paused" | "over";

export interface ResultInfo {
  score: number;
  best: number;
  newBest: boolean;
  reason: "time" | "hearts";
  maxCombo: number;
  bonks: number;
  goldens: number;
  accuracy: number;
  frenzyUses: number;
  hearts: number;
  timeLeft: number;
  escaped: number;
  bombsHit: number;
  phaseReached: number;
}

export interface Flash {
  id: number;
  kind: "bomb" | "gold" | "red";
}

export interface Toast {
  text: string;
  id: number;
  tone: "gold" | "green" | "red";
}

interface GameStore {
  phase: Phase;
  score: number;
  best: number;
  combo: number;
  mult: number;
  hearts: number;
  time: number;
  star: number;
  starReady: boolean;
  frenzy: number;
  phaseIndex: number;
  phaseName: string;
  phaseNameEn: string;
  muted: boolean;
  toast: Toast | null;
  flash: Flash | null;
  result: ResultInfo | null;
  setPhase: (phase: Phase) => void;
  patch: (patch: Partial<GameStore>) => void;
  say: (text: string, tone?: Toast["tone"]) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "menu",
  score: 0,
  best: 0,
  combo: 0,
  mult: 1,
  hearts: 3,
  time: 60,
  star: 0,
  starReady: false,
  frenzy: 0,
  phaseIndex: 0,
  phaseName: "热身",
  phaseNameEn: "WARM-UP",
  muted: false,
  toast: null,
  flash: null,
  result: null,
  setPhase: (phase) => set({ phase }),
  patch: (patch) => set(patch),
  say: (text, tone = "gold") => set({ toast: { text, id: (get().toast?.id ?? 0) + 1, tone } }),
}));
