import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { sfx } from "./game/sfx";
import { useGame } from "./game/store";

function mapState(s: { phase: string }): PlayState {
  if (s.phase === "failed" || s.phase === "finished") return "over";
  return "playing";
}

function applyMute(muted: boolean) {
  sfx.setMuted(muted);
}

/** 接入趣游盒子宿主：愤怒的小鸟 3D */
export const bridge = bindGameBridge("bird", useGame, {
  mapping: {
    state: (s) => mapState(s),
    score: (s) => s.score,
    extra: (s) => ({ level: s.levelIndex + 1, pigs: s.pigsLeft, birds: s.birdsLeft }),
  },
  onCommand(command) {
    const store = useGame.getState();
    switch (command.type) {
      case "restart":
        store.restartGame();
        break;
      case "setMute":
        applyMute(command.muted);
        break;
      case "init":
        applyMute(command.settings.muted);
        break;
      default:
        break;
    }
  },
});