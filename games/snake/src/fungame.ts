import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGame, type Status } from "./game/store";

const STATE_MAP: Record<Status, PlayState> = {
  ready: "menu",
  running: "playing",
  paused: "paused",
  over: "over",
};

/** 接入趣游盒子宿主：同步状态/分数，响应暂停、继续、重开指令 */
export const bridge = bindGameBridge("snake", useGame, {
  mapping: {
    state: (s) => STATE_MAP[s.status],
    score: (s) => s.score,
    best: (s) => s.best,
  },
  onCommand(command) {
    const store = useGame.getState();
    switch (command.type) {
      case "pause":
        if (store.status === "running") store.togglePause();
        break;
      case "resume":
        if (store.status === "paused") store.togglePause();
        break;
      case "restart":
        store.start();
        break;
      default:
        break;
    }
  },
});