import { create } from "zustand";
import {
  playBump,
  playFail,
  playJump,
  playLand,
  playStart,
  setBgmScene,
  setChargeLevel,
  setMuted as setAudioMuted,
  startCharge,
  stopCharge,
  unlockAudio,
} from "./audio";
import { CHARGE_DURATION } from "./constants";
import {
  clamp,
  createInitialPlatforms,
  planJump,
  prunePlatforms,
  scoreLanding,
  spawnNextPlatform,
} from "./engine";
import { loadProgress, saveProgress } from "./storage";
import type {
  GameEvent,
  Jump,
  Phase,
  Platform,
  PlayerPos,
} from "./types";

interface GameState {
  phase: Phase;
  platforms: Platform[];
  currentIndex: number;
  player: PlayerPos;
  jump: Jump | null;
  power: number;
  chargeStartedAt: number | null;
  score: number;
  best: number;
  bestCombo: number;
  combo: number;
  perfects: number;
  muted: boolean;
  startBest: number;
  eventSeq: number;
  lastEvent: GameEvent | null;
  runId: number;
}

interface GameActions {
  startGame: () => void;
  goHome: () => void;
  beginCharge: () => void;
  updateCharge: (now: number) => void;
  cancelCharge: () => void;
  releaseCharge: () => void;
  settleJump: () => void;
  bump: (x: number, z: number) => void;
  finishGameOver: () => void;
  toggleMute: () => void;
}

export type GameStore = GameState & GameActions;

const nowMs = () =>
  typeof performance !== "undefined" ? performance.now() : Date.now();

const progress = loadProgress();
const initialPlatforms = createInitialPlatforms();

function vibrate(pattern: number | number[]) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // 部分浏览器会拒绝震动调用。
  }
}

