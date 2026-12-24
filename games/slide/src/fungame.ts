import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { telemetry } from "./game/runtime";
import { useUI } from "./game/store";

function mapState(s: { phase: string; paused: boolean }): PlayState {
  switch (s.phase) {
    case "menu":
      return "menu";
    case "dead":
    case "finished":
      return "over";
    default:
      return s.paused ? "paused" : "playing";
  }
}

/** 接入趣游盒子宿主：SKYSLIDE 云端滑梯 */
export const bridge = bindGameBridge("slide", useUI, {
  mapping: {
    state: (s) => mapState(s),
    score: (s) => (s.phase === "finished" ? s.finalScore : s.finalScore || Math.round(telemetry.score)),
    best: (s) => s.best,
    extra: (s) => ({ combo: s.combo, multiplier: s.multiplier }),
  },
  onCommand(command) {
    const store = useUI.getState();
    switch (command.type) {
      case "pause":
        if (store.phase === "riding" && !store.paused) store.setPaused(true);
        break;
      case "resume":
        if (store.paused) store.setPaused(false);
        break;
      case "restart":
        store.start();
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