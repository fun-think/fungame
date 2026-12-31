/** 本地纪录、偏好与 8 位车手资料（localStorage，隐私模式下降级为内存）。 */
import type { CcClass, Records } from "./types";
import { CC_CLASSES, CHARACTERS } from "./data";

const KEY = "fungame.kart.records.v1";
const MUTED_KEY = "fungame.kart.muted.v1";

export const DEFAULT_RECORDS: Records = {
  bestScore: 0,
  bestGP: 0,
  wins: 0,
  races: 0,
  bestLapByTrack: {},
  cupBest: {},
  characterId: CHARACTERS[0].id,
  cc: 100,
  autoAccel: true,
};

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback;
}

export function sanitizeRecords(raw: unknown): Records {
  if (typeof raw !== "object" || raw === null) return { ...DEFAULT_RECORDS };
  const r = raw as Partial<Records>;
  const charOk = CHARACTERS.some((c) => c.id === r.characterId);
  const ccOk = CC_CLASSES.some((c) => c.cc === r.cc);
  const lapObj: Record<string, number> = {};
  if (r.bestLapByTrack && typeof r.bestLapByTrack === "object") {
    for (const [k, v] of Object.entries(r.bestLapByTrack)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) lapObj[k] = v;
    }
  }
  const cupObj: Record<string, number> = {};
  if (r.cupBest && typeof r.cupBest === "object") {
    for (const [k, v] of Object.entries(r.cupBest)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) cupObj[k] = v;
    }
  }
  return {
    bestScore: Math.floor(num(r.bestScore)),
    bestGP: Math.floor(num(r.bestGP)),
    wins: Math.floor(num(r.wins)),
    races: Math.floor(num(r.races)),
    bestLapByTrack: lapObj,
    cupBest: cupObj,
    characterId: charOk ? r.characterId! : DEFAULT_RECORDS.characterId,
    cc: ccOk ? (r.cc as CcClass) : 100,
    autoAccel: typeof r.autoAccel === "boolean" ? r.autoAccel : true,
  };
}

export function loadRecords(): Records {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_RECORDS };
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_RECORDS };
    return sanitizeRecords(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_RECORDS };
  }
}

export function saveRecords(records: Records): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    // 忽略
  }
}

export function loadMuted(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {
    // 忽略
  }
}
