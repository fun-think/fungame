import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { audio } from "./game/audio";
import { useGameStore } from "./game/store";
import type { GameApi } from "./game/GameContext";

interface FunGameWindow extends Window {
  __fungameApi?: Partial<GameApi>;
}

function api(): Partial<GameApi> | undefined {
  return (window as unknown as FunGameWindow).__fungameApi;
}

function mapState(phase: string): PlayState {
  switch (phase) {
    case "menu":
      return "menu";
    case "paused":
      return "paused";
    case "ended":
      return "over";
    default:
      return "playing";
  }
}

function applyMute(muted: boolean) {
  useGameStore.getState().setMuted(muted);
  audio.setMuted(muted);
}

/** 接入趣游盒子宿主：NEON LEAGUE 霓虹足球 */
export const bridge = bindGameBridge("football", useGameStore, {
  mapping: {
    state: (s) => mapState(s.phase),
    score: (s) => s.scoreHome,
    extra: (s) => ({ away: s.scoreAway, clock: Math.round(s.clock) }),
  },
  onCommand(command) {
    const store = useGameStore.getState();
    const controls = api();
    switch (command.type) {
      case "pause":
        if (store.phase === "playing" || store.phase === "kickoff") controls?.togglePause?.();
        break;
      case "resume":
        if (store.phase === "paused") controls?.togglePause?.();
        break;
      case "restart":
        if (store.phase === "menu" || !store.started) controls?.start?.();
        else controls?.restart?.();
        break;
      case "setMute":
        applyMute(command.muted);
        break;
      case "init":
        if (store.muted !== command.settings.muted) applyMute(command.settings.muted);
        break;
      default:
        break;
    }
  },
});