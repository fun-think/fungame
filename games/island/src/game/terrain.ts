/** 孤岛地形（纯函数）：高度场 / 坡度 / 小径距离 / 草丛与隐蔽区。 */
import { EXTRA_TALL_GRASS, HILLS, OUTPOST_ORDER, OUTPOSTS, PADS, PAD_LIST, PATH_LINES, WATER_LEVEL, type PadDef } from "./config";
import { clamp, fbm2, lerp, pointSegment2D, smoothstep01, valueNoise2 } from "./math";

const PATH_SEGMENTS: { ax: number; az: number; bx: number; bz: number }[] = [];
for (const line of PATH_LINES) {
  for (let i = 0; i < line.length - 1; i++) {
    PATH_SEGMENTS.push({ ax: line[i][0], az: line[i][1], bx: line[i + 1][0], bz: line[i + 1][1] });
  }
}

export const ALL_TALL_GRASS: { x: number; z: number; r: number }[] = [
  ...EXTRA_TALL_GRASS,
  ...OUTPOST_ORDER.flatMap((id) => OUTPOSTS[id].tallGrass),
];

/** 岛屿海岸线半径（随方位角起伏，形成海湾与岬角） */
export function islandEdge(angle: number): number {
  return 145 + 18 * Math.sin(angle * 2 + 0.6) + 10 * Math.sin(angle * 3 - 1.1) + 5 * Math.sin(angle * 5 + 2.0);
}

/** 未做据点平整时的自然地形高度 */
function naturalHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r > 230) return -9;
  const angle = Math.atan2(z, x);
  const edge = islandEdge(angle);
  const t = clamp((edge - r) / 26, 0, 1);
  const s = smoothstep01(t);
  let h = -9 + s * 12.5;
  let hills = 0;
  for (const hill of HILLS) {
    const dx = x - hill.x;
    const dz = z - hill.z;
    hills += hill.amp * Math.exp(-(dx * dx + dz * dz) / (2 * hill.sigma * hill.sigma));
  }
  h += hills * s;
  h += (fbm2(x * 0.03 + 11.3, z * 0.03 - 4.7, 3, 5) - 0.5) * 4.6 * s;
  h += (valueNoise2(x * 0.11 + 3.1, z * 0.11 + 7.7, 9) - 0.5) * 1.1 * s;
  return h;
}

const padYCache = new Map<PadDef, number>();

function padYOf(pad: PadDef): number {
  let y = padYCache.get(pad);
  if (y === undefined) {
    y = naturalHeight(pad.x, pad.z);
    padYCache.set(pad, y);
  }
  return y;
}

/** 地形高度（世界坐标 x,z → 地表 y） */
export function terrainHeight(x: number, z: number): number {
  let h = naturalHeight(x, z);
  for (let i = 0; i < PAD_LIST.length; i++) {
    const pad = PAD_LIST[i];
    const dx = x - pad.x;
    const dz = z - pad.z;
    const d = Math.hypot(dx, dz);
    const outer = pad.r + 9;
    if (d < outer) {
      const w = smoothstep01((outer - d) / 14);
      h = lerp(h, padYOf(pad), w);
    }
  }
  return h;
}

/** 地形坡度（梯度模长，≈ tan(倾角)） */
export function terrainSlope(x: number, z: number): number {
  const e = 0.8;
  const dx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
  const dz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
  return Math.hypot(dx, dz);
}

/** 到最近小径的距离（米） */
export function pathDistance(x: number, z: number): number {
  let best = Infinity;
  for (const seg of PATH_SEGMENTS) {
    const { dist } = pointSegment2D(x, z, seg.ax, seg.az, seg.bx, seg.bz);
    if (dist < best) best = dist;
  }
  return best;
}

/** 到据点「清理区」（泥地）边缘的距离：< 0 表示在清理区内 */
export function padClearDistance(x: number, z: number): number {
  let best = Infinity;
  for (const pad of PAD_LIST) {
    const d = Math.hypot(x - pad.x, z - pad.z) - (pad.clearR ?? pad.r);
    if (d < best) best = d;
  }
  return best;
}

/** 是否有草地（可生长植被 / 可燃） */
export function isGrass(x: number, z: number): boolean {
  const h = terrainHeight(x, z);
  if (h < 2.3 || h > 27) return false;
  if (padClearDistance(x, z) < 0.4) return false;
  if (pathDistance(x, z) < 2.9) return false;
  return terrainSlope(x, z) < 0.62;
}

/** 是否在可躲藏的高草丛中 */
export function tallGrassAt(x: number, z: number): boolean {
  for (let i = 0; i < ALL_TALL_GRASS.length; i++) {
    const g = ALL_TALL_GRASS[i];
    const dx = x - g.x;
    const dz = z - g.z;
    if (dx * dx + dz * dz <= g.r * g.r) return true;
  }
  return false;
}

/** 是否在陆地（脚底高度高于水面） */
export function isLand(x: number, z: number): boolean {
  return terrainHeight(x, z) > WATER_LEVEL - 0.22;
}

/** 预计算的网格高度（渲染层复用，u/v ∈ [0,1] 对应 [-WORLD_HALF, WORLD_HALF]） */
export const PAD_CLEAR_RADIUS = PADS;

/** 判断某点是否在任意据点平整区内的距离（供渲染层使用） */
export function heightGrid(n: number, half: number, sample: (x: number, z: number) => number = terrainHeight): Float32Array {
  const out = new Float32Array((n + 1) * (n + 1));
  const step = (half * 2) / n;
  for (let iz = 0; iz <= n; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= n; ix++) {
      const x = -half + ix * step;
      out[iz * (n + 1) + ix] = sample(x, z);
    }
  }
  return out;
}
