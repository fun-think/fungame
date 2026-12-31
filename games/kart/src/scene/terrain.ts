/** 程序化地形：围绕赛道的起伏丘陵、主题配色顶点色、湖泊 / 熔岩湖盆地与水面。供 Scenery / Landmarks 查询地表高度。 */
import * as THREE from "three";
import type { ThemeDef, ThemeId } from "../game/types";
import type { TrackRuntime } from "../game/spline";
import { getGroundDetailTexture } from "./canvasTextures";

export interface TerrainLake {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

interface TerrainCfg {
  amp: number;
  freq: number;
  ridged: boolean;
  seed: number;
  lakes: number;
  lakeColor?: string;
  lakeEmissive?: string;
  lakeEmissiveIntensity?: number;
  lakeRough?: number;
  lakeBelow: number;
  lakeOpacity?: number;
  peak: string;
  shore: string;
  cloudSea?: boolean;
  extra?: number;
}

const CFGS: Record<ThemeId, TerrainCfg> = {
  meadow: { amp: 25, freq: 0.0085, ridged: false, seed: 11, lakes: 3, lakeColor: "#2f9fe0", lakeBelow: 0.55, lakeRough: 0.08, peak: "#8fd86a", shore: "#e9d79a" },
  beach: { amp: 15, freq: 0.008, ridged: false, seed: 23, lakes: 4, lakeColor: "#18c3dd", lakeBelow: 0.55, lakeRough: 0.06, peak: "#9ad97e", shore: "#fbe9b4" },
  candy: { amp: 16, freq: 0.009, ridged: false, seed: 37, lakes: 2, lakeColor: "#ff8fd0", lakeBelow: 0.5, lakeRough: 0.12, peak: "#ffd1ea", shore: "#fff0d8" },
  flower: { amp: 21, freq: 0.0085, ridged: false, seed: 41, lakes: 2, lakeColor: "#35b6e8", lakeBelow: 0.55, lakeRough: 0.08, peak: "#b2e88a", shore: "#f1e3a2" },
  volcano: { amp: 31, freq: 0.0095, ridged: true, seed: 53, lakes: 4, lakeColor: "#ff5a1f", lakeEmissive: "#ff5a1f", lakeEmissiveIntensity: 1.5, lakeBelow: 0.32, lakeRough: 0.55, peak: "#6a3a34", shore: "#2a1a1c" },
  desert: { amp: 23, freq: 0.0075, ridged: false, seed: 61, lakes: 1, lakeColor: "#2bb6d9", lakeBelow: 0.55, lakeRough: 0.07, peak: "#f6d292", shore: "#f6e0a8" },
  ice: { amp: 26, freq: 0.009, ridged: true, seed: 71, lakes: 3, lakeColor: "#bfe9ff", lakeBelow: 0.55, lakeRough: 0.05, peak: "#ffffff", shore: "#eef9ff" },
  neon: { amp: 4, freq: 0.01, ridged: false, seed: 83, lakes: 0, lakeBelow: 0.5, peak: "#2a2450", shore: "#1c1840" },
  sky: { amp: 8, freq: 0.0065, ridged: false, seed: 97, lakes: 0, lakeBelow: 0.5, peak: "#ffffff", shore: "#e8f4ff", cloudSea: true, extra: 5.5 },
  ocean: { amp: 13, freq: 0.009, ridged: false, seed: 101, lakes: 4, lakeColor: "#0ea5c4", lakeBelow: 0.5, lakeRough: 0.07, peak: "#35a0b8", shore: "#d9efe0" },
  factory: { amp: 5, freq: 0.011, ridged: false, seed: 113, lakes: 0, lakeBelow: 0.5, peak: "#5a5560", shore: "#4a4650" },
  space: { amp: 28, freq: 0.008, ridged: true, seed: 127, lakes: 0, lakeBelow: 0.5, peak: "#4a3f96", shore: "#2a265e" },
  starway: { amp: 25, freq: 0.0085, ridged: true, seed: 131, lakes: 0, lakeBelow: 0.5, peak: "#4b3aa8", shore: "#2e2680" },
  aurora: { amp: 23, freq: 0.0085, ridged: true, seed: 139, lakes: 3, lakeColor: "#0f5e7a", lakeBelow: 0.5, lakeRough: 0.08, peak: "#3fd6c0", shore: "#2c6a80" },
  sakura: { amp: 22, freq: 0.0085, ridged: false, seed: 149, lakes: 2, lakeColor: "#4db4e6", lakeBelow: 0.55, lakeRough: 0.08, peak: "#8fd68a", shore: "#f2dfc4" },
  rainbow: { amp: 25, freq: 0.008, ridged: true, seed: 151, lakes: 0, lakeBelow: 0.5, peak: "#4a3ab0", shore: "#2c2380" },
};

export const TERRAIN_SIZE = 1400;
export const TERRAIN_HALF = TERRAIN_SIZE / 2;

function cfgOf(theme: ThemeDef): TerrainCfg {
  return CFGS[theme.id] ?? CFGS.meadow;
}

/* ---------------------------------------------------------------- 噪声 */
function hash2(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1;
}

function vnoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2(x: number, z: number, seed: number): number {
  let sum = 0;
  let amp = 0.56;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < 4; i++) {
    sum += vnoise(x * f, z * f, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/* ---------------------------------------------------------------- 赛道距离与湖泊缓存 */
interface TrackCache {
  cx: number;
  cz: number;
  pts: Float32Array;
}
const trackCache = new WeakMap<TrackRuntime, TrackCache>();

function getTrackCache(tr: TrackRuntime): TrackCache {
  let c = trackCache.get(tr);
  if (!c) {
    const step = 6;
    const n = Math.floor(tr.n / step);
    const pts = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const si = i * step;
      pts[i * 2] = tr.px[si];
      pts[i * 2 + 1] = tr.pz[si];
    }
    c = { cx: (tr.bounds.minX + tr.bounds.maxX) / 2, cz: (tr.bounds.minZ + tr.bounds.maxZ) / 2, pts };
    trackCache.set(tr, c);
  }
  return c;
}

function distToTrack(tr: TrackRuntime, x: number, z: number): number {
  const c = getTrackCache(tr);
  const pts = c.pts;
  let best = Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const dx = x - pts[i];
    const dz = z - pts[i + 1];
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

const lakeCache = new WeakMap<TrackRuntime, Map<ThemeId, TerrainLake[]>>();

export function getTerrainLakes(tr: TrackRuntime, theme: ThemeDef): TerrainLake[] {
  let byTheme = lakeCache.get(tr);
  if (!byTheme) {
    byTheme = new Map();
    lakeCache.set(tr, byTheme);
  }
  let lakes = byTheme.get(theme.id);
  if (lakes) return lakes;
  lakes = [];
  const cfg = cfgOf(theme);
  const c = getTrackCache(tr);
  if (cfg.lakes > 0) {
    for (let k = 0; k < 80 && lakes.length < cfg.lakes; k++) {
      const ang = hash2(k, 3, cfg.seed + 501) * Math.PI + Math.PI; // [-2π, 0] → 全角随 k 变化
      const rad = 165 + ((k * 0.618 + 0.31) % 1) * 120;
      const a = ang * 0.999 + k * 2.39996;
      const x = c.cx + Math.cos(a) * rad;
      const z = c.cz + Math.sin(a) * rad;
      if (distToTrack(tr, x, z) < 66) continue;
      const rx = 25 + Math.abs(hash2(k, 7, cfg.seed + 607)) * 16;
      const rz = rx * (0.72 + Math.abs(hash2(k, 11, cfg.seed + 701)) * 0.42);
      let ok = true;
      for (const l of lakes) {
        const dd = Math.hypot(l.x - x, l.z - z);
        if (dd < (l.rx + rx) * 1.25) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      lakes.push({ x, z, rx, rz });
    }
  }
  byTheme.set(theme.id, lakes);
  return lakes;
}

export function lakeFactor(tr: TrackRuntime, theme: ThemeDef, x: number, z: number): { q: number; lake: TerrainLake } | null {
  const lakes = getTerrainLakes(tr, theme);
  for (const lake of lakes) {
    const dx = (x - lake.x) / lake.rx;
    const dz = (z - lake.z) / lake.rz;
    const q = Math.sqrt(dx * dx + dz * dz);
    if (q < 1.35) return { q, lake };
  }
  return null;
}

/** 世界坐标 (x,z) 处的地表高度（湖泊处下凹，赛道附近与 groundY 持平） */
export function terrainHeightAt(tr: TrackRuntime, theme: ThemeDef, x: number, z: number): number {
  const cfg = cfgOf(theme);
  const yG = tr.groundY;
  const d = distToTrack(tr, x, z);
  const rise = smoothstep(44, 170, d) * (0.62 + 0.38 * Math.min(1, d / 240));
  const n = fbm2(x * cfg.freq, z * cfg.freq, cfg.seed);
  const n2 = fbm2(x * cfg.freq * 2.3 + 13.1, z * cfg.freq * 2.3 - 7.3, cfg.seed + 91);
  let hills = cfg.amp * (n * 0.82 + 0.34) + cfg.amp * 0.34 * Math.max(0, n2);
  if (cfg.ridged) hills += cfg.amp * 0.62 * Math.pow(Math.max(0, 1 - Math.abs(n) * 1.35), 2.2);
  hills += cfg.extra ?? 0;
  let h = yG + rise * hills;
  const lf = lakeFactor(tr, theme, x, z);
  if (lf) {
    const t = 1 - smoothstep(0.22, 1.28, lf.q);
    h = h * (1 - t) + (yG - 3.7) * t;
  }
  return h;
}

/* ---------------------------------------------------------------- 几何构建 */
export interface TerrainBuild {
  geometry: THREE.BufferGeometry;
  lakes: TerrainLake[];
  waterLevel: number;
  cfg: TerrainCfg;
}

export function buildTerrain(tr: TrackRuntime, theme: ThemeDef): TerrainBuild {
  const cfg = cfgOf(theme);
  const c = getTrackCache(tr);
  const yG = tr.groundY;
  const SEG = 100;
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cGround = new THREE.Color(theme.ground);
  const cAlt = new THREE.Color(theme.groundAlt);
  const cPeak = new THREE.Color(cfg.peak);
  const cShore = new THREE.Color(cfg.shore);
  const cWater = new THREE.Color(cfg.lakeColor ?? theme.water ?? "#3aa7e8");
  const tmp = new THREE.Color();
  const lakes = getTerrainLakes(tr, theme);
  const waterLevel = yG - cfg.lakeBelow;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + c.cx;
    const z = pos.getZ(i) + c.cz;
    const h = terrainHeightAt(tr, theme, x, z);
    pos.setXYZ(i, x, h, z);
    uv.setXY(i, (x / 15) % 200, (z / 15) % 200);
    // 颜色
    const n = fbm2(x * cfg.freq * 3.4 + 3.1, z * cfg.freq * 3.4 - 2.7, cfg.seed + 31);
    const n2 = fbm2(x * 0.021, z * 0.021, cfg.seed + 57);
    if (cfg.cloudSea) {
      const t = Math.max(0, Math.min(1, (h - yG) / (cfg.amp * 2 + 0.01)));
      tmp.copy(cAlt).lerp(cGround, 0.5 + n * 0.5).lerp(cPeak, t * 0.8);
    } else {
      const altT = Math.max(0, Math.min(1, (h - yG) / (cfg.amp * 1.75 + 0.01)));
      tmp.copy(cAlt).lerp(cGround, 0.5 + n * 0.5);
      tmp.lerp(cPeak, Math.pow(altT, 1.25) * 0.78);
    }
    // 细碎明暗斑
    const lut = 1 + n2 * 0.06;
    tmp.r = Math.min(1, tmp.r * lut);
    tmp.g = Math.min(1, tmp.g * lut);
    tmp.b = Math.min(1, tmp.b * lut);
    // 湖岸 / 水下
    const lf = lakeFactor(tr, theme, x, z);
    if (lf) {
      const shore = 1 - smoothstep(0.82, 1.22, lf.q);
      tmp.lerp(cShore, shore * 0.72);
      if (h < waterLevel + 0.35) {
        tmp.lerp(cWater, 0.62);
        tmp.multiplyScalar(0.78);
      }
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return { geometry: geo, lakes, waterLevel, cfg };
}

export function terrainMaterial(theme: ThemeDef): THREE.MeshStandardMaterial {
  const cfg = cfgOf(theme);
  const seed = cfg.cloudSea ? 9 : theme.id === "ocean" || theme.id === "beach" || theme.id === "aurora" ? 5 : 2;
  const watery = theme.id === "ocean" || theme.id === "beach" || theme.id === "aurora" || cfg.cloudSea;
  const tex = getGroundDetailTexture(seed, watery);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: tex,
    roughness: cfg.cloudSea ? 1 : theme.id === "ice" ? 0.55 : 0.96,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });
  if (cfg.cloudSea) {
    mat.emissive = new THREE.Color("#9fc8ff");
    mat.emissiveIntensity = 0.22;
  }
  return mat;
}

export function waterMaterial(theme: ThemeDef): THREE.MeshStandardMaterial {
  const cfg = cfgOf(theme);
  const lava = !!cfg.lakeEmissive;
  return new THREE.MeshStandardMaterial({
    color: cfg.lakeColor ?? theme.water ?? "#3aa7e8",
    roughness: lava ? 0.5 : cfg.lakeRough ?? 0.08,
    metalness: lava ? 0.0 : 0.3,
    emissive: new THREE.Color(cfg.lakeEmissive ?? "#000000"),
    emissiveIntensity: cfg.lakeEmissiveIntensity ?? 0,
    transparent: !lava,
    opacity: cfg.lakeOpacity ?? 0.9,
    envMapIntensity: 1.1,
  });
}

export { cfgOf as terrainCfg, distToTrack };
