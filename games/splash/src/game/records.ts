/** 本地最高纪录 / 静音偏好读写（localStorage，隐私模式下静默降级）。 */

const BEST_KEY = "fungame.splash.best.v1";
const MUTED_KEY = "fungame.splash.muted.v1";

export interface BestRecord {
  score: number;
  distance: number;
  starfish: number;
  maxCombo: number;
}

const EMPTY: BestRecord = { score: 0, distance: 0, starfish: 0, maxCombo: 0 };

export function loadBest(): BestRecord {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<BestRecord>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    return {
      score: num(parsed.score),
      distance: num(parsed.distance),
      starfish: num(parsed.starfish),
      maxCombo: num(parsed.maxCombo),
    };
  } catch {
    return { ...EMPTY };
  }
}

export function saveBest(record: BestRecord): void {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(record));
  } catch {
    // 忽略写入失败
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {
    // 忽略写入失败
  }
}
