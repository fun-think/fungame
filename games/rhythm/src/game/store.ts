import { create } from "zustand";
import type { RecordMap } from "./records";
import type { Difficulty, EngineResult, Judgment, PointKind, SongMeta } from "./types";

export type Phase = "menu" | "countdown" | "playing" | "paused" | "over";

export interface JudgePopup {
  id: number;
  judgment: Judgment;
  point: PointKind;
  lane: number;
  delta: number;
  combo: number;
}

export interface ToastInfo {
  id: number;
  text: string;
  tone: "gold" | "cyan" | "red" | "green";
}

export interface FlashInfo {
  id: number;
  kind: "fever" | "star" | "hit" | "miss" | "energy";
}

export interface ResultInfo extends EngineResult {
  songTitle: string;
  songTitleEn: string;
  difficultyLabel: string;
  newBest: boolean;
  prevBest: number;
  record: boolean;
}

export type LaneMask = [boolean, boolean, boolean, boolean];

interface GameStore {
  phase: Phase;
  songs: SongMeta[];
  songsReady: boolean;
  songsError: string | null;
  songId: string;
  difficulty: Difficulty;
  loading: boolean;

  records: RecordMap;
  muted: boolean;

  countdown: number;
  score: number;
  combo: number;
  maxCombo: number;
  mult: number;
  accuracy: number;
  energy: number;
  feverActive: boolean;
  feverRatio: number;
  progress: number;
  songTime: number;
  duration: number;
  laneMask: LaneMask;

  popup: JudgePopup | null;
  toast: ToastInfo | null;
  flash: FlashInfo | null;
  result: ResultInfo | null;
  previousBest: number;
  offset: number;

  setPhase: (phase: Phase) => void;
  patch: (patch: Partial<GameStore>) => void;
  say: (text: string, tone?: ToastInfo["tone"]) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "menu",
  songs: [],
  songsReady: false,
  songsError: null,
  songId: "starlight",
  difficulty: "easy",
  loading: false,
  records: {},
  muted: false,
  countdown: 3,
  score: 0,
  combo: 0,
  maxCombo: 0,
  mult: 1,
  accuracy: 100,
  energy: 50,
  feverActive: false,
  feverRatio: 0,
  progress: 0,
  songTime: 0,
  duration: 0,
  laneMask: [false, false, false, false],
  popup: null,
  toast: null,
  flash: null,
  result: null,
  previousBest: 0,
  offset: 0,
  setPhase: (phase) => set({ phase }),
  patch: (patch) => set(patch),
  say: (text, tone = "gold") => set({ toast: { text, id: (get().toast?.id ?? 0) + 1, tone } }),
}));
