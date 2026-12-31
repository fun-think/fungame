import { bindGameBridge } from "@fungame/game-sdk";
import { setMuted } from "./game/audio";
import { i18n } from "./game/i18n";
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
    switch (command.type) {
      case "init":
        i18n.setLocale(command.settings.locale);
        setMuted(Boolean(command.settings.muted));
        break;
      case "setMute":
        setMuted(Boolean(command.muted));
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      case "restart":
        useGame.getState().start();
        break;
      default:
        break;
    }
  },
});
