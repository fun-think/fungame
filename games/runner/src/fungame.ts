import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGameStore } from "./game/store";

/** 接入趣游盒子宿主：霓虹疾跑 */
export const bridge = bindGameBridge("runner", useGameStore, {
  mapping: {
    state: (s): PlayState => (s.status === "menu" ? "menu" : s.status === "playing" ? "playing" : "over"),
    score: (s) => s.score,
    best: (s) => s.best,
    extra: (s) => ({ distance: Math.round(s.distance), coins: s.coins }),
  },
  onCommand(command) {
    if (command.type === "restart") useGameStore.getState().start();
  },
});