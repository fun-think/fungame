/** 谱面与曲目清单加载（public/songs/*）。 */
import type { Chart, SongManifest } from "./types";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

export function assetUrl(path: string): string {
  return `${BASE}${path.replace(/^\/+/, "")}`;
}

let manifestPromise: Promise<SongManifest> | null = null;
const chartCache = new Map<string, Promise<Chart>>();

export function loadManifest(): Promise<SongManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch(assetUrl("songs/manifest.json"))
      .then((r) => {
        if (!r.ok) throw new Error(`manifest ${r.status}`);
        return r.json() as Promise<SongManifest>;
      })
      .catch((err) => {
        manifestPromise = null;
        throw err;
      });
  }
  return manifestPromise;
}

export function loadChart(file: string): Promise<Chart> {
  let p = chartCache.get(file);
  if (!p) {
    p = fetch(assetUrl(file)).then((r) => {
      if (!r.ok) throw new Error(`chart ${r.status}`);
      return r.json() as Promise<Chart>;
    });
    p.catch(() => chartCache.delete(file));
    chartCache.set(file, p);
  }
  return p;
}

/** 把 JSON 里可能缺省的字段规整为完整 Chart（供测试与运行时共用）。 */
export function normalizeChart(raw: Chart, fallback?: { songId?: string; difficulty?: "easy" | "hard" }): Chart {
  return {
    songId: raw.songId ?? fallback?.songId ?? "",
    difficulty: raw.difficulty ?? fallback?.difficulty ?? "easy",
    label: raw.label ?? (raw.difficulty === "hard" ? "困难" : "普通"),
    labelEn: raw.labelEn ?? (raw.difficulty === "hard" ? "HARD" : "NORMAL"),
    level: raw.level ?? 1,
    bpm: raw.bpm,
    offset: raw.offset ?? 0,
    duration: raw.duration,
    maxScore: raw.maxScore ?? 0,
    noteCount: raw.noteCount ?? raw.notes.length,
    starCount: raw.starCount ?? raw.notes.filter((n) => n.type === "star").length,
    notes: raw.notes,
  };
}
