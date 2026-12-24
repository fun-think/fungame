import { create } from "zustand";

interface GameState {
  score: number;
  cleared: number;
  addClear: (count: number) => void;
}

export const useGameStore = create<GameState>((set) => ({
  score: 0,
  cleared: 0,
  addClear: (count) =>
    set((state) => ({
      score: state.score + count * 10,
      cleared: state.cleared + count,
    })),
}));
