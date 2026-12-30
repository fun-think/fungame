import { create } from "zustand";
import type { Card } from "./engine";
import type { PassiveId, WeaponId } from "./constants";

export type Phase = "menu" | "playing" | "paused" | "over";
export type ToastTone = "gold" | "red" | "cyan" | "green";
export type FlashKind = "hurt" | "ult" | "boss" | "level" | "victory" | "dead";

export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

export interface Flash {
  id: number;
  kind: FlashKind;
}

export interface BossInfo {
  name: string;
  hp: number;
  maxHp: number;
  final: boolean;
}

export interface ResultInfo {
  victory: boolean;
  reason: "boss" | "dawn" | "dead";
  score: number;
  best: number;
  newBest: boolean;
  time: number;
  level: number;
  kills: number;
  maxCombo: number;
  elitesKilled: number;
  bossesKilled: number;
  damageDealt: number;
  damageTaken: number;
  ultUses: number;
  cardsTaken: number;
  weapons: Record<WeaponId, number>;
  passives: Record<PassiveId, number>;
}

interface GameStore {
  phase: Phase;
  best: number;
  muted: boolean;
  score: number;
  time: number;
  chapter: number;
  chapterName: string;
  chapterEn: string;
  chapterColor: string;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNeed: number;
  kills: number;
  combo: number;
  comboT: number;
  comboMult: number;
  ult: number;
  ultReady: boolean;
  dashCd: number;
  dashCdMax: number;
  dashActive: boolean;
  enemies: number;
  boss: BossInfo | null;
  weapons: Record<WeaponId, number>;
  passives: Record<PassiveId, number>;
  cards: Card[];
  levelUpOpen: boolean;
  pendingLevelUps: number;
  toast: Toast | null;
  flash: Flash | null;
  result: ResultInfo | null;
  setPhase: (phase: Phase) => void;
  patch: (patch: Partial<GameStore>) => void;
  say: (text: string, tone?: ToastTone) => void;
  triggerFlash: (kind: FlashKind) => void;
  openCards: (cards: Card[]) => void;
  closeCards: () => void;
}

const EMPTY_WEAPONS: Record<WeaponId, number> = { orbit: 1, bolt: 1, nova: 0, meteor: 0 };
const EMPTY_PASSIVES: Record<PassiveId, number> = { speed: 0, vitality: 0, magnet: 0, crit: 0, power: 0, haste: 0 };

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "menu",
  best: 0,
  muted: false,
  score: 0,
  time: 0,
  chapter: 1,
  chapterName: "初露锋芒",
  chapterEn: "RISING TIDE",
  chapterColor: "#a3e635",
  hp: 100,
  maxHp: 100,
  level: 1,
  xp: 0,
  xpNeed: 8,
  kills: 0,
  combo: 0,
  comboT: 0,
  comboMult: 1,
  ult: 0,
  ultReady: false,
  dashCd: 0,
  dashCdMax: 1.9,
  dashActive: false,
  enemies: 0,
  boss: null,
  weapons: { ...EMPTY_WEAPONS },
  passives: { ...EMPTY_PASSIVES },
  cards: [],
  levelUpOpen: false,
  pendingLevelUps: 0,
  toast: null,
  flash: null,
  result: null,
  setPhase: (phase) => set({ phase }),
  patch: (patch) => set(patch),
  say: (text, tone = "gold") => set({ toast: { text, id: (get().toast?.id ?? 0) + 1, tone } }),
  triggerFlash: (kind) => set({ flash: { id: (get().flash?.id ?? 0) + 1, kind } }),
  openCards: (cards) => set({ cards, levelUpOpen: true }),
  closeCards: () => set({ cards: [], levelUpOpen: false }),
}));
