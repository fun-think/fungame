import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { initSession, setMuted, startMatch, togglePause } from "./game/session";
import { useGameStore, type Phase } from "./game/store";

const STATE_MAP: Record<Phase, PlayState> = {
  menu: "menu",
  playing: "playing",
  paused: "paused",
  over: "over",
};

/** 接入趣游盒子宿主：焰雷对决 · BLAZE & THUNDER 3D（按分数计）。 */
export const bridge = bindGameBridge("fighter", useGameStore, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: (s) => s.result?.score ?? 0,
    best: (s) => s.best,
    extra: (s) => ({
      won: s.result?.playerWon ? 1 : 0,
      rounds: s.result?.roundsWon[0] ?? 0,
      combo: s.result?.maxCombo ?? 0,
      difficulty: s.difficulty === "rookie" ? 1 : s.difficulty === "fighter" ? 2 : 3,
      mode: s.mode === "cpu" ? 1 : 2,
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
        startMatch();
        break;
      default:
        break;
    }
  },
});

initSession();
