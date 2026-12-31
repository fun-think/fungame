import { bindGameBridge, type PlayState } from "@fungame/game-sdk";
import { audio } from "./game/audio";
import { LEVELS } from "./game/config";
import { i18n } from "./game/i18n";
import { useGameStore } from "./game/store";

function mapState(status: string): PlayState {
  switch (status) {
    case "menu":
      return "menu";
    case "paused":
      return "paused";
    case "won":
    case "lost":
      return "over";
    default:
      return "playing";
  }
}

/** 存档里只保存关卡进度 */
interface ZombieProgressSave {
  level?: number;
  maxLevel?: number;
}

function parseProgress(save: unknown): { level: number; maxLevel: number } | null {
  if (!save || typeof save !== "object") return null;
  const raw = save as ZombieProgressSave;
  const hasMax = typeof raw.maxLevel === "number" && Number.isFinite(raw.maxLevel);
  const hasLevel = typeof raw.level === "number" && Number.isFinite(raw.level);
  if (!hasMax && !hasLevel) return null;
  const maxLevel = hasMax ? Math.floor(raw.maxLevel as number) : 0;
  const level = hasLevel ? Math.floor(raw.level as number) : maxLevel;
  return { level, maxLevel };
}

/** 接入趣游盒子宿主：植物守卫战（3D 草坪塔防，按通关关卡数计进度） */
export const bridge = bindGameBridge("zombie", useGameStore, {
  mapping: {
    state: (s) => mapState(s.status),
    score: (s) => (s.status === "won" ? s.level + 1 : s.level),
    extra: (s) => ({
      wave: s.wave,
      maxLevel: s.maxLevel,
      sun: s.sun,
      level: s.level,
      won: s.status === "won" ? 1 : 0,
      hasNext: s.status === "won" && s.level + 1 < LEVELS.length ? 1 : 0,
    }),
  },
  onCommand(command) {
    const store = useGameStore.getState();
    switch (command.type) {
      case "init": {
        i18n.setLocale(command.settings.locale);
        audio.setMuted(Boolean(command.settings?.muted));
        const progress = parseProgress(command.save);
        if (progress) store.restoreProgress(progress.level, progress.maxLevel);
        break;
      }
      case "setMute":
        audio.setMuted(command.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      case "pause":
        store.pause();
        break;
      case "resume":
        store.resume();
        break;
      case "restart":
        store.start();
        break;
      case "nextLevel":
        // 结算画面点「进入下一关」：直接切到下一关开打，不用刷新重载回第一关
        if (store.status === "won" && store.level + 1 < LEVELS.length) {
          store.start(store.level + 1);
        }
        break;
      default:
        break;
    }
  },
});

// 关卡进度自动写入云存档：重开 / 刷新后从当前进度继续，而不是每次都回到第一关
useGameStore.subscribe((state, prev) => {
  if (state.level === prev.level && state.maxLevel === prev.maxLevel) return;
  // 刚通关时把存档进度写成下一关，重开即可直接看到「继续下一关」
  const level = state.status === "won" ? Math.min(state.level + 1, LEVELS.length - 1) : state.level;
  bridge.persistSave({ level, maxLevel: state.maxLevel });
});
