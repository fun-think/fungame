/** Zustand 状态：UI / 宿主桥接读取的镜像（引擎每帧按需同步）+ 元进度。 */
import { create } from "zustand";
import { PLAYER, WEAPONS } from "./config";
import { DEFAULT_META, type MetaState } from "./meta";
import { loadBest, loadSettings, saveSettings } from "./records";
import type { BossType, CameraMode, ChipId, EventId, Phase, Rarity, RoomPhase, RoomType, RunResult, WeaponAffixId, WeaponId } from "./types";

export interface WeaponSlotInfo {
  id: WeaponId;
  name: string;
  glyph: string;
  rarity: Rarity;
  affixes: WeaponAffixId[];
  ammo: number;
  reserve: number;
}

export interface BossInfo {
  boss: BossType;
  name: string;
  nameEn: string;
  glyph: string;
  hp: number;
  maxHp: number;
  phase2: boolean;
}

export interface ResultSummary {
  type: RunResult;
  score: number;
  kills: number;
  headshots: number;
  accuracy: number;
  time: number;
  floor: number;
  room: number;
  rooms: number;
  chips: ChipId[];
  difficulty: number;
  coresGained: number;
  revived: boolean;
  newBest: boolean;
  best: number;
}

export interface Callout {
  id: number;
  title: string;
  sub: string;
}

export interface Hitmarker {
  id: number;
  crit: boolean;
}

export interface RiftStore {
  // 会话 / 设置
  phase: Phase;
  cameraMode: CameraMode;
  sensitivity: number;
  invertY: boolean;
  muted: boolean;
  pointerLocked: boolean;
  /** 是否检测到已连接的手柄（手柄轮询写入） */
  padConnected: boolean;
  starterWeapon: WeaponId;
  difficulty: number;
  meta: MetaState;
  // HUD 快照
  hp: number;
  maxHp: number;
  ammo: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  floor: number;
  floorTotal: number;
  room: number;
  roomTotal: number;
  roomType: RoomType;
  roomPhase: RoomPhase;
  wave: number;
  waveTotal: number;
  enemiesLeft: number;
  weapons: Array<WeaponSlotInfo | null>;
  activeSlot: number;
  weaponId: WeaponId;
  chips: ChipId[];
  boss: BossInfo | null;
  interactPrompt: string | null;
  credits: number;
  score: number;
  best: number;
  bestKills: number;
  kills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  time: number;
  ads: boolean;
  dashCd: number;
  dashCdMax: number;
  // 事件
  hitmarker: Hitmarker;
  hurtId: number;
  callout: Callout | null;
  result: ResultSummary | null;
  chipOptions: ChipId[] | null;
  event: EventId | null;
  floorClear: number | null;
  transitionId: number;
  revived: boolean;
  canRevive: boolean;
  // actions
  setCameraMode(mode: CameraMode): void;
  setSensitivity(v: number): void;
  setInvertY(v: boolean): void;
  setMuted(v: boolean): void;
  setStarterWeapon(id: WeaponId): void;
  setDifficulty(level: number): void;
  setMeta(meta: MetaState): void;
  resetForRun(): void;
  sync(partial: Partial<RiftStore>): void;
}

const settings = loadSettings();
const best = loadBest();

export const useGameStore = create<RiftStore>((set) => ({
  phase: "menu",
  cameraMode: settings.cameraMode,
  sensitivity: settings.sensitivity,
  invertY: settings.invertY,
  muted: settings.muted,
  pointerLocked: false,
  padConnected: false,
  starterWeapon: settings.starterWeapon,
  difficulty: 1,
  meta: { ...DEFAULT_META, upgrades: { ...DEFAULT_META.upgrades } },

  hp: PLAYER.maxHp,
  maxHp: PLAYER.maxHp,
  ammo: WEAPONS.pulse_rifle.magSize,
  magSize: WEAPONS.pulse_rifle.magSize,
  reserve: WEAPONS.pulse_rifle.reserveStart,
  reloading: false,
  reloadProgress: 0,
  floor: 1,
  floorTotal: 3,
  room: 1,
  roomTotal: 6,
  roomType: "combat",
  roomPhase: "cleared",
  wave: 1,
  waveTotal: 1,
  enemiesLeft: 0,
  weapons: [{ id: "pulse_rifle", name: WEAPONS.pulse_rifle.name, glyph: WEAPONS.pulse_rifle.glyph, rarity: "common", affixes: [], ammo: WEAPONS.pulse_rifle.magSize, reserve: WEAPONS.pulse_rifle.reserveStart }, null],
  activeSlot: 0,
  weaponId: "pulse_rifle",
  chips: [],
  boss: null,
  interactPrompt: null,
  credits: 0,
  score: 0,
  best: best.score,
  bestKills: best.kills,
  kills: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  time: 0,
  ads: false,
  dashCd: 0,
  dashCdMax: PLAYER.dashCd,
  hitmarker: { id: 0, crit: false },
  hurtId: 0,
  callout: null,
  result: null,
  chipOptions: null,
  event: null,
  floorClear: null,
  transitionId: 0,
  revived: false,
  canRevive: false,

  setCameraMode: (mode) => {
    set({ cameraMode: mode });
    persist();
  },
  setSensitivity: (v) => {
    set({ sensitivity: Math.min(3, Math.max(0.2, Math.round(v * 100) / 100)) });
    persist();
  },
  setInvertY: (v) => {
    set({ invertY: v });
    persist();
  },
  setMuted: (v) => {
    set({ muted: v });
    persist();
  },
  setStarterWeapon: (id) => {
    set({ starterWeapon: id });
    persist();
  },
  setDifficulty: (level) => set({ difficulty: Math.min(3, Math.max(1, Math.floor(level))) }),
  setMeta: (meta) => set({ meta }),
  resetForRun: () =>
    set({
      hp: PLAYER.maxHp,
      ammo: 30,
      reserve: 120,
      reloading: false,
      reloadProgress: 0,
      floor: 1,
      room: 1,
      wave: 1,
      waveTotal: 1,
      enemiesLeft: 0,
      credits: 0,
      score: 0,
      kills: 0,
      headshots: 0,
      shotsFired: 0,
      shotsHit: 0,
      time: 0,
      ads: false,
      dashCd: 0,
      callout: null,
      result: null,
      chipOptions: null,
      event: null,
      floorClear: null,
      chips: [],
      boss: null,
      interactPrompt: null,
      revived: false,
      canRevive: false,
    }),
  sync: (partial) => set(partial),
}));

function persist(): void {
  const s = useGameStore.getState();
  saveSettings({ sensitivity: s.sensitivity, invertY: s.invertY, cameraMode: s.cameraMode, muted: s.muted, starterWeapon: s.starterWeapon });
}
