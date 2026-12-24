import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGameStore } from "./game/store";

function mapState(phase: string): PlayState {
  switch (phase) {
    case "menu":
      return "menu";
    case "paused":
      return "paused";
    case "won":
    case "dead":
      return "over";
    default:
      return "playing";
  }
}

/** 接入趣游盒子宿主：云端遗迹 · Cubefall（3D 平台动作冒险，按收集的宝石计进度） */
export const bridge = bindGameBridge("platformer", useGameStore, {
  mapping: {
    state: (s) => mapState(s.phase),
    score: (s) => s.gems,
    extra: (s) => ({ hearts: s.hearts, coins: s.coins, elapsed: Math.round(s.elapsed) }),
  },
  onCommand(command) {
    const store = useGameStore.getState();
    switch (command.type) {
      case "pause":
        if (store.phase === "playing") store.togglePause();
        break;
      case "resume":
        if (store.phase === "paused") store.togglePause();
        break;
      case "restart":
        store.restart();
        break;
      default:
        break;
    }
  },
});