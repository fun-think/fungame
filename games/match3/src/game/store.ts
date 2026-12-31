import { create } from "zustand";
import { ITEM_META, type ItemKind } from "./items";
import { LEVELS } from "./rooms";
import {
  advanceRoom,
  createGame,
  createMenuState,
  pauseGame,
  pickItem as applyPick,
  restartRoom,
  resumeGame,
  startFromMenu,
  type GameState,
  type PickOutcome,
} from "./engine";
import { traySlotPosition } from "./layout";
import { addTrauma } from "./feel";
import { emitVfx } from "./vfxBus";
import * as sound from "./sound";

export interface Floater {
  id: number;
  /** i18n 文案键 */
  key: string;
  vars?: Record<string, string | number>;
  tone: "score" | "combo" | "bonus";
}

/** 已消除物品的视觉残留信息：在哪个托盘槽位做消散动画 */
export interface ClearingRecord {
  slot: number;
  kind: ItemKind;
}

export interface Toast {
  id: number;
  /** i18n 文案键 */
  key: string;
}

export interface GameStore {
  game: GameState;
  best: number;
  /** 刚刚结束的这一局是否刷新了历史最高 */
  isRecord: boolean;
  muted: boolean;
  floaters: Floater[];
  recentlyCleared: Record<string, ClearingRecord>;
  /** 因点到被压住的物品而短暂高亮的上层物品 */
  hinted: string[];
  /** 被点但不可拿取的物品，触发抖动 */
  blockedPulse: { id: string; nonce: number } | null;
  toast: Toast | null;

  startGame: () => void;
  pick: (id: string) => PickOutcome | null;
  nextRoom: () => void;
  retryRoom: () => void;
  restartGame: () => void;
  pause: () => void;
  resume: () => void;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
  removeFloater: (id: number) => void;
  finishPop: (id: string) => void;
  dismissToast: (id: number) => void;
}

const BEST_KEY = "fungame.match3.best";

function readBest(): number {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = raw ? Number(raw) : 0;
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

function writeBest(value: number): void {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // 隐私模式等场景忽略
  }
}

function transientReset() {
  return {
    floaters: [] as Floater[],
    recentlyCleared: {} as Record<string, ClearingRecord>,
    hinted: [] as string[],
    blockedPulse: null as { id: string; nonce: number } | null,
    toast: null as Toast | null,
    isRecord: false,
  };
}

let floaterSeq = 0;
let toastSeq = 0;
let pulseSeq = 0;

export const useGameStore = create<GameStore>((set, get) => ({
  game: createMenuState(LEVELS),
  best: typeof window === "undefined" ? 0 : readBest(),
  muted: false,
  ...transientReset(),

  startGame() {
    const { game } = get();
    if (game.phase !== "menu") return;
    sound.unlockAudio();
    sound.playClick();
    sound.setScene("playing");
    set({ game: startFromMenu(game), ...transientReset() });
  },

  pick(id) {
    const outer = get();
    if (outer.game.phase !== "playing") return null;

    const now = Date.now();
    const { state: next, outcome } = applyPick(outer.game, id, now);

    if (!outcome.ok) {
      if (outcome.reason === "blocked") {
        const toastId = ++toastSeq;
        set({
          hinted: outcome.blockers ?? [],
          blockedPulse: { id, nonce: ++pulseSeq },
          toast: { id: toastId, key: "toast.blocked" },
        });
        sound.playDenied();
        addTrauma(0.12);
        window.setTimeout(() => {
          if (get().hinted.length > 0) set({ hinted: [] });
        }, 900);
        window.setTimeout(() => {
          if (get().toast?.id === toastId) set({ toast: null });
        }, 1500);
      }
      return outcome;
    }

    const patch: Partial<GameStore> = { game: next, hinted: [], toast: null };

    if (outcome.matched) {
      const matched = outcome.matched;
      const cleared = { ...get().recentlyCleared };
      matched.ids.forEach((mid, index) => {
        cleared[mid] = { slot: matched.slots[index], kind: matched.kind };
      });
      patch.recentlyCleared = cleared;

      emitVfx({
        type: "match",
        kind: matched.kind,
        color: ITEM_META[matched.kind].tint,
        combo: matched.combo,
        positions: matched.slots.map((slot) => {
          const [x, y, z] = traySlotPosition(slot);
          return [x, y + 0.3, z] as [number, number, number];
        }),
      });

      const newFloaters: Floater[] = [];
      if (outcome.bonus) {
        newFloaters.push({
          id: ++floaterSeq,
          key: "floater.bonus",
          vars: { bonus: outcome.bonus },
          tone: "bonus",
        });
      }
      newFloaters.push({
        id: ++floaterSeq,
        key: matched.combo > 1 ? "floater.combo" : "floater.score",
        vars: { score: matched.score, combo: matched.combo },
        tone: matched.combo > 1 ? "combo" : "score",
      });
      patch.floaters = [...get().floaters, ...newFloaters];

      addTrauma(matched.combo > 1 ? 0.42 : 0.28);
      sound.playClear(matched.combo);

      for (const floater of newFloaters) {
        window.setTimeout(() => get().removeFloater(floater.id), 1300);
      }
      for (const mid of matched.ids) {
        window.setTimeout(() => get().finishPop(mid), 2600);
      }
    } else {
      sound.playPick(next.tray.length);
    }

    if (outcome.phase === "roomClear") {
      sound.playRoomClear();
      emitVfx({ type: "roomClear", origin: [0, 0.6, 0] });
    } else if (outcome.phase === "won") {
      sound.playWin();
      sound.setScene("over");
      emitVfx({ type: "win", origin: [0, 0.6, 0] });
    } else if (outcome.phase === "lost") {
      sound.playLose();
      sound.setScene("over");
      addTrauma(0.5);
    }

    if (next.phase === "won" || next.phase === "lost") {
      if (next.score > get().best) {
        patch.best = next.score;
        patch.isRecord = true;
        writeBest(next.score);
      }
    }

    set(patch);
    return outcome;
  },

  nextRoom() {
    const { game } = get();
    if (game.phase !== "roomClear") return;
    sound.unlockAudio();
    sound.playClick();
    sound.setScene("playing");
    set({ game: advanceRoom(game, LEVELS), ...transientReset() });
  },

  retryRoom() {
    sound.unlockAudio();
    sound.playClick();
    sound.setScene("playing");
    set({ game: restartRoom(get().game, LEVELS), ...transientReset() });
  },

  restartGame() {
    sound.unlockAudio();
    sound.playClick();
    sound.setScene("playing");
    set({ game: createGame(LEVELS, 0, 0, "playing"), ...transientReset() });
  },

  pause() {
    const { game } = get();
    if (game.phase !== "playing") return;
    sound.playClick();
    sound.setScene("paused");
    set({ game: pauseGame(game) });
  },

  resume() {
    const { game } = get();
    if (game.phase !== "paused") return;
    sound.playClick();
    sound.setScene("playing");
    set({ game: resumeGame(game) });
  },

  setMuted(muted) {
    sound.setAudioMuted(muted);
    set({ muted });
  },

  toggleMuted() {
    get().setMuted(!get().muted);
  },

  removeFloater(id) {
    set({ floaters: get().floaters.filter((floater) => floater.id !== id) });
  },

  finishPop(id) {
    const current = get().recentlyCleared;
    if (!(id in current)) return;
    const next = { ...current };
    delete next[id];
    set({ recentlyCleared: next });
  },

  dismissToast(id) {
    if (get().toast?.id === id) set({ toast: null });
  },
}));
