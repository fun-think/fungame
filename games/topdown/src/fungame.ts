import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { initSession, setMuted, startRun, togglePause } from "./game/session";
import { useGameStore, type Phase } from "./game/store";

const STATE_MAP: Record<Phase, PlayState> = {
  menu: "menu",
  playing: "playing",
  paused: "paused",
  over: "over",
};

/** 接入趣游盒子宿主：星野大割草 · MOWSTAR 3D（按分数计）。 */
export const bridge = bindGameBridge("topdown", useGameStore, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: (s) => s.result?.score ?? s.score,
    best: (s) => s.best,
    extra: (s) => ({
      kills: s.result?.kills ?? s.kills,
      level: s.result?.level ?? s.level,
      time: Math.round(s.result?.time ?? s.time),
      won: s.result?.victory ? 1 : 0,
      hasNext: 0,
    }),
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
        startRun();
        break;
      default:
        break;
    }
  },
});

initSession();
