import { create } from "zustand";
import type { Theme } from "./levels";

export type Phase = "menu" | "intro" | "playing" | "paused" | "clear" | "gameover" | "victory";

export interface ClearInfo {
  levelIndex: number;
  flagBonus: number;
  timeBonus: number;
  score: number;
  coins: number;
  /** 最后一关：通关庆祝 */
  final: boolean;
}

interface GameStore {
  phase: Phase;
  levelIndex: number;
  levelId: string;
  levelName: string;
  levelNameEn: string;
  theme: Theme;
  score: number;
  coins: number;
  lives: number;
  time: number;
  big: boolean;
  star: boolean;
  best: number;
  clearInfo: ClearInfo | null;
  muted: boolean;
  toast: { text: string; id: number } | null;
  setPhase: (phase: Phase) => void;
  patch: (patch: Partial<GameStore>) => void;
  say: (text: string) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "menu",
  levelIndex: 0,
  levelId: "1-1",
  levelName: "青草坡",
  levelNameEn: "Clover Slope",
  theme: "day",
  score: 0,
  coins: 0,
  lives: 3,
  time: 300,
  big: false,
  star: false,
  best: 0,
  clearInfo: null,
  muted: false,
  toast: null,
  setPhase: (phase) => set({ phase }),
  patch: (patch) => set(patch),
  say: (text) => set({ toast: { text, id: (get().toast?.id ?? 0) + 1 } }),
}));
