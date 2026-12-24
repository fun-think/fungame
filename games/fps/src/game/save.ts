import type { SaveData, Settings } from "./types";

export const SAVE_KEY = "last-shift:v1";
export const SAVE_VERSION = 1 as const;

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  invertY: false,
  fov: 75,
  masterVolume: 70,
  cameraShake: true,
};

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeSettings(value: unknown): Settings {
  const source = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return {
    sensitivity: clampNumber(source.sensitivity, 0.2, 2, DEFAULT_SETTINGS.sensitivity),
    invertY: typeof source.invertY === "boolean" ? source.invertY : DEFAULT_SETTINGS.invertY,
    fov: clampNumber(source.fov, 70, 90, DEFAULT_SETTINGS.fov),
    masterVolume: clampNumber(source.masterVolume, 0, 100, DEFAULT_SETTINGS.masterVolume),
    cameraShake: typeof source.cameraShake === "boolean" ? source.cameraShake : DEFAULT_SETTINGS.cameraShake,
  };
}

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    bestScore: 0,
  };
}

export function loadSave(storage: StorageLike | null = getStorage()): SaveData {
  if (!storage) return createDefaultSave();
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return createDefaultSave();
    const data = parsed as Record<string, unknown>;
    if (data.version !== SAVE_VERSION) return createDefaultSave();
    return {
      version: SAVE_VERSION,
      settings: sanitizeSettings(data.settings),
      bestScore: clampNumber(data.bestScore, 0, Number.MAX_SAFE_INTEGER, 0),
    };
  } catch {
    return createDefaultSave();
  }
}

export function writeSave(data: SaveData, storage: StorageLike | null = getStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
