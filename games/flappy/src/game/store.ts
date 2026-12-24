import { create } from "zustand";
import type { Medal, Phase } from "./logic";

const BEST_KEY = "flappy3d.best.v1";

function readBest(): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const v = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function writeBest(value: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* 隐私模式下 localStorage 可能不可写，忽略 */
  }
}

export interface GameStore {
  phase: Phase;
  paused: boolean;
  /** 尸体落地，可以展示结算面板 */
  settled: boolean;
  score: number;
  best: number;
  /** 本局是否刚刚刷新最高分 */
  newBest: boolean;
  medal: Medal;
  muted: boolean;
  /** 每次撞击 +1，用来重新触发闪白动画 */
  flash: number;

  setPhase(phase: Phase): void;
  setScore(score: number, medal: Medal): void;
  setSettled(settled: boolean, nextBest: number): void;
  setPaused(paused: boolean): void;
  setMuted(muted: boolean): void;
  triggerFlash(): void;
}

export const useGame = create<GameStore>((set, get) => ({
  phase: "ready",
  paused: false,
  settled: false,
  score: 0,
  best: readBest(),
  newBest: false,
  medal: "none",
  muted: false,
  flash: 0,

  setPhase: (phase) => set({ phase }),

  setScore: (score, medal) => set({ score, medal }),

  setSettled: (settled, nextBest) => {
    const prevBest = get().best;
    const best = Math.max(prevBest, nextBest);
    const beat = settled && nextBest > prevBest;
    // 只在真的抬高时落盘：否则「本局 0 分」会把历史最高分冲掉
    if (settled && best > prevBest) writeBest(best);
    set({ settled, best, newBest: beat });
  },

  setPaused: (paused) => set({ paused }),
  setMuted: (muted) => set({ muted }),
  triggerFlash: () => set({ flash: get().flash + 1 }),
}));
