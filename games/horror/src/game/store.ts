import { create } from "zustand";
import { audio } from "./audio";
import { FUSE_TOTAL } from "./level";

export type Phase = "title" | "playing" | "dead" | "won";
export type InteractKind = "fuse" | "battery" | "fusebox" | "exit";

interface GameState {
  phase: Phase;
  runId: number;
  fuses: number;
  taken: string[];
  powerOn: boolean;
  flashlight: boolean;
  battery: number;
  stamina: number;
  fear: number;
  prompt: string;
  toast: string;
  toastAt: number;
  locked: boolean;
  deaths: number;
  start: () => void;
  retry: () => void;
  setPrompt: (prompt: string) => void;
  setLocked: (locked: boolean) => void;
  setToast: (toast: string) => void;
  dismissToast: () => void;
  setStats: (stats: Partial<Pick<GameState, "battery" | "stamina" | "fear">>) => void;
  toggleFlashlight: () => void;
  interact: (id: string, kind: InteractKind) => void;
  die: () => void;
}

const initial = {
  phase: "title" as Phase,
  runId: 0,
  fuses: 0,
  taken: [] as string[],
  powerOn: false,
  flashlight: true,
  battery: 1,
  stamina: 1,
  fear: 0,
  prompt: "",
  toast: "",
  toastAt: 0,
  locked: false,
  deaths: 0,
};

export const useGameStore = create<GameState>((set, get) => ({
  ...initial,
  start: () => {
    audio.start();
    set({ ...initial, phase: "playing", runId: get().runId + 1 });
  },
  retry: () => {
    audio.start();
    set({ ...initial, phase: "playing", runId: get().runId + 1, deaths: get().deaths });
  },
  setPrompt: (prompt) => {
    if (get().prompt !== prompt) set({ prompt });
  },
  setLocked: (locked) => set({ locked }),
  setToast: (toast) => set({ toast, toastAt: Date.now() }),
  dismissToast: () => set({ toast: "" }),
  setStats: (stats) => set(stats),
  toggleFlashlight: () => {
    const { flashlight, battery } = get();
    if (!flashlight && battery <= 0) return;
    set({ flashlight: !flashlight });
  },
  interact: (id, kind) => {
    const state = get();
    if (state.phase !== "playing" || state.taken.includes(id)) return;

    if (kind === "fuse") {
      const fuses = state.fuses + 1;
      set({
        taken: [...state.taken, id],
        fuses,
        toast:
          fuses === FUSE_TOTAL
            ? "保险丝已集齐，去走廊尽头的配电箱"
            : `拾取保险丝 ${fuses} / ${FUSE_TOTAL}`,
        toastAt: Date.now(),
      });
      audio.pickup();
      return;
    }

    if (kind === "battery") {
      set({
        taken: [...state.taken, id],
        battery: Math.min(1, state.battery + 0.45),
        toast: "拾取电池，手电电量已补充",
        toastAt: Date.now(),
      });
      audio.pickup();
      return;
    }

    if (kind === "fusebox") {
      if (state.powerOn) return;
      if (state.fuses < FUSE_TOTAL) {
        set({
          toast: `配电箱缺少保险丝（${state.fuses} / ${FUSE_TOTAL}）`,
          toastAt: Date.now(),
        });
        audio.denied();
        return;
      }
      set({
        powerOn: true,
        toast: "供电恢复。电梯锁已解除。",
        toastAt: Date.now(),
      });
      audio.power();
      return;
    }

    if (kind === "exit") {
      if (!state.powerOn) {
        set({ toast: "电梯锁死，需要先恢复供电", toastAt: Date.now() });
        audio.denied();
        return;
      }
      set({ phase: "won", prompt: "" });
      audio.win();
      document.exitPointerLock();
    }
  },
  die: () => {
    const state = get();
    if (state.phase !== "playing") return;
    set({ phase: "dead", prompt: "", fear: 1, deaths: state.deaths + 1 });
    audio.pain();
    audio.scream();
    document.exitPointerLock();
  },
}));
