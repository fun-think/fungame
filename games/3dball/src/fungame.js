import { bindGameBridge } from "@fungame/game-sdk";
import { PHASE, useGame } from "./game/store";

const STATE_MAP = {
  [PHASE.INIT]: "menu",
  [PHASE.READY]: "menu",
  [PHASE.PLAYING]: "playing",
  [PHASE.GAMEOVER]: "over",
};

/** 接入趣游盒子宿主：3D 滚球闯关 */
bindGameBridge("3dball", useGame, {
  mapping: {
    state: (s) => STATE_MAP[s.phase] ?? "menu",
    score: (s) => s.coins,
    extra: (s) => ({ elapsed: Math.round(s.elapsed), runs: s.runId }),
  },
  onCommand(command) {
    if (command.type === "restart") useGame.getState().restart();
  },
});
