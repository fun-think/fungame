import { bindGameBridge } from "@fungame/game-sdk";
import useGame from "./game/store";

/** 接入趣游盒子宿主：水果切切乐 */
export const bridge = bindGameBridge("fruit", useGame, {
  mapping: {
    state: (s) => (s.status === "menu" ? "menu" : s.status === "playing" ? "playing" : "over"),
    score: (s) => s.score,
    best: (s) => s.best,
    extra: (s) => ({ lives: s.lives, combo: s.combo }),
  },
  onCommand(command) {
    if (command.type === "restart") useGame.getState().start();
  },
});
