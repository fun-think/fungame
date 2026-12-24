import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGameStore } from "./game/store";

function mapState(phase: string): PlayState {
  switch (phase) {
    case "title":
      return "menu";
    case "dead":
    case "won":
      return "over";
    default:
      return "playing";
  }
}

/** 接入趣游盒子宿主：BLACKWOOD · B3 封锁区（第一人称恐怖逃生，按收集的保险丝计进度） */
export const bridge = bindGameBridge("horror", useGameStore, {
  mapping: {
    state: (s) => mapState(s.phase),
    score: (s) => s.fuses,
    extra: (s) => ({ deaths: s.deaths, powerOn: s.powerOn ? 1 : 0 }),
  },
  onCommand(command) {
    const store = useGameStore.getState();
    switch (command.type) {
      case "restart":
        store.start();
        break;
      default:
        break;
    }
  },
});