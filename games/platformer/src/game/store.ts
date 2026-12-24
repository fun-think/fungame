import { create } from "zustand";

export type Phase = "menu" | "playing" | "paused" | "won" | "dead";
export type Vec3 = [number, number, number];

export const MAX_HEARTS = 3;
export const GEMS_NEEDED = 3;

const SPAWN: Vec3 = [0, 1.2, 0];

interface GameState {
  phase: Phase;
  runId: number;
  hearts: number;
  coins: number;
  gems: number;
  elapsed: number;
  checkpoint: Vec3;
  checkpointIndex: number;
  toast: string;
  toastId: number;
  hasKey: boolean;
  leverPulled: boolean;
  thunderUntil: number;
  start: () => void;
  restart: () => void;
  togglePause: () => void;
  addCoin: () => void;
  addGem: () => void;
  addHeart: () => void;
  addKey: () => void;
  pullLever: () => void;
  grantThunder: () => void;
  addTime: (dt: number) => void;
  hit: () => void;
  die: () => void;
  win: () => void;
  setCheckpoint: (pos: Vec3, index: number) => void;
  say: (text: string) => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: "menu",
  runId: 0,
  hearts: MAX_HEARTS,
  coins: 0,
  gems: 0,
  elapsed: 0,
  checkpoint: SPAWN,
  checkpointIndex: 0,
  toast: "",
  toastId: 0,
  hasKey: false,
  leverPulled: false,
  thunderUntil: 0,
  start: () =>
    set((s) => ({
      phase: "playing",
      runId: s.runId + 1,
      hearts: MAX_HEARTS,
      coins: 0,
      gems: 0,
      elapsed: 0,
      checkpoint: SPAWN,
      checkpointIndex: 0,
      hasKey: false,
      leverPulled: false,
      thunderUntil: 0,
      toast: "收集 3 颗宝石，推开终点旗门",
      toastId: s.toastId + 1,
    })),
  restart: () => get().start(),
  togglePause: () => {
    const phase = get().phase;
    if (phase === "playing") set({ phase: "paused" });
    else if (phase === "paused") set({ phase: "playing" });
  },
  addCoin: () => set((s) => ({ coins: s.coins + 1 })),
  addGem: () =>
    set((s) => {
      const gems = Math.min(GEMS_NEEDED, s.gems + 1);
      return {
        gems,
        toast: gems >= GEMS_NEEDED ? "三颗宝石已集齐，终点旗门开启" : `获得宝石 ${gems}/${GEMS_NEEDED}`,
        toastId: s.toastId + 1,
      };
    }),
  addHeart: () => set((s) => ({ hearts: Math.min(MAX_HEARTS, s.hearts + 1) })),
  addKey: () =>
    set((s) => (s.hasKey ? {} : { hasKey: true, toast: "获得古老钥匙，终点之门已解锁", toastId: s.toastId + 1 })),
  pullLever: () =>
    set((s) =>
      s.leverPulled ? {} : { leverPulled: true, toast: "机关开启：隐藏金币浮现", toastId: s.toastId + 1 },
    ),
  grantThunder: () =>
    set((s) => ({
      thunderUntil: Math.max(s.thunderUntil, performance.now()) + 9000,
      toast: "雷电附体：9 秒内移动加速",
      toastId: s.toastId + 1,
    })),
  addTime: (dt) => set((s) => ({ elapsed: s.elapsed + dt })),
  hit: () => set((s) => ({ hearts: Math.max(0, s.hearts - 1) })),
  die: () => set((s) => (s.phase === "playing" ? { phase: "dead" } : {})),
  win: () => set((s) => (s.phase === "playing" ? { phase: "won" } : {})),
  setCheckpoint: (pos, index) =>
    set((s) =>
      index > s.checkpointIndex
        ? { checkpoint: pos, checkpointIndex: index, toast: "传送点已记录", toastId: s.toastId + 1 }
        : {},
    ),
  say: (text) => set((s) => ({ toast: text, toastId: s.toastId + 1 })),
}));
