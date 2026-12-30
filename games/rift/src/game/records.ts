/** 本地存储：设置（含初始武器）与最佳成绩。 */
import type { CameraMode, WeaponId } from "./types";

const SETTINGS_KEY = "rift.settings.v2";
const BEST_KEY = "rift.best.v1";

export interface Settings {
  sensitivity: number;
  invertY: boolean;
  cameraMode: CameraMode;
  muted: boolean;
  starterWeapon: WeaponId;
}

export interface BestRecord {
  score: number;
  kills: number;
}

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  invertY: false,
  cameraMode: "fps",
  muted: false,
  starterWeapon: "pulse_rifle",
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem("rift.settings.v1");
    if (!raw) return { ...DEFAULT_SETTINGS };
    const d = JSON.parse(raw) as Partial<Settings>;
    return {
      sensitivity: typeof d.sensitivity === "number" && Number.isFinite(d.sensitivity) ? Math.min(3, Math.max(0.2, d.sensitivity)) : 1,
      invertY: d.invertY === true,
      cameraMode: d.cameraMode === "tps" ? "tps" : "fps",
      muted: d.muted === true,
      starterWeapon: d.starterWeapon === "scatter_shotgun" || d.starterWeapon === "rail_sniper" ? d.starterWeapon : "pulse_rifle",
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export function loadBest(): BestRecord {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return { score: 0, kills: 0 };
    const d = JSON.parse(raw) as Partial<BestRecord>;
    return {
      score: typeof d.score === "number" && Number.isFinite(d.score) ? Math.max(0, Math.floor(d.score)) : 0,
      kills: typeof d.kills === "number" && Number.isFinite(d.kills) ? Math.max(0, Math.floor(d.kills)) : 0,
    };
  } catch {
    return { score: 0, kills: 0 };
  }
}

export function saveBest(b: BestRecord): void {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify({ score: Math.floor(b.score), kills: Math.floor(b.kills) }));
  } catch {
    /* storage unavailable */
  }
}
