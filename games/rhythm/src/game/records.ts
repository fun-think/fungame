/** 本地最高成绩记录（localStorage）。 */
import { STORAGE_KEYS } from "./constants";
import type { Difficulty, EngineResult } from "./types";

export interface BestRecord {
  score: number;
  accuracy: number;
  rank: string;
  maxCombo: number;
  fullCombo: boolean;
  allPerfect: boolean;
  updatedAt: number;
}

export type RecordMap = Record<string, BestRecord>;

export function recordKey(songId: string, difficulty: Difficulty): string {
  return `${songId}:${difficulty}`;
}

export function emptyRecords(): RecordMap {
  return {};
}

export function loadRecords(): RecordMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.best);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as RecordMap;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed;
  } catch {
    return {};
  }
}

export function persistRecords(map: RecordMap): void {
  try {
    localStorage.setItem(STORAGE_KEYS.best, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/** 只保存「通关」的成绩；分数更高则覆盖（同分时保留准确率更高的）。 */
export function applyResult(map: RecordMap, result: EngineResult): { map: RecordMap; isNew: boolean; prevBest: number } {
  const key = recordKey(result.songId, result.difficulty);
  const prev = map[key];
  const prevBest = prev?.score ?? 0;
  if (result.status !== "cleared") return { map, isNew: false, prevBest };
  const better =
    !prev ||
    result.score > prev.score ||
    (result.score === prev.score && (result.allPerfect && !prev.allPerfect || result.fullCombo && !prev.fullCombo || result.accuracy > prev.accuracy));
  if (!better) return { map, isNew: false, prevBest };
  const next: RecordMap = {
    ...map,
    [key]: {
      score: result.score,
      accuracy: result.accuracy,
      rank: result.rank,
      maxCombo: result.maxCombo,
      fullCombo: result.fullCombo || (prev?.fullCombo ?? false),
      allPerfect: result.allPerfect || (prev?.allPerfect ?? false),
      updatedAt: Date.now(),
    },
  };
  return { map: next, isNew: true, prevBest };
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.muted) === "1";
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.muted, muted ? "1" : "0");
  } catch {
    // ignore
  }
}

export function loadOffset(): number {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEYS.offset));
    return Number.isFinite(v) ? Math.max(-0.2, Math.min(0.2, v)) : 0;
  } catch {
    return 0;
  }
}

export function saveOffset(offset: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.offset, String(offset));
  } catch {
    // ignore
  }
}

export function loadPick(): { songId: string; difficulty: Difficulty } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.lastPick);
    if (!raw) return null;
    const p = JSON.parse(raw) as { songId?: string; difficulty?: string };
    if (typeof p.songId !== "string") return null;
    return { songId: p.songId, difficulty: p.difficulty === "hard" ? "hard" : "easy" };
  } catch {
    return null;
  }
}

export function savePick(songId: string, difficulty: Difficulty): void {
  try {
    localStorage.setItem(STORAGE_KEYS.lastPick, JSON.stringify({ songId, difficulty }));
  } catch {
    // ignore
  }
}
