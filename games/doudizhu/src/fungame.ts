import { bindGameBridge } from "@fungame/game-sdk";
import { HUMAN } from "./game/engine.ts";
import { i18n } from "./game/i18n.ts";
import { setPersistHook, useGame } from "./game/store.ts";

/** 接入趣游盒子宿主：茶馆斗地主（单局赢豆计分，落败为 0） */
export const bridge = bindGameBridge("doudizhu", useGame, {
  mapping: {
    state: (s) => s.phase,
    score: (s) => s.result?.score ?? 0,
    best: (s) => s.stats.bestWin,
    extra: (s) => {
      const r = s.result;
      if (!r) return undefined;
      return {
        won: r.humanWon ? 1 : 0,
        coins: r.humanCoins,
        bid: r.bid,
        multiplier: r.multiplier,
        bombs: r.bombs,
        landlord: r.landlord === HUMAN ? 1 : 0,
        spring: r.springKind === "none" ? 0 : 1,
      };
    },
  },
  onCommand(command) {
    const store = useGame.getState();
    switch (command.type) {
      case "init":
        i18n.setLocale(command.settings.locale);
        store.applyMuted(command.settings.muted);
        if (command.save) store.importSave(command.save);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      case "restore":
        store.importSave(command.data);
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
      case "nextLevel":
        store.restart();
        break;
      default:
        break;
    }
  },
});

setPersistHook((data) => bridge.persistSave(data));
