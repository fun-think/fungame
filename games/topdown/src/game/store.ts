import { create } from "zustand";
import type { UpgradeOffer } from "./upgrades";
import type { HudSnapshot } from "./world";
import { resetWorld, world } from "./instance";

export type Phase = "title" | "playing" | "levelup" | "paused" | "gameover" | "victory";

const BEST_KEY = "neon-horde-best";

function loadBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* private mode */
  }
}

export function scoreOf(hud: HudSnapshot): number {
  return Math.round(hud.time) + hud.kills * 2 + hud.level * 15;
}

interface GameState extends HudSnapshot {
  phase: Phase;
  offers: UpgradeOffer[];
  best: number;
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
  openLevelUp: (offers: UpgradeOffer[]) => void;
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
  weapons: [],
  passives: [],
};

export const useGame = create<GameState>((set, get) => ({
  ...emptyHud,
  phase: "title",
  offers: [],
  best: loadBest(),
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
    });
  },

  choose: (index) => {
    world.chooseUpgrade(index);
    const offers = world.offers.length > 0 ? [...world.offers] : [];
    set({
      offers,
      phase: offers.length > 0 ? "levelup" : "playing",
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
    if (isNewBest) saveBest(score);
    set({
      ...hud,
      phase: world.victory ? "victory" : "gameover",
      lastScore: score,
      isNewBest,
      best: Math.max(state.best, score),
      offers: [],
    });
  },

  syncHud: (hud) => {
    set({ ...hud });
  },

  openLevelUp: (offers) => {
    set({ phase: "levelup", offers, ...world.hud() });
  },

  alertBoss: () => set({ bossAlert: get().bossAlert + 1 }),

  toggleMute: () => set({ muted: !get().muted }),
}));
