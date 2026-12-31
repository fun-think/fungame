import { create } from "zustand";
import type {
  Callout,
  CompassItem,
  Difficulty,
  FeedItem,
  HitFeedback,
  Marker,
  OutpostBrief,
  OutpostId,
  PerkId,
  Phase,
  PromptInfo,
  ResultSummary,
  WeaponId,
} from "./types";

export interface WeaponHud {
  id: WeaponId;
  owned: boolean;
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadPct: number;
}

export interface BossHud {
  hp: number;
  maxHp: number;
  phase2: boolean;
}

export interface AlarmHud {
  outpost: OutpostId;
  timeLeft: number;
  waveNow: boolean;
}

export interface StealthHud {
  awareness: number;
  hidden: boolean;
  combat: boolean;
}

export interface GameStore {
  phase: Phase;
  difficulty: Difficulty;
  best: number;
  muted: boolean;
  pointerLocked: boolean;

  hp: number;
  maxHp: number;
  medkits: number;
  maxMedkits: number;
  firebombs: number;
  maxFirebombs: number;

  weaponSlots: WeaponHud[];
  slot: WeaponId;
  ads: boolean;
  binoc: boolean;
  crouch: boolean;
  reloadPct: number;

  xp: number;
  level: number;
  xpNext: number;
  xpFloor: number;

  outposts: OutpostBrief[];
  stealth: StealthHud;
  alarm: AlarmHud | null;
  prompt: PromptInfo | null;
  markers: Marker[];
  compass: CompassItem[];
  tagged: number;

  hit: HitFeedback | null;
  hurt: { id: number; dirDeg: number } | null;
  callout: Callout | null;
  feed: FeedItem[];
  perkOptions: PerkId[] | null;
  ownedPerks: PerkId[];
  boss: BossHud | null;
  revivePrompt: boolean;
  canRevive: boolean;
  reviveBusy: boolean;
  result: ResultSummary | null;
  time: number;
  kills: number;
  /** 视角朝向（弧度，0 = 正北） */
  heading: number;

  patch: (patch: Partial<GameStore>) => void;
  pushFeed: (item: FeedItem) => void;
  removeFeed: (id: number) => void;
  showCallout: (c: Callout) => void;
  clearCallout: (id: number) => void;
}

export const useGameStore = create<GameStore>((set) => ({
  phase: "menu",
  difficulty: "veteran",
  best: 0,
  muted: false,
  pointerLocked: false,

  hp: 100,
  maxHp: 100,
  medkits: 2,
  maxMedkits: 4,
  firebombs: 1,
  maxFirebombs: 3,

  weaponSlots: [],
  slot: "rifle",
  ads: false,
  binoc: false,
  crouch: false,
  reloadPct: 0,

  xp: 0,
  level: 1,
  xpNext: 300,
  xpFloor: 0,

  outposts: [],
  stealth: { awareness: 0, hidden: true, combat: false },
  alarm: null,
  prompt: null,
  markers: [],
  compass: [],
  tagged: 0,

  hit: null,
  hurt: null,
  callout: null,
  feed: [],
  perkOptions: null,
  ownedPerks: [],
  boss: null,
  revivePrompt: false,
  canRevive: true,
  reviveBusy: false,
  result: null,
  time: 0,
  kills: 0,
  heading: 0,

  patch: (p) => set(p),
  pushFeed: (item) => set((s) => ({ feed: [...s.feed.slice(-4), item] })),
  removeFeed: (id) => set((s) => ({ feed: s.feed.filter((f) => f.id !== id) })),
  showCallout: (c) => set({ callout: c }),
  clearCallout: (id) => set((s) => (s.callout?.id === id ? { callout: null } : {})),
}));
