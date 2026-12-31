import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { initSession, setMuted, startRun, togglePause } from "./game/session";
import { useGameStore, type Phase } from "./game/store";

const STATE_MAP: Record<Phase, PlayState> = {
  menu: "menu",
  intro: "playing",
  playing: "playing",
  paused: "paused",
  clear: "playing",
  gameover: "over",
  victory: "over",
};

/** 接入趣游盒子宿主：四叶草奇旅 · 3D 卡通横版平台冒险（按分数计） */
export const bridge = bindGameBridge("clover", useGameStore, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: (s) => s.score,
    best: (s) => s.best,
    extra: (s) => ({ coins: s.coins, level: s.levelIndex + 1, lives: s.lives }),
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
        startRun(0);
        break;
      default:
        break;
    }
  },
});

initSession();
