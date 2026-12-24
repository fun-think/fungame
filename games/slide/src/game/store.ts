import { create } from "zustand";

export type UIPhase = "menu" | "riding" | "dying" | "dead" | "finished";
export type LandingKind = "perfect" | "good" | "rough";
export type CameraMode = "first" | "third";

export interface Toast {
  id: number;
  title: string;
  detail: string;
  kind: LandingKind | "jump" | "info";
}

interface UIState {
  phase: UIPhase;
  paused: boolean;
  muted: boolean;
  camera: CameraMode;
  combo: number;
  multiplier: number;
  best: number;
  finalScore: number;
  toast: Toast | null;
  hint: string;
  start: () => void;
  setPhase: (phase: UIPhase) => void;
  finish: (score: number, best: number) => void;
  die: () => void;
  resetToMenu: () => void;
  togglePause: () => void;
  setPaused: (paused: boolean) => void;
  toggleMute: () => void;
  toggleCamera: () => void;
  setCamera: (camera: CameraMode) => void;
  setCombo: (combo: number, multiplier: number) => void;
  pushToast: (toast: Omit<Toast, "id">) => void;
  clearToast: () => void;
  setHint: (hint: string) => void;
  setBest: (best: number) => void;
}

let toastId = 0;

export const useUI = create<UIState>((set) => ({
  phase: "menu",
  paused: false,
  muted: false,
  camera: "first",
  combo: 0,
  multiplier: 1,
  best: 0,
  finalScore: 0,
  toast: null,
  hint: "",
  start: () => set({ phase: "riding", paused: false, finalScore: 0, combo: 0, multiplier: 1, toast: null }),
  setPhase: (phase) => set({ phase }),
  finish: (score, best) => set({ phase: "finished", finalScore: score, best }),
  die: () => set({ phase: "dead", paused: false }),
  resetToMenu: () => set({ phase: "menu", paused: false, toast: null, combo: 0, multiplier: 1 }),
  togglePause: () => set((s) => (s.phase === "riding" ? { paused: !s.paused } : {})),
  setPaused: (paused) => set({ paused }),
  toggleMute: () => set((s) => ({ muted: !s.muted })),
  toggleCamera: () => set((s) => ({ camera: s.camera === "first" ? "third" : "first" })),
  setCamera: (camera) => set({ camera }),
  setCombo: (combo, multiplier) => set({ combo, multiplier }),
  pushToast: (toast) => set({ toast: { ...toast, id: (toastId += 1) } }),
  clearToast: () => set({ toast: null }),
  setHint: (hint) => set({ hint }),
  setBest: (best) => set({ best }),
}));
