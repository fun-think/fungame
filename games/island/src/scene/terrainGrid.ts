/** 地形高度网格单例（渲染层共享：地形网格 / 贴图 / 海洋深度图） */
import { heightGrid } from "../game/terrain";
import { GRID_N, WORLD_HALF } from "./layout";

let cached: Float32Array | null = null;

export function getHeightGrid(): Float32Array {
  if (!cached) cached = heightGrid(GRID_N, WORLD_HALF);
  return cached;
}
