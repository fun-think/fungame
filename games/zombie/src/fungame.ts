import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGameStore } from "./game/store";

function mapState(status: string): PlayState {
  switch (status) {
    case "menu":
      return "menu";
    case "paused":
      return "paused";
    case "won":
    case "lost":
      return "over";
    default:
      return "playing";
  }
}

/** 接入趣游盒子宿主：植物守卫战（3D 草坪塔防，按通关关卡数计进度） */
export const bridge = bindGameBridge("zombie", useGameStore, {
  mapping: {
    state: (s) => mapState(s.status),
    score: (s) => (s.status === "won" ? s.level + 1 : s.level),
    extra: (s) => ({ wave: s.wave, maxLevel: s.maxLevel, sun: s.sun }),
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
      default:
        break;
    }
  },
});