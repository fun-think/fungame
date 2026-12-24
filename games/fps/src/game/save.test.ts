import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  SAVE_KEY,
  createDefaultSave,
  loadSave,
  sanitizeSettings,
  writeSave,
} from "./save";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe("save storage", () => {
  it("falls back to defaults for corrupt JSON", () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, "{not-json");
    expect(loadSave(storage)).toEqual(createDefaultSave());
  });

  it("rejects incompatible save versions", () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 2, settings: DEFAULT_SETTINGS, bestScore: 100 }));
    expect(loadSave(storage)).toEqual(createDefaultSave());
  });

  it("clamps out-of-range settings and preserves a valid score", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: 1,
        settings: { sensitivity: 99, fov: 10, masterVolume: -22, invertY: true, cameraShake: false },
        bestScore: 1234.8,
      }),
    );
    const loaded = loadSave(storage);
    expect(loaded.settings.sensitivity).toBe(2);
    expect(loaded.settings.fov).toBe(70);
    expect(loaded.settings.masterVolume).toBe(0);
    expect(loaded.settings.invertY).toBe(true);
    expect(loaded.settings.cameraShake).toBe(false);
    expect(loaded.bestScore).toBe(1234.8);
  });

  it("sanitizes missing settings with defaults", () => {
    expect(sanitizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ sensitivity: 0.5 })).toEqual({
      ...DEFAULT_SETTINGS,
      sensitivity: 0.5,
    });
  });

  it("returns false instead of throwing when storage rejects a write", () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(writeSave(createDefaultSave(), storage)).toBe(false);
  });

  it("round-trips a valid save", () => {
    const storage = new MemoryStorage();
    const save = { ...createDefaultSave(), bestScore: 999 };
    expect(writeSave(save, storage)).toBe(true);
    expect(loadSave(storage)).toEqual(save);
  });
});
