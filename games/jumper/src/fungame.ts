import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGame } from "./game/store";

function mapPhase(phase: string): PlayState {
  if (phase === "ready") return "menu";
  if (phase === "gameover") return "over";
  return "playing";
}

/** 接入趣游盒子宿主：跳一跳 3D */
export const bridge = bindGameBridge("jumper", useGame, {
  mapping: {
    state: (s) => mapPhase(s.phase),
    score: (s) => s.score,
    best: (s) => s.best,
    extra: (s) => ({ combo: s.combo, perfects: s.perfects }),
  },
  onCommand(command) {
    const store = useGame.getState();
    if (command.type === "restart") {
      store.startGame();
    } else if (command.type === "setMute") {
      if (store.muted !== command.muted) store.toggleMute();
    } else if (command.type === "init") {
      if (store.muted !== command.settings.muted) store.toggleMute();
    }
  },
});