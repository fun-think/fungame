import { create } from "zustand";

export type GamePhase = "menu" | "playing" | "paused" | "dead";
export type WeaponKind = "rifle" | "pistol";

export const MAX_HP = 100;
export const MAG_SIZE = 30;
const RELOAD_MS = 1100;

let reloadTimer: number | null = null;

function clearReloadTimer() {
  if (reloadTimer !== null) {
    window.clearTimeout(reloadTimer);
    reloadTimer = null;
  }
}

interface GameState {
  phase: GamePhase;
  runId: number;
  hp: number;
  ammo: number;
  reloading: boolean;
  score: number;
  wave: number;
  kills: number;
  enemiesLeft: number;
  banner: string;
  bannerId: number;
  hitMarkerId: number;
  headshotMarkerId: number;
  damageId: number;
  muted: boolean;
  weapon: WeaponKind;
  start: () => void;
  pause: () => void;
  resume: () => void;
  damage: (amount: number) => void;
  heal: (amount: number) => void;
  addAmmo: (amount: number) => void;
  setWeapon: (weapon: WeaponKind) => void;
  shoot: () => boolean;
  reload: () => void;
  addKill: (points: number) => void;
  addScore: (points: number) => void;
  setWave: (wave: number) => void;
  setEnemiesLeft: (count: number) => void;
  setBanner: (text: string) => void;
  registerHit: (headshot: boolean) => void;
  toggleMuted: () => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: "menu",
  runId: 0,
  hp: MAX_HP,
  ammo: MAG_SIZE,
  reloading: false,
  score: 0,
  wave: 0,
  kills: 0,
  enemiesLeft: 0,
  banner: "",
  bannerId: 0,
  hitMarkerId: 0,
  headshotMarkerId: 0,
  damageId: 0,
  muted: false,
  weapon: "rifle",

  start: () => {
    clearReloadTimer();
    set({
      phase: "playing",
      runId: get().runId + 1,
      hp: MAX_HP,
      ammo: MAG_SIZE,
      reloading: false,
      score: 0,
      wave: 0,
      kills: 0,
      enemiesLeft: 0,
      banner: "",
      bannerId: 0,
      hitMarkerId: 0,
      headshotMarkerId: 0,
      damageId: 0,
      weapon: "rifle",
    });
  },

  pause: () => {
    if (get().phase !== "playing") return;
    set({ phase: "paused" });
  },

  resume: () => {
    if (get().phase !== "paused") return;
    set({ phase: "playing" });
  },

  damage: (amount: number) => {
    const state = get();
    if (state.phase !== "playing") return;
    const hp = Math.max(0, state.hp - amount);
    set({ hp, damageId: state.damageId + 1 });
    if (hp <= 0) {
      clearReloadTimer();
      set({ phase: "dead", reloading: false });
      document.exitPointerLock();
    }
  },

  heal: (amount: number) => {
    const state = get();
    if (state.phase !== "playing") return;
    set({ hp: Math.min(MAX_HP, state.hp + amount) });
  },

  addAmmo: (amount: number) => {
    const state = get();
    if (state.phase !== "playing") return;
    set({ ammo: Math.min(MAG_SIZE, state.ammo + amount) });
  },

  setWeapon: (weapon: WeaponKind) => {
    if (get().weapon === weapon) return;
    set({ weapon });
  },

  shoot: () => {
    const state = get();
    if (state.phase !== "playing" || state.reloading) return false;
    if (state.ammo <= 0) {
      state.reload();
      return false;
    }
    const ammo = state.ammo - 1;
    set({ ammo });
    if (ammo === 0) state.reload();
    return true;
  },

  reload: () => {
    const state = get();
    if (state.phase !== "playing" || state.reloading || state.ammo >= MAG_SIZE) return;
    set({ reloading: true });
    clearReloadTimer();
    reloadTimer = window.setTimeout(() => {
      reloadTimer = null;
      set({ reloading: false, ammo: MAG_SIZE });
    }, RELOAD_MS);
  },

  addKill: (points: number) => {
    const state = get();
    set({ kills: state.kills + 1, score: state.score + points });
  },

  addScore: (points: number) => {
    set({ score: get().score + points });
  },

  setWave: (wave: number) => {
    set({ wave });
  },

  setEnemiesLeft: (count: number) => {
    set({ enemiesLeft: count });
  },

  setBanner: (text: string) => {
    set({ banner: text, bannerId: get().bannerId + 1 });
  },

  registerHit: (headshot: boolean) => {
    const state = get();
    set({
      hitMarkerId: state.hitMarkerId + 1,
      headshotMarkerId: headshot ? state.hitMarkerId + 1 : state.headshotMarkerId,
    });
  },

  toggleMuted: () => {
    set({ muted: !get().muted });
  },
}));
