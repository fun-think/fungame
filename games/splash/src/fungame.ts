import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { initSession, retryRun, setMuted, startRun, togglePause, toMenu } from "./game/session";
import { useGameStore, type Phase } from "./game/store";

const STATE_MAP: Record<Phase, PlayState> = {
  menu: "menu",
  playing: "playing",
  paused: "paused",
  over: "over",
};

initSession();

/** 接入趣游盒子宿主：浪花滑道 · SPLASH RUSH 3D（按分数计） */
export const bridge = bindGameBridge("splash", useGameStore, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: (s) => s.score,
    best: (s) => s.best.score,
    extra: (s) => ({ distance: s.distance, starfish: s.starfish, maxCombo: s.maxCombo }),
  },
  onCommand(command) {
    const s = useGameStore.getState();
    switch (command.type) {
      case "init":
        i18n.setLocale(command.settings.locale);
        initSession();
        setMuted(command.settings.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      case "setMute":
        setMuted(command.muted);
        break;
      case "pause":
        if (s.phase === "playing") togglePause();
        break;
      case "resume":
        if (s.phase === "paused") togglePause();
        break;
      case "restart":
        if (s.phase === "menu") startRun();
        else if (s.phase === "paused" || s.phase === "over") retryRun();
        else if (s.phase === "playing") retryRun();
        else toMenu();
        break;
      default:
        break;
    }
  },
});
