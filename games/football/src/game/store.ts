import { create } from "zustand";
import { MATCH_SECONDS } from "./config";
import type {
  Difficulty,
  MatchPhase,
  MatchSnapshot,
  TeamId,
} from "./types";

interface GameUIState extends MatchSnapshot {
  difficulty: Difficulty;
  muted: boolean;
  started: boolean;
  goalsHome: number[];
  goalsAway: number[];
  setSnapshot: (snapshot: MatchSnapshot) => void;
  setPhase: (phase: MatchPhase) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  setMuted: (muted: boolean) => void;
  setStarted: (started: boolean) => void;
  reset: () => void;
}

export const initialSnapshot: MatchSnapshot = {
  phase: "menu",
  scoreHome: 0,
  scoreAway: 0,
  clock: MATCH_SECONDS,
  userPlayerId: null,
  userNumber: 9,
  userRole: "fw",
  possession: null,
  stamina: 1,
  power: 0,
  charging: false,
  goalTeam: null,
  shotsHome: 0,
  shotsAway: 0,
  possessionHome: 0,
  possessionAway: 0,
  countdown: 0,
  minimap: { players: [], ball: { x: 0, z: 0 } },
};

export const useGameStore = create<GameUIState>((set) => ({
  ...initialSnapshot,
  difficulty: "pro",
  muted: false,
  started: false,
  goalsHome: [],
  goalsAway: [],
  setSnapshot: (snapshot) =>
    set((state) => {
      const goalForHome =
        snapshot.scoreHome > state.scoreHome
          ? [...state.goalsHome, snapshot.clock]
          : state.goalsHome;
      const goalForAway =
        snapshot.scoreAway > state.scoreAway
          ? [...state.goalsAway, snapshot.clock]
          : state.goalsAway;
      return { ...snapshot, goalsHome: goalForHome, goalsAway: goalForAway };
    }),
  setPhase: (phase) => set({ phase }),
  setDifficulty: (difficulty) => set({ difficulty }),
  setMuted: (muted) => set({ muted }),
  setStarted: (started) => set({ started }),
  reset: () =>
    set({
      ...initialSnapshot,
      goalsHome: [],
      goalsAway: [],
    }),
}));

export type TeamSide = TeamId;