export const useGame = create<GameStore>((set, get) => ({
  phase: "ready",
  platforms: initialPlatforms,
  currentIndex: 0,
  player: { x: initialPlatforms[0].x, z: initialPlatforms[0].z },
  jump: null,
  power: 0,
  chargeStartedAt: null,
  score: 0,
  best: progress.best,
  bestCombo: progress.bestCombo,
  combo: 0,
  perfects: 0,
  muted: progress.muted,
  startBest: progress.best,
  eventSeq: 0,
  lastEvent: null,
  runId: 1,

  startGame: () => {
    const state = get();
    stopCharge();
    setAudioMuted(state.muted);
    setBgmScene("playing");
    unlockAudio();
    playStart();
    const platforms = createInitialPlatforms();
    set({
      phase: "playing",
      platforms,
      currentIndex: 0,
      player: { x: platforms[0].x, z: platforms[0].z },
      jump: null,
      power: 0,
      chargeStartedAt: null,
      score: 0,
      combo: 0,
      perfects: 0,
      startBest: state.best,
      lastEvent: null,
      runId: state.runId + 1,
    });
  },

  goHome: () => {
    const state = get();
    stopCharge();
    setBgmScene("menu");
    unlockAudio();
    const platforms = createInitialPlatforms();
    set({
      phase: "ready",
      platforms,
      currentIndex: 0,
      player: { x: platforms[0].x, z: platforms[0].z },
      jump: null,
      power: 0,
      chargeStartedAt: null,
      score: 0,
      combo: 0,
      perfects: 0,
      startBest: state.best,
      lastEvent: null,
      runId: state.runId + 1,
    });
  },

  beginCharge: () => {
    const state = get();
    if (state.phase !== "playing") return;
    setAudioMuted(state.muted);
    unlockAudio();
    startCharge();
    set({ phase: "charging", chargeStartedAt: nowMs(), power: 0 });
  },

  updateCharge: (now) => {
    const state = get();
    if (state.phase !== "charging" || state.chargeStartedAt === null) return;
    const power = clamp(
      (now - state.chargeStartedAt) / (CHARGE_DURATION * 1000),
      0,
      1,
    );
    if (power > state.power + 0.0005 || (power === 1 && state.power < 1)) {
      set({ power });
      setChargeLevel(power);
    }
  },

  cancelCharge: () => {
    const state = get();
    if (state.phase !== "charging") return;
    stopCharge();
    set({ phase: "playing", power: 0, chargeStartedAt: null });
  },

  releaseCharge: () => {
    const state = get();
    if (state.phase !== "charging") return;
    stopCharge();
    const jump = planJump(
      state.platforms,
      state.currentIndex,
      state.player,
      Math.max(0.02, state.power),
      nowMs(),
    );
    if (!jump) {
      set({ phase: "playing", power: 0, chargeStartedAt: null });
      return;
    }
    playJump(jump.power);
    vibrate(10);
    set({
      phase: "jumping",
      jump,
      power: 0,
      chargeStartedAt: null,
    });
  },

  settleJump: () => {
    const state = get();
    const jump = state.jump;
    if (!jump || state.phase !== "jumping") return;

    if (!jump.landed) {
      const eventId = state.eventSeq + 1;
      playFail();
      vibrate([20, 50, 30]);
      set({
        phase: "falling",
        jump: null,
        eventSeq: eventId,
        lastEvent: {
          id: eventId,
          type: "miss",
          points: 0,
          x: jump.to.x,
          z: jump.to.z,
          perfect: false,
        },
      });
      return;
    }

    const nextIndex = state.currentIndex + 1;
    const target = state.platforms[nextIndex];
    if (!target) return;

    const { combo, points } = scoreLanding(state.combo, jump.perfect);
    const nextPlatform = spawnNextPlatform(state.platforms, nextIndex);
    const pruned = prunePlatforms(
      [...state.platforms, nextPlatform],
      nextIndex,
    );
    const score = state.score + points;
    const best = Math.max(state.best, score);
    const bestCombo = Math.max(state.bestCombo, combo);
    const perfects = state.perfects + (jump.perfect ? 1 : 0);
    const eventId = state.eventSeq + 1;
    const event: GameEvent = {
      id: eventId,
      type: jump.perfect ? "perfect" : "land",
      points,
      x: jump.to.x,
      z: jump.to.z,
      perfect: jump.perfect,
    };

    playLand(jump.perfect);
    vibrate(jump.perfect ? [8, 30, 12] : 6);
    if (best !== state.best || bestCombo !== state.bestCombo) {
      saveProgress({ best, bestCombo, muted: state.muted });
    }

    set({
      phase: "playing",
      platforms: pruned.platforms,
      currentIndex: pruned.currentIndex,
      player: { x: jump.to.x, z: jump.to.z },
      jump: null,
      score,
      best,
      bestCombo,
      combo,
      perfects,
      lastEvent: event,
      eventSeq: eventId,
    });
  },

  bump: (x, z) => {
    const state = get();
    if (state.phase !== "falling") return;
    const eventId = state.eventSeq + 1;
    playBump();
    vibrate(12);
    set({
      eventSeq: eventId,
      lastEvent: {
        id: eventId,
        type: "bump",
        points: 0,
        x,
        z,
        perfect: false,
      },
    });
  },

  finishGameOver: () => {
    const state = get();
    if (state.phase !== "falling") return;
    setBgmScene("over");
    const best = Math.max(state.best, state.score);
    const eventId = state.eventSeq + 1;
    saveProgress({ best, bestCombo: state.bestCombo, muted: state.muted });
    set({
      phase: "gameover",
      best,
      eventSeq: eventId,
      lastEvent: {
        id: eventId,
        type: "gameover",
        points: 0,
        x: state.player.x,
        z: state.player.z,
        perfect: false,
      },
    });
  },

  toggleMute: () => {
    const state = get();
    const muted = !state.muted;
    setAudioMuted(muted);
    saveProgress({ best: state.best, bestCombo: state.bestCombo, muted });
    set({ muted });
  },
}));

if (import.meta.env.DEV && typeof window !== "undefined") {
  (
    window as Window & { __jumperGame?: typeof useGame }
  ).__jumperGame = useGame;
}
