import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { initSession, retry, setMuted, startSelected, togglePause, toMenu } from "./game/session";
import { recordKey } from "./game/records";
import { useGameStore, type Phase } from "./game/store";

const STATE_MAP: Record<Phase, PlayState> = {
  menu: "menu",
  countdown: "playing",
  playing: "playing",
  paused: "paused",
  over: "over",
};

/** 接入趣游盒子宿主：节奏星球 · 3D 太空演唱会音乐节奏（按分数计） */
export const bridge = bindGameBridge("rhythm", useGameStore, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: (s) => s.score,
    best: (s) => s.records[recordKey(s.songId, s.difficulty)]?.score ?? 0,
    extra: (s) => ({ combo: s.combo, accuracy: s.accuracy, hard: s.difficulty === "hard" ? 1 : 0 }),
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
        if (s.phase === "menu") void startSelected();
        else if (s.phase === "over" || s.phase === "paused" || s.phase === "countdown") {
          if (s.phase === "paused" || s.phase === "over") retry();
          else toMenu();
        }
        break;
      default:
        break;
    }
  },
});

initSession();
