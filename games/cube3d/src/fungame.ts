import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGame } from "./state/store";

/** 接入趣游盒子宿主：CUBEFALL 3D 三消 */
export const bridge = bindGameBridge("game3", useGame, {
  mapping: {
    state: (s): PlayState => (s.status === "playing" ? "playing" : "over"),
    score: (s) => s.score,
    extra: (s) => ({ level: s.levelId, stars: s.stars, movesLeft: s.movesLeft }),
  },
  onCommand(command) {
    const store = useGame.getState();
    if (command.type === "restart") store.restart();
  },
});