import { create } from "zustand";
import { gameClock } from "./clock";
import { BOSS_CONFIGS, ENEMY_CONFIGS } from "./config/enemies";
import { DEFAULT_WEAPON, WEAPONS } from "./config/weapons";
import { PLAYER } from "./config/gameplay";
import { waveClearBonus } from "./config/waves";
import { loadSave, sanitizeSettings, writeSave } from "./save";
import type {
  BossHudState,
  DamageFlash,
  GamePhase,
  HitFlash,
  KillTarget,
  RunResult,
  RunStats,
  Settings,
  WeaponId,
} from "./types";

const initialSave = loadSave();

const emptyStats = (): RunStats => ({
  kills: 0,
  headshotKills: 0,
  shotsFired: 0,
  shotsHit: 0,
  damageTaken: 0,
  elapsedSeconds: 0,
});

const scoreFor = (target: KillTarget): number => {
  if (target in ENEMY_CONFIGS) return ENEMY_CONFIGS[target as keyof typeof ENEMY_CONFIGS].score;
  return BOSS_CONFIGS[target as keyof typeof BOSS_CONFIGS].score;
};

const headshotScoreAllowed = (target: KillTarget): boolean => target !== "warden";

export interface Announcement {
  id: number;
  text: string;
}

export interface GameStore {
  phase: GamePhase;
  phaseBeforePause: "countdown" | "playing" | null;
  result: RunResult;
  runId: number;
  health: number;
  weaponId: WeaponId;
  magazine: number;
  reserve: number | null;
  wave: number;
  enemiesRemaining: number;
  score: number;
  stats: RunStats;
  boss: BossHudState | null;
  settings: Settings;
  bestScore: number;
  countdownValue: number;
  intermissionSecondsLeft: number;
  supplyNonce: number;
  lastDamage: DamageFlash | null;
  lastHit: HitFlash | null;
  announcement: Announcement | null;

  startRun: () => void;
  beginPlaying: () => void;
  pause: () => void;
  resume: () => void;
  finishRun: (result: Exclude<RunResult, null>) => void;
  returnToTitle: () => void;

  damagePlayer: (amount: number, angleDeg: number) => void;
  healPlayer: (amount: number) => void;
  syncAmmo: (weaponId: WeaponId, magazine: number, reserve: number | null) => void;
  registerShotFired: () => void;
  registerShotHit: () => void;
  flashHit: (headshot: boolean, kill?: boolean) => void;
  registerKill: (target: KillTarget, headshot: boolean) => void;
  addWaveClearBonus: (wave: number) => void;
  applyWaveSupply: () => void;
  setWave: (wave: number) => void;
  setEnemiesRemaining: (count: number) => void;
  setBoss: (boss: BossHudState | null) => void;
  updateBossHealth: (health: number, phase: number) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setCountdownValue: (value: number) => void;
  setIntermissionSecondsLeft: (value: number) => void;
  announce: (text: string) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: "title",
  phaseBeforePause: null,
  result: null,
  runId: 0,
  health: PLAYER.maxHealth,
  weaponId: DEFAULT_WEAPON,
  magazine: WEAPONS[DEFAULT_WEAPON].magazineSize,
  reserve: WEAPONS[DEFAULT_WEAPON].reserveMax,
  wave: 0,
  enemiesRemaining: 0,
  score: 0,
  stats: emptyStats(),
  boss: null,
  settings: initialSave.settings,
  bestScore: initialSave.bestScore,
  countdownValue: 0,
  intermissionSecondsLeft: 0,
  supplyNonce: 0,
  lastDamage: null,
  lastHit: null,
  announcement: null,

  startRun: () => {
    const weapon = WEAPONS[DEFAULT_WEAPON];
    gameClock.reset();
    set((state) => ({
      phase: "countdown",
      phaseBeforePause: null,
      result: null,
      runId: state.runId + 1,
      health: PLAYER.maxHealth,
      weaponId: DEFAULT_WEAPON,
      magazine: weapon.magazineSize,
      reserve: weapon.reserveMax,
      wave: 0,
      enemiesRemaining: 0,
      score: 0,
      stats: emptyStats(),
      boss: null,
      countdownValue: 3,
      intermissionSecondsLeft: 0,
      supplyNonce: 0,
      lastDamage: null,
      lastHit: null,
      announcement: null,
    }));
  },

  beginPlaying: () => {
    gameClock.setPaused(false);
    set({ phase: "playing", countdownValue: 0 });
  },

