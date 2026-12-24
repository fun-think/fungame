import { create } from "zustand";
import { ANCHOR, MAX_PULL, POWER, SCORE, STAGE_SCALE } from "./constants";
import { LEVELS } from "./levels";
import { sfx } from "./sfx";

export type Phase = "aim" | "flying" | "cleared" | "failed" | "finished";

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface GameStore {
  levelIndex: number;
  runId: number;
  phase: Phase;
  score: number;
  scoreAtLevelStart: number;
  birdsLeft: number;
  pigsLeft: number;
  aim: { x: number; y: number } | null;
  dragging: boolean;
  shots: Shot[];
  setAim: (x: number, y: number) => void;
  launch: () => void;
  finishShot: () => void;
  killPig: () => void;
  breakBlock: () => void;
  nextLevel: () => void;
  retryLevel: () => void;
  restartGame: () => void;
}

const firstLevel = LEVELS[0];

export const useGame = create<GameStore>()((set, get) => {
  const startLevel = (index: number, score: number) => {
    const level = LEVELS[index];
    set((state) => ({
      levelIndex: index,
      runId: state.runId + 1,
      phase: "aim",
      score,
      scoreAtLevelStart: score,
      birdsLeft: level.birds,
      pigsLeft: level.pigs.length,
      aim: null,
      dragging: false,
      shots: [],
    }));
  };

  return {
    levelIndex: 0,
    runId: 0,
    phase: "aim",
    score: 0,
    scoreAtLevelStart: 0,
    birdsLeft: firstLevel.birds,
    pigsLeft: firstLevel.pigs.length,
    aim: null,
    dragging: false,
    shots: [],

    setAim: (x, y) => {
      const state = get();
      if (state.phase !== "aim") return;
      let dx = x - ANCHOR.x;
      let dy = y - ANCHOR.y;
      const distance = Math.hypot(dx, dy);
      if (distance > MAX_PULL) {
        dx = (dx / distance) * MAX_PULL;
        dy = (dy / distance) * MAX_PULL;
      }
      set({
        dragging: true,
        aim: {
          x: Math.min(ANCHOR.x, ANCHOR.x + dx),
          y: Math.max(0.85 * STAGE_SCALE, ANCHOR.y + dy),
        },
      });
    },

    launch: () => {
      const state = get();
      if (state.phase !== "aim" || !state.aim) return;
      const dx = ANCHOR.x - state.aim.x;
      const dy = ANCHOR.y - state.aim.y;
      if (Math.hypot(dx, dy) < 0.6 * STAGE_SCALE) {
        set({ aim: null, dragging: false });
        return;
      }
      sfx.launch();
      const shot: Shot = {
        x: state.aim.x,
        y: state.aim.y,
        vx: dx * POWER,
        vy: dy * POWER,
      };
      set({
        phase: "flying",
        dragging: false,
        aim: null,
        shots: [...state.shots, shot],
        birdsLeft: state.birdsLeft - 1,
      });
    },

    finishShot: () => {
      const state = get();
      if (state.phase !== "flying") return;
      const runId = state.runId;
      window.setTimeout(() => {
        const next = get();
        if (next.runId !== runId || next.phase !== "flying") return;
        if (next.pigsLeft === 0) return;
        if (next.birdsLeft > 0) {
          set({ phase: "aim", aim: null });
        } else {
          sfx.fail();
          set({ phase: "failed" });
        }
      }, 650);
    },

    killPig: () => {
      const state = get();
      if (state.phase === "cleared" || state.phase === "failed" || state.phase === "finished") {
        return;
      }
      sfx.pop();
      const pigsLeft = state.pigsLeft - 1;
      set({ pigsLeft, score: state.score + SCORE.pig });
      if (pigsLeft > 0) return;
      const runId = state.runId;
      window.setTimeout(() => {
        const next = get();
        if (next.runId !== runId || next.phase === "cleared" || next.phase === "finished") {
          return;
        }
        sfx.clear();
        set({
          phase: "cleared",
          score: next.score + next.birdsLeft * SCORE.birdBonus,
        });
      }, 900);
    },

    breakBlock: () => {
      const state = get();
      if (state.phase === "finished") return;
      sfx.hit();
      set({ score: state.score + SCORE.block });
    },

    nextLevel: () => {
      const state = get();
      if (state.levelIndex + 1 >= LEVELS.length) {
        set({ phase: "finished" });
        return;
      }
      startLevel(state.levelIndex + 1, state.score);
    },

    retryLevel: () => {
      const state = get();
      startLevel(state.levelIndex, state.scoreAtLevelStart);
    },

    restartGame: () => {
      startLevel(0, 0);
    },
  };
});
