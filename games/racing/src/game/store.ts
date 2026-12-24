import { create } from "zustand";

export type Phase = "menu" | "countdown" | "racing" | "finished";

export const TOTAL_LAPS = 3;

interface GameState {
  phase: Phase;
  countdown: number;
  /** 已完成圈数 */
  lap: number;
  bestLap: number | null;
  lastLap: number | null;
  place: number;
  /** 完赛总用时（秒） */
  raceTime: number | null;
  /** 计时起点（毫秒时间戳） */
  raceStart: number;
  lapStart: number;
  /** 重建物理世界用的 key */
  resetKey: number;
  startRace: () => void;
  setCountdown: (value: number) => void;
  beginRacing: () => void;
  completeLap: (now: number) => void;
  setPlace: (place: number) => void;
}

export const useGame = create<GameState>((set, get) => ({
  phase: "menu",
  countdown: 3,
  lap: 0,
  bestLap: null,
  lastLap: null,
  place: 1,
  raceTime: null,
  raceStart: 0,
  lapStart: 0,
  resetKey: 0,

  startRace: () =>
    set((state) => ({
      phase: "countdown",
      countdown: 3,
      lap: 0,
      lastLap: null,
      raceTime: null,
      place: 3,
      resetKey: state.resetKey + 1,
    })),

  setCountdown: (value) => set({ countdown: value }),

  beginRacing: () => {
    const now = performance.now();
    set({ phase: "racing", countdown: 0, raceStart: now, lapStart: now });
  },

  completeLap: (now) => {
    const state = get();
    if (state.phase !== "racing") return;

    const lapTime = (now - state.lapStart) / 1000;
    const lap = state.lap + 1;
    const bestLap = state.bestLap == null ? lapTime : Math.min(state.bestLap, lapTime);

    if (lap >= TOTAL_LAPS) {
      set({
        lap,
        bestLap,
        lastLap: lapTime,
        phase: "finished",
        raceTime: (now - state.raceStart) / 1000,
      });
    } else {
      set({ lap, bestLap, lastLap: lapTime, lapStart: now });
    }
  },

  setPlace: (place) => set({ place }),
}));
