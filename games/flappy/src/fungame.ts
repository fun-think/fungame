import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { sfx } from "./game/audio";
import { i18n } from "./game/i18n";
import { useGame } from "./game/store";

function mapState(s: { phase: string; settled: boolean; paused: boolean }): PlayState {
  if (s.phase === "ready") return "menu";
  if (s.phase === "dead") return s.settled ? "over" : "playing";
  return s.paused ? "paused" : "playing";
}

function applyMute(muted: boolean) {
  useGame.getState().setMuted(muted);
  sfx.setMuted(muted);
}

/** 接入趣游盒子宿主：WINGDASH · 扑翼飞行 */
export const bridge = bindGameBridge("flappy", useGame, {
  mapping: {
    state: (s) => mapState(s),
    score: (s) => s.score,
    best: (s) => s.best,
  },
  onCommand(command) {
    const store = useGame.getState();
    switch (command.type) {
      case "pause":
        if (store.phase === "playing") store.setPaused(true);
        break;
      case "resume":
        if (store.paused) store.setPaused(false);
        break;
      case "setMute":
        applyMute(command.muted);
        break;
      case "init":
        i18n.setLocale(command.settings.locale);
        if (store.muted !== command.settings.muted) applyMute(command.settings.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      default:
        break;
    }
  },
});