import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { audio } from "./audio";
import { input } from "./input";
import { useGameStore } from "./store";
import type { Difficulty } from "./types";
import { MatchWorld } from "./world";

export interface GameApi {
  world: MatchWorld;
  start: (difficulty?: Difficulty) => void;
  togglePause: () => void;
  restart: () => void;
  toMenu: () => void;
  toggleMute: () => void;
  selectDifficulty: (difficulty: Difficulty) => void;
}

const GameContext = createContext<GameApi | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const worldRef = useRef<MatchWorld | null>(null);
  if (!worldRef.current) worldRef.current = new MatchWorld();
  const world = worldRef.current;

  useEffect(() => {
    const detach = input.attach();
    if (import.meta.env.DEV) {
      (window as unknown as { __NL__?: unknown }).__NL__ = {
        world,
        store: useGameStore,
      };
    }
    return () => {
      detach();
      input.reset();
    };
  }, [world]);

  const start = useCallback(
    (difficulty?: Difficulty) => {
      const chosen = difficulty ?? useGameStore.getState().difficulty;
      audio.ensure();
      audio.startAmbience();
      audio.whistle(false);
      world.startMatch(chosen);
      const store = useGameStore.getState();
      store.setPhase(world.phase);
      store.setStarted(true);
      store.setSnapshot(world.snapshot());
    },
    [world],
  );

  const togglePause = useCallback(() => {
    const store = useGameStore.getState();
    if (world.phase === "paused") {
      world.resume();
      store.setPhase(world.phase);
      store.setSnapshot(world.snapshot());
      audio.ui();
      return;
    }
    if (world.phase === "playing" || world.phase === "kickoff") {
      world.pause();
      store.setPhase("paused");
      store.setSnapshot(world.snapshot());
      audio.ui();
    }
  }, [world]);

  const restart = useCallback(() => {
    audio.ensure();
    audio.whistle(false);
    world.startMatch(useGameStore.getState().difficulty);
    const store = useGameStore.getState();
    store.setPhase(world.phase);
    store.setStarted(true);
    store.setSnapshot(world.snapshot());
  }, [world]);

  const toMenu = useCallback(() => {
    world.toMenu();
    const store = useGameStore.getState();
    store.reset();
    store.setStarted(false);
    store.setPhase("menu");
    store.setSnapshot(world.snapshot());
    audio.ui();
  }, [world]);

  const toggleMute = useCallback(() => {
    const store = useGameStore.getState();
    const next = !store.muted;
    store.setMuted(next);
    audio.setMuted(next);
    if (!next) audio.ui();
  }, []);

  const selectDifficulty = useCallback((difficulty: Difficulty) => {
    useGameStore.getState().setDifficulty(difficulty);
    audio.ensure();
    audio.ui();
  }, []);

  // 向趣游盒子 SDK 桥暴露控制接口（暂停 / 继续 / 重开 / 静音）
  useEffect(() => {
    const w = window as unknown as { __fungameApi?: Partial<GameApi> };
    w.__fungameApi = { start, togglePause, restart, toMenu, toggleMute };
    return () => {
      delete w.__fungameApi;
    };
  }, [start, togglePause, restart, toMenu, toggleMute]);

  return (
    <GameContext.Provider
      value={{
        world,
        start,
        togglePause,
        restart,
        toMenu,
        toggleMute,
        selectDifficulty,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const context = useContext(GameContext);
  if (!context) throw new Error("useGame must be used inside GameProvider");
  return context;
}
