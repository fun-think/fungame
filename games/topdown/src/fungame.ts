import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { scoreOf, useGame } from "./game/store";

function mapState(s: { phase: string }): PlayState {
  switch (s.phase) {
    case "title":
      return "menu";
    case "paused":
      return "paused";
    case "gameover":
    case "victory":
      return "over";
    default:
      return "playing";
  }
}

/** 接入趣游盒子宿主：NEON HORDE · 霓虹割草（俯视 3D 肉鸽） */
export const bridge = bindGameBridge("topdown", useGame, {
  mapping: {
    state: (s) => mapState(s),
    score: (s) => (s.phase === "title" ? 0 : s.phase === "gameover" || s.phase === "victory" ? s.lastScore : scoreOf(s)),
    best: (s) => s.best,
    extra: (s) => ({ kills: s.kills, level: s.level, time: Math.round(s.time) }),
  },
  onCommand(command) {
    const store = useGame.getState();
    switch (command.type) {
      case "pause":
        store.pause();
        break;
      case "resume":
        store.resume();
        break;
      case "restart":
        store.startRun();
        break;
      case "setMute":
        if (store.muted !== command.muted) store.toggleMute();
        break;
      case "init":
        if (store.muted !== command.settings.muted) store.toggleMute();
        break;
      default:
        break;
    }
  },
});