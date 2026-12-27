import { create } from "zustand";
import type { UpgradeOffer } from "./upgrades";
import { scoreOf, type HudSnapshot } from "./world";
import { resetWorld, world } from "./instance";

export { scoreOf };

export type Phase = "title" | "playing" | "paused" | "gameover" | "victory";

const BEST_KEY = "neon-horde-best";
const BEST_COMBO_KEY = "neon-horde-best-combo";

function loadNum(key: string): number {
  try {
    return Number(localStorage.getItem(key) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function saveNum(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* private mode */
  }
}

interface GameState extends HudSnapshot {
  phase: Phase;
  offers: UpgradeOffer[];
  best: number;
  /** 历史最高连杀 */
  bestCombo: number;
  isNewCombo: boolean;
  muted: boolean;
  lastScore: number;
  isNewBest: boolean;
  runId: number;
  bossAlert: number;
  startRun: () => void;
  choose: (index: number) => void;
  pause: () => void;
  resume: () => void;
  toTitle: () => void;
  finish: () => void;
  syncHud: (hud: HudSnapshot) => void;
  /** 同步当前升级装配卡片（不改变 phase，不暂停战斗） */
  syncOffers: (offers: UpgradeOffer[], round: number) => void;
  alertBoss: () => void;
  toggleMute: () => void;
}

const emptyHud: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  level: 1,
  xp: 0,
  xpNext: 10,
  time: 0,
  kills: 0,
  dash: 1,
  bossHp: null,
  enemies: 0,
  combo: 0,
  maxCombo: 0,
  comboTime: 0,
  frenzy: false,
  weapons: [],
  passives: [],
  offerLeft: 0,
  offerRound: 0,
};

export const useGame = create<GameState>((set, get) => ({
  ...emptyHud,
  phase: "title",
  offers: [],
  best: loadNum(BEST_KEY),
  bestCombo: loadNum(BEST_COMBO_KEY),
  isNewCombo: false,
  muted: false,
  lastScore: 0,
  isNewBest: false,
  runId: 0,
  bossAlert: 0,

  startRun: () => {
    resetWorld();
    set({
      ...world.hud(),
      phase: "playing",
      offers: [],
      runId: get().runId + 1,
      lastScore: 0,
      isNewBest: false,
      isNewCombo: false,
    });
  },

  choose: (index) => {
    world.chooseUpgrade(index);
    set({
      offers: world.offers.length > 0 ? [...world.offers] : [],
      ...world.hud(),
    });
  },

  pause: () => {
    if (get().phase === "playing") set({ phase: "paused" });
  },

  resume: () => {
    if (get().phase === "paused") set({ phase: "playing" });
  },

  toTitle: () => {
    set({ ...emptyHud, phase: "title", offers: [] });
  },

  finish: () => {
    const state = get();
    const hud = world.hud();
    const score = scoreOf(hud);
    const isNewBest = score > state.best;
    if (isNewBest) saveNum(BEST_KEY, score);
    const bestCombo = Math.max(state.bestCombo, hud.maxCombo);
    const isNewCombo = hud.maxCombo > state.bestCombo && hud.maxCombo > 0;
    if (isNewCombo) saveNum(BEST_COMBO_KEY, hud.maxCombo);
    set({
      ...hud,
      phase: world.victory ? "victory" : "gameover",
      lastScore: score,
      isNewBest,
      isNewCombo,
      best: Math.max(state.best, score),
      bestCombo,
      offers: [],
      offerLeft: 0,
    });
  },

  syncHud: (hud) => {
    set({ ...hud });
  },

  syncOffers: (offers, round) => {
    set({ offers, offerRound: round });
  },

  alertBoss: () => set({ bossAlert: get().bossAlert + 1 }),

  toggleMute: () => set({ muted: !get().muted }),
}));
