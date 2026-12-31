import { bindGameBridge } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import {
  applyHostMuted,
  hostNextLevel,
  hostRestart,
  importSave,
  initSession,
  pause,
  resume,
  setPersistHook,
} from "./game/session";
import { useGame } from "./game/store";

initSession();

/** 接入趣游盒子宿主：星环飞车（累计星环积分，单场 / 四场大奖赛） */
export const bridge = bindGameBridge("kart", useGame, {
  mapping: {
    state: (s) => s.phase,
    score: (s) => s.liveScore,
    best: (s) => s.records.bestScore,
    extra: (s): Record<string, number> => {
      const f = s.finalResult;
      if (f) {
        return {
          place: f.place,
          won: f.place === 1 ? 1 : 0,
          gp: f.mode === "gp" ? 1 : 0,
          drifts: f.totalDrifts,
          tricks: f.totalTricks,
          hits: f.totalHits,
          cc: f.cc,
        };
      }
      const r = s.raceResult;
      if (r) {
        const me = r.rows.find((row) => row.isPlayer);
        return {
          place: r.playerPlace,
          won: r.playerPlace === 1 ? 1 : 0,
          gp: r.mode === "gp" ? 1 : 0,
          drifts: me?.drifts ?? 0,
          tricks: me?.tricks ?? 0,
          hits: me?.hits ?? 0,
          cc: r.cc,
        };
      }
      return { place: 0, won: 0, gp: 0, drifts: 0, tricks: 0, hits: 0, cc: s.setup.cc };
    },
  },
  onCommand(command) {
    switch (command.type) {
      case "init":
        i18n.setLocale(command.settings.locale);
        if (command.save) importSave(command.save);
        applyHostMuted(command.settings.muted);
        break;
      case "restore":
        importSave(command.data);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      case "setMute":
        applyHostMuted(command.muted);
        break;
      case "pause":
        pause();
        break;
      case "resume":
        resume();
        break;
      case "restart":
        hostRestart();
        break;
      case "nextLevel":
        hostNextLevel();
        break;
      default:
        break;
    }
  },
});

setPersistHook((data) => bridge.persistSave(data));
