import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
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
    } else if (command.type === "setLocale") {
      i18n.setLocale(command.locale);
    } else if (command.type === "init") {
      i18n.setLocale(command.settings.locale);
      if (store.muted !== command.settings.muted) store.toggleMute();
    }
  },
});