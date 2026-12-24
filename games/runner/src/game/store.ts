import { create } from "zustand";
import { engine, type GameStatus } from "./engine.ts";

const BEST_KEY = "neon-runner-best";

function readBest(): number {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

interface GameStore {
  status: GameStatus;
  distance: number;
  coins: number;
  score: number;
  best: number;
  start: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  status: "menu",
  distance: 0,
  coins: 0,
  score: 0,
  best: readBest(),
  start: () => {
    engine.start();
    set({ status: "playing", distance: 0, coins: 0, score: 0 });
  },
}));

engine.onHud = (distance, coins, score) => {
  useGameStore.setState({ distance, coins, score });
};

engine.onGameOver = (score) => {
  const best = Math.max(useGameStore.getState().best, score);
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // 隐私模式下无法写入，忽略即可
  }
  useGameStore.setState({ status: "over", best });
};
