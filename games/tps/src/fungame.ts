import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/game-sdk";
import { useGameStore } from "./store/gameStore";

function mapState(phase: string): PlayState {
  switch (phase) {
    case "menu":
      return "menu";
    case "paused":
      return "paused";
    case "dead":
      return "over";
    default:
      return "playing";
  }
}

/** 接入趣游盒子宿主：DEAD ESTATE · 废弃别墅第三人称射击 */
export const bridge = bindGameBridge("tps", useGameStore, {
  mapping: {
    state: (s) => mapState(s.phase),
    score: (s) => s.score,
    extra: (s) => ({ wave: s.wave, kills: s.kills, hp: s.hp }),
  },
  onCommand(command) {
    const store = useGameStore.getState();
    switch (command.type) {
      case "pause":
        store.pause();
        break;
      case "resume":
        store.resume();
        break;
      case "restart":
        store.start();
        break;
      case "setMute":
        if (store.muted !== command.muted) store.toggleMuted();
        break;
      case "init":
        if (store.muted !== command.settings.muted) store.toggleMuted();
        break;
      default:
        break;
    }
  },
});