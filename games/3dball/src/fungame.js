import { bindGameBridge } from "@fungame/game-sdk";
import { audio } from "./game/audio";
import { i18n } from "./game/i18n";
import { PHASE, useGame } from "./game/store";

const STATE_MAP = {
  [PHASE.INIT]: "menu",
  [PHASE.READY]: "menu",
  [PHASE.PLAYING]: "playing",
  [PHASE.GAMEOVER]: "over",
};

/** 接入趣游盒子宿主：滚球奇旅 */
bindGameBridge("3dball", useGame, {
  mapping: {
    state: (s) => STATE_MAP[s.phase] ?? "menu",
    score: (s) => s.coins,
    extra: (s) => ({ elapsed: Math.round(s.elapsed), runs: s.runId }),
  },
  onCommand(command) {
    switch (command.type) {
      case "init":
        i18n.setLocale(command.settings.locale);
        audio.setMuted(command.settings.muted);
        break;
      case "setMute":
        audio.setMuted(command.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      case "restart":
        useGame.getState().restart();
        break;
      default:
        break;
    }
  },
});
