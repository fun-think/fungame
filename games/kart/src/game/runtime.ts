/** 赛道运行时缓存：按 trackId 惰性构建一次 TrackRuntime。 */
import { TRACK_BY_ID } from "./data";
import { buildTrack, type TrackRuntime } from "./spline";

const cache = new Map<string, TrackRuntime>();

export function getTrackRuntime(trackId: string): TrackRuntime {
  let tr = cache.get(trackId);
  if (!tr) {
    const def = TRACK_BY_ID[trackId];
    if (!def) throw new Error(`未知赛道: ${trackId}`);
    tr = buildTrack(def);
    cache.set(trackId, tr);
  }
  return tr;
}

export function clearTrackCache(): void {
  cache.clear();
}
