import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { i18n } from "./game/i18n";
import { initSession, retryRun, setAdRequester, setMuted, togglePause } from "./game/session";
import { useGameStore, type GameStore } from "./game/store";
import type { Phase } from "./game/types";

const STATE_MAP: Record<Phase, PlayState> = {
  menu: "menu",
  playing: "playing",
  paused: "paused",
  over: "over",
};

const RANK_NUM = { S: 4, A: 3, B: 2, C: 1 } as const;

/** 接入趣游盒子宿主：荒岛英雄 · ISLAND HERO（按 XP 计分）。 */
export const bridge = bindGameBridge<GameStore>("island", useGameStore, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: (s) => s.result?.score ?? s.xp,
    best: (s) => s.best,
    extra: (s) => ({
      kills: s.result?.kills ?? s.kills,
      headshots: s.result?.headshots ?? 0,
      stealthKills: s.result?.stealthKills ?? 0,
      outposts: s.result?.outposts ?? 0,
      silentOutposts: s.result?.silentOutposts ?? 0,
      time: Math.round(s.result?.time ?? s.time),
      won: s.result?.victory ? 1 : 0,
      rank: s.result ? RANK_NUM[s.result.rank] : 0,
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
        if (s.phase === "playing" && !s.perkOptions && !s.revivePrompt) togglePause();
        break;
      case "resume":
        if (s.phase === "paused") togglePause();
        break;
      case "restart":
        retryRun();
        break;
      default:
        break;
    }
  },
});

setAdRequester((placement) => bridge.requestRewardedAd(placement));
initSession();
