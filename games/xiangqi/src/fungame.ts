import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n.ts";
import { setPersistHook, useGame } from "./game/store.ts";
import type { Phase } from "./game/types.ts";

const STATE_MAP: Record<Phase, PlayState> = {
  menu: "menu",
  playing: "playing",
  paused: "paused",
  over: "over",
};

/** 接入趣游盒子宿主：楚河汉界 · 3D 中国象棋（对弈类，不计分） */
export const bridge = bindGameBridge("xiangqi", useGame, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: () => 0,
    extra: (s) => ({
      moves: s.moveCount,
      winner: s.result?.winner ?? 0,
      hintsLeft: s.hintsLeft,
    }),
  },
  onCommand(command) {
    const store = useGame.getState();
    switch (command.type) {
      case "init":
        i18n.setLocale(command.settings.locale);
        store.applyMuted(command.settings.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      case "setMute":
        store.applyMuted(command.muted);
        break;
      case "pause":
        store.pause();
        break;
      case "resume":
        store.resume();
        break;
      case "restart":
        store.restart();
        break;
      default:
        break;
    }
  },
});

setPersistHook((data) => bridge.persistSave(data));