  pause: () => {
    const { phase } = get();
    if (phase !== "playing" && phase !== "countdown") return;
    gameClock.setPaused(true);
    set({ phase: "paused", phaseBeforePause: phase });
  },

  resume: () => {
    const { phase, phaseBeforePause } = get();
    if (phase !== "paused") return;
    const next = phaseBeforePause ?? "playing";
    gameClock.setPaused(next !== "playing");
    set({ phase: next, phaseBeforePause: null });
  },

  finishRun: (result) => {
    if (get().phase === "results") return;
    gameClock.setPaused(true);
    const score = get().score;
    const bestScore = Math.max(get().bestScore, score);
    set((state) => ({
      phase: "results",
      result,
      phaseBeforePause: null,
      countdownValue: 0,
      intermissionSecondsLeft: 0,
      bestScore,
      stats: { ...state.stats, elapsedSeconds: gameClock.elapsed },
    }));
    writeSave({ version: 1, settings: get().settings, bestScore });
  },

  returnToTitle: () => {
    gameClock.setPaused(true);
    set((state) => ({
      phase: "title",
      phaseBeforePause: null,
      result: null,
      boss: null,
      // 递增 runId 让常驻的 3D 场景重置为干净的入口画面
      runId: state.runId + 1,
      countdownValue: 0,
      intermissionSecondsLeft: 0,
      announcement: null,
    }));
  },

  damagePlayer: (amount, angleDeg) => {
    const { phase, health, stats } = get();
    if (phase !== "playing" || amount <= 0) return;
    const actual = Math.min(amount, health);
    const nextHealth = Math.max(0, health - actual);
    const lastDamage: DamageFlash = {
      id: (get().lastDamage?.id ?? 0) + 1,
      angleDeg,
      amount: actual,
    };
    set({
      health: nextHealth,
      lastDamage,
      stats: { ...stats, damageTaken: stats.damageTaken + actual },
    });
    if (nextHealth <= 0) get().finishRun("defeat");
  },

  healPlayer: (amount) => {
    if (amount <= 0) return;
    set((state) => ({ health: Math.min(PLAYER.maxHealth, state.health + amount) }));
  },

  syncAmmo: (weaponId, magazine, reserve) => set({ weaponId, magazine, reserve }),

  registerShotFired: () =>
    set((state) => ({ stats: { ...state.stats, shotsFired: state.stats.shotsFired + 1 } })),

  registerShotHit: () =>
    set((state) => ({ stats: { ...state.stats, shotsHit: state.stats.shotsHit + 1 } })),

  flashHit: (headshot, kill = false) =>
    set((state) => ({ lastHit: { id: (state.lastHit?.id ?? 0) + 1, headshot, kill } })),

  registerKill: (target, headshot) => {
    const base = scoreFor(target);
    const bonusAllowed = headshotScoreAllowed(target);
    const gained = Math.round(base * (headshot && bonusAllowed ? 1.5 : 1));
    const countsAsHeadshotKill = headshot && target in ENEMY_CONFIGS;
    set((state) => ({
      score: state.score + gained,
      stats: {
        ...state.stats,
        kills: state.stats.kills + 1,
        headshotKills: state.stats.headshotKills + (countsAsHeadshotKill ? 1 : 0),
      },
    }));
  },

  addWaveClearBonus: (wave) =>
    set((state) => ({ score: state.score + waveClearBonus(wave) })),

  applyWaveSupply: () =>
    set((state) => ({
      health: Math.min(PLAYER.maxHealth, state.health + PLAYER.waveHeal),
      supplyNonce: state.supplyNonce + 1,
    })),

  setWave: (wave) => set({ wave }),

  setEnemiesRemaining: (count) => set({ enemiesRemaining: Math.max(0, count) }),

  setBoss: (boss) => set({ boss }),

  updateBossHealth: (health, phase) =>
    set((state) =>
      state.boss
        ? {
            boss: {
              ...state.boss,
              health: Math.max(0, Math.min(state.boss.maxHealth, health)),
              phase,
            },
          }
        : {},
    ),

  setSettings: (patch) => {
    const settings = sanitizeSettings({ ...get().settings, ...patch });
    set({ settings });
    writeSave({ version: 1, settings, bestScore: get().bestScore });
  },

  setCountdownValue: (value) => set({ countdownValue: value }),

  setIntermissionSecondsLeft: (value) => set({ intermissionSecondsLeft: value }),

  announce: (text) =>
    set((state) => ({ announcement: { id: (state.announcement?.id ?? 0) + 1, text } })),
}));
