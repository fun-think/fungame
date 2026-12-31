import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { sfx } from "./game/sfx";
import { useGame } from "./game/store";

function mapState(s: { phase: string }): PlayState {
  if (s.phase === "failed" || s.phase === "finished") return "over";
  return "playing";
}

function applyMute(muted: boolean) {
  sfx.setMuted(muted);
}

/** 接入趣游盒子宿主：弹弓小鸟 */
export const bridge = bindGameBridge("bird", useGame, {
  mapping: {
    state: (s) => mapState(s),
    score: (s) => s.score,
    extra: (s) => ({ level: s.levelIndex + 1, pigs: s.pigsLeft, birds: s.birdsLeft }),
  },
  onCommand(command) {
    const store = useGame.getState();
    switch (command.type) {
      case "restart":
        store.restartGame();
        break;
      case "setMute":
        applyMute(command.muted);
        break;
      case "init":
        i18n.setLocale(command.settings.locale);
        applyMute(command.settings.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      default:
        break;
    }
  },
});
