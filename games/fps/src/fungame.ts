import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGameStore } from "./game/store";

function mapState(phase: string): PlayState {
  switch (phase) {
    case "title":
      return "menu";
    case "paused":
      return "paused";
    case "results":
      return "over";
    default:
      return "playing";
  }
}

/** 接入趣游盒子宿主：LAST SHIFT · 最后一班（第一人称射击生存） */
export const bridge = bindGameBridge("fps", useGameStore, {
  mapping: {
    state: (s) => mapState(s.phase),
    score: (s) => s.score,
    best: (s) => s.bestScore,
    extra: (s) => ({ wave: s.wave, kills: s.stats.kills, headshots: s.stats.headshotKills }),
  },
  onCommand(command) {
    const store = useGameStore.getState();
    switch (command.type) {
      case "pause":
        store.pause();
        break;
      case "resume":
        store.resume();
        break;
      case "restart":
        store.startRun();
        break;
      case "setMute":
        store.setSettings({ masterVolume: command.muted ? 0 : 70 });
        break;
      case "init":
        if (command.settings.muted && store.settings.masterVolume > 0) {
          store.setSettings({ masterVolume: 0 });
        }
        break;
      default:
        break;
    }
  },
});

/* 结算时上报云端存档（最高分 + 设置） */
let lastPhase = useGameStore.getState().phase;
useGameStore.subscribe((state) => {
  if (state.phase !== lastPhase) {
    lastPhase = state.phase;
    if (state.phase === "results") {
      bridge.persistSave({ bestScore: state.bestScore, settings: state.settings });
    }
  }
});