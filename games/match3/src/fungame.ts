import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { useGameStore, type GameStore } from "./game/store";

/** 接入趣游盒子宿主：归位小屋 · 3D 收纳三消 */
function mapState(store: GameStore): PlayState {
  switch (store.game.phase) {
    case "menu":
      return "menu";
    case "playing":
    case "roomClear":
      return "playing";
    case "paused":
      return "paused";
    default:
      return "over";
  }
}

export const bridge = bindGameBridge("match3", useGameStore, {
  mapping: {
    state: mapState,
    score: (s) => s.game.score,
    best: (s) => s.best,
    extra: (s) => ({ room: s.game.roomIndex + 1, cleared: s.game.cleared }),
  },
  onCommand(command) {
    const store = useGameStore.getState();
    switch (command.type) {
      case "pause":
        store.pause();
        break;
      case "resume":
        store.resume();
        break;
      case "restart":
        store.restartGame();
        break;
      case "setMute":
        store.setMuted(command.muted);
        break;
      case "init":
        i18n.setLocale(command.settings.locale);
        store.setMuted(command.settings.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      default:
        break;
    }
  },
});
