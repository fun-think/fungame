import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { applyRemoteSave, initSession, pauseRun, resumeRun, retryRun, setAdRequester, setMuted, startFromMenu } from "./game/session";
import { useGameStore, type RiftStore } from "./game/store";

const STATE_MAP: Record<RiftStore["phase"], PlayState> = {
  menu: "menu",
  playing: "playing",
  paused: "paused",
  over: "over",
};

initSession();

/** 接入趣游盒子宿主：裂隙突袭 · RIFT RAID 3D（按分数计；云存档保存元进度与最高分） */
export const bridge = bindGameBridge("rift", useGameStore, {
  mapping: {
    state: (s) => STATE_MAP[s.phase],
    score: (s) => s.result?.score ?? s.score,
    best: (s) => s.best,
    extra: (s) => ({
      floor: s.result?.floor ?? s.floor,
      room: s.result?.room ?? s.room,
      kills: s.result?.kills ?? s.kills,
      headshots: s.result?.headshots ?? s.headshots,
    }),
  },
  onCommand(command) {
    const s = useGameStore.getState();
    switch (command.type) {
      case "init":
        initSession();
        setMuted(command.settings.muted);
        if (command.save) applyRemoteSave(command.save);
        break;
      case "setMute":
        setMuted(command.muted);
        break;
      case "pause":
        if (s.phase === "playing") pauseRun();
        break;
      case "resume":
        if (s.phase === "paused") resumeRun();
        break;
      case "restart":
        if (s.phase === "menu") startFromMenu();
        else retryRun();
        break;
      default:
        break;
    }
  },
});

setAdRequester((placement) => bridge.requestRewardedAd(placement));

// 元进度 / 最高分变化时写入宿主云存档
let lastSave = "";
useGameStore.subscribe((s) => {
  if (s.phase === "menu") return;
  const payload = { meta: s.meta, best: s.best, bestKills: s.bestKills };
  const key = JSON.stringify(payload);
  if (key === lastSave) return;
  lastSave = key;
  bridge.persistSave(payload);
});
