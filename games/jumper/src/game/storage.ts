export interface Progress {
  best: number;
  bestCombo: number;
  muted: boolean;
}

const STORAGE_KEY = "jumper3d.progress.v1";

const DEFAULT_PROGRESS: Progress = {
  best: 0,
  bestCombo: 0,
  muted: false,
};

export function loadProgress(): Progress {
  if (typeof window === "undefined") return { ...DEFAULT_PROGRESS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<Progress>;
    return {
      best: Number.isFinite(parsed.best) ? Math.max(0, parsed.best ?? 0) : 0,
      bestCombo: Number.isFinite(parsed.bestCombo)
        ? Math.max(0, parsed.bestCombo ?? 0)
        : 0,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: Progress) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 隐私模式下 localStorage 可能不可写，游戏本身不受影响。
  }
}
