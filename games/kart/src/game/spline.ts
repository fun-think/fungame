/** 赛道样条采样、运行时帧、特色点解析与小地图数据（纯数学，可用于 Vitest）。 */
import * as THREE from "three";
import type { TrackDef } from "./types";

export const TRACK_SAMPLES = 720;

export interface RampSpot {
  id: number;
  frac: number;
  s: number;
  glider: boolean;
  length: number;
}

export interface BoostSpot {
  id: number;
  frac: number;
  s: number;
  x: number;
  halfW: number;
}

export interface BoxSpot {
  id: number;
  row: number;
  frac: number;
  s: number;
  x: number;
}

export interface CoinSpot {
  id: number;
  frac: number;
  s: number;
  x: number;
}

export interface AntiZone {
  startFrac: number;
  endFrac: number;
  startS: number;
  endS: number;
}

export interface TrackRuntime {
  def: TrackDef;
  n: number;
  length: number;
  ds: number;
  halfWidth: number;
  /** 路肩外沿（离中心线的横向距离），可行驶最大范围 = maxLat */
  shoulderOuter: number;
  maxLat: number;
  laps: number;
  groundY: number;
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  tx: Float32Array;
  tz: Float32Array;
  rx: Float32Array;
  rz: Float32Array;
  bank: Float32Array;
  curv: Float32Array;
  slope: Float32Array;
  boxes: BoxSpot[];
  coins: CoinSpot[];
  boosts: BoostSpot[];
  ramps: RampSpot[];
  anti: AntiZone[];
  control: [number, number, number][];
  minimap: [number, number][];
  minimapScale: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number };
}

export function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

export function fracOf(tr: TrackRuntime, dist: number): number {
  return mod(dist, tr.length) / tr.length;
}

/** 由 TrackDef 的 shape 参数生成控制点（闭合径向谐波 + 起伏） */
export function buildControlPoints(def: TrackDef): [number, number, number][] {
  const s = def.shape;
  const n = s.points ?? 16;
  const R = s.radius ?? 100;
  const out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2 + (s.rot ?? 0);
    let r = 1;
    r += (s.a2 ?? 0) * Math.cos(2 * th + (s.p2 ?? 0));
    r += (s.a3 ?? 0) * Math.cos(3 * th + (s.p3 ?? 0));
    r += (s.a4 ?? 0) * Math.cos(4 * th + (s.p4 ?? 0));
    r += (s.a5 ?? 0) * Math.cos(5 * th + (s.p5 ?? 0));
    r += (s.a6 ?? 0) * Math.cos(6 * th + (s.p6 ?? 0));
    r *= R;
    const x = r * Math.cos(th) * (s.sx ?? 1);
    const z = r * Math.sin(th) * (s.sz ?? 1);
    const y =
      (s.elev ?? 0) * Math.sin(th + (s.elevPhase ?? 0)) +
      (s.elev2 ?? 0) * Math.sin(2 * th + (s.elev2Phase ?? 0)) +
      (s.elev3 ?? 0) * Math.sin(3 * th + (s.elev3Phase ?? 0));
    out.push([x, y, z]);
  }
  return out;
}

const tmpPts: THREE.Vector3[] = [];

export function buildTrack(def: TrackDef): TrackRuntime {
  const n = TRACK_SAMPLES;
  const control = buildControlPoints(def);
  const pts = control.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  tmpPts.length = 0;
  tmpPts.push(...pts);
  const curve = new THREE.CatmullRomCurve3(tmpPts, true, "centripetal", 0.5);
  curve.arcLengthDivisions = 2000;
  curve.updateArcLengths();

  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const pz = new Float32Array(n);
  const tx = new Float32Array(n);
  const tz = new Float32Array(n);
  const rx = new Float32Array(n);
  const rz = new Float32Array(n);
  const bank = new Float32Array(n);
  const curv = new Float32Array(n);
  const slope = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    px[i] = p.x;
    py[i] = p.y;
    pz[i] = p.z;
  }
  let length = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    length += Math.hypot(px[j] - px[i], py[j] - py[i], pz[j] - pz[i]);
  }
  const ds = length / n;

  // 水平切线（按弧长差分，避免尖角）与右向量
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    let dx = px[b] - px[a];
    let dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    tx[i] = dx;
    tz[i] = dz;
    // right = tangent × up（XZ 平面）
    rx[i] = -dz;
    rz[i] = dx;
    slope[i] = (py[b] - py[a]) / (2 * ds);
  }

  // 有符号曲率：向 right 方向转为正
  const rawK = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    const dtx = (tx[b] - tx[a]) / (2 * ds);
    const dtz = (tz[b] - tz[a]) / (2 * ds);
    rawK[i] = dtx * rx[i] + dtz * rz[i];
  }
  // 平滑曲率（±4 采样）
  const R = 4;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -R; k <= R; k++) sum += rawK[(i + k + n) % n];
    curv[i] = sum / (2 * R + 1);
  }

  const halfWidth = def.halfWidth;
  const shoulderOuter = halfWidth + 0.55 + 1.25; // 路肩 + 缓冲带
  const maxLat = shoulderOuter + 0.15;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, px[i]);
    maxX = Math.max(maxX, px[i]);
    minZ = Math.min(minZ, pz[i]);
    maxZ = Math.max(maxZ, pz[i]);
    minY = Math.min(minY, py[i]);
    maxY = Math.max(maxY, py[i]);
  }

  for (let i = 0; i < n; i++) {
    bank[i] = THREE.MathUtils.clamp(-curv[i] * 2.0, -0.085, 0.085);
  }

  const bounds = { minX, maxX, minZ, maxZ, minY, maxY };
  const groundY = minY - 1.6;

  // 特色点
  const ramps: RampSpot[] = def.features.ramps.map((r, id) => ({
    id,
    frac: r.at,
    s: r.at * length,
    glider: r.glider,
    length: 5.2,
  }));
  const inFlight = (frac: number): boolean => {
    for (const r of ramps) {
      const end = r.frac + (r.glider ? 0.095 : 0.055);
      if (frac >= r.frac - 0.004 && frac <= end) return true;
    }
    return false;
  };

  const boxes: BoxSpot[] = [];
  let boxId = 0;
  const laneN = [-0.72, -0.36, 0, 0.36, 0.72];
  def.features.boxes.forEach((at, row) => {
    for (const ln of laneN) {
      boxes.push({ id: boxId++, row, frac: at, s: at * length, x: ln * halfWidth });
    }
  });

  const boosts: BoostSpot[] = [];
  def.features.boosts.forEach((b) => {
    if (inFlight(b.at) || b.at < 0.005 || b.at > 0.985) return;
    boosts.push({
      id: boosts.length,
      frac: b.at,
      s: b.at * length,
      x: THREE.MathUtils.clamp(b.lane, -0.72, 0.72) * halfWidth,
      halfW: 1.65,
    });
  });

  const coins: CoinSpot[] = [];
  def.features.coins.forEach((arc) => {
    for (let i = 0; i < arc.count; i++) {
      const t = (i + 0.5) / arc.count;
      const frac = arc.at + t * arc.len;
      if (frac > 0.965 || inFlight(frac)) continue;
      const ln = THREE.MathUtils.clamp(arc.lane + arc.wave * Math.sin(Math.PI * t), -0.84, 0.84);
      coins.push({ id: coins.length, frac, s: frac * length, x: ln * halfWidth });
    }
  });

  const anti: AntiZone[] = def.features.anti.map(([a, b]) => ({
    startFrac: Math.max(0, a),
    endFrac: Math.min(1, b),
    startS: Math.max(0, a) * length,
    endS: Math.min(1, b) * length,
  }));

  // 小地图归一化（保持宽高比，落在 [8..92] 的 100×100 视口内）
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const span = Math.max(spanX, spanZ);
  const scale = 84 / span;
  const ox = 50 - ((minX + maxX) / 2) * scale;
  const oz = 50 - ((minZ + maxZ) / 2) * scale;
  const minimap: [number, number][] = [];
  for (let i = 0; i < 160; i++) {
    const idx = Math.floor((i / 160) * n) % n;
    minimap.push([px[idx] * scale + ox, pz[idx] * scale + oz]);
  }

  return {
    def, n, length, ds, halfWidth, shoulderOuter, maxLat, laps: def.laps, groundY,
    px, py, pz, tx, tz, rx, rz, bank, curv, slope,
    boxes, coins, boosts, ramps, anti, control, minimap, minimapScale: scale, bounds,
  };
}

export interface FrameSample {
  x: number; y: number; z: number;
  tx: number; tz: number;
  rx: number; rz: number;
  bank: number;
  curv: number;
  slope: number;
}

export function sampleFrame(tr: TrackRuntime, dist: number, out: FrameSample): FrameSample {
  const s = mod(dist, tr.length);
  const f = s / tr.ds;
  const i0 = Math.floor(f) % tr.n;
  const i1 = (i0 + 1) % tr.n;
  const t = f - Math.floor(f);
  out.x = tr.px[i0] + (tr.px[i1] - tr.px[i0]) * t;
  out.y = tr.py[i0] + (tr.py[i1] - tr.py[i0]) * t;
  out.z = tr.pz[i0] + (tr.pz[i1] - tr.pz[i0]) * t;
  let tx = tr.tx[i0] + (tr.tx[i1] - tr.tx[i0]) * t;
  let tz = tr.tz[i0] + (tr.tz[i1] - tr.tz[i0]) * t;
  const tl = Math.hypot(tx, tz) || 1;
  tx /= tl;
  tz /= tl;
  out.tx = tx;
  out.tz = tz;
  out.rx = -tz;
  out.rz = tx;
  out.bank = tr.bank[i0] + (tr.bank[i1] - tr.bank[i0]) * t;
  out.curv = tr.curv[i0] + (tr.curv[i1] - tr.curv[i0]) * t;
  out.slope = tr.slope[i0] + (tr.slope[i1] - tr.slope[i0]) * t;
  return out;
}

export function makeFrame(): FrameSample {
  return { x: 0, y: 0, z: 0, tx: 0, tz: 1, rx: -1, rz: 0, bank: 0, curv: 0, slope: 0 };
}

/** 赛道空间 → 世界坐标 */
export function trackPoint(tr: TrackRuntime, dist: number, lat: number, yOff: number, out: THREE.Vector3): THREE.Vector3 {
  const s = mod(dist, tr.length);
  const f = s / tr.ds;
  const i0 = Math.floor(f) % tr.n;
  const i1 = (i0 + 1) % tr.n;
  const t = f - Math.floor(f);
  const x = tr.px[i0] + (tr.px[i1] - tr.px[i0]) * t;
  const y = tr.py[i0] + (tr.py[i1] - tr.py[i0]) * t;
  const z = tr.pz[i0] + (tr.pz[i1] - tr.pz[i0]) * t;
  let tx = tr.tx[i0] + (tr.tx[i1] - tr.tx[i0]) * t;
  let tz = tr.tz[i0] + (tr.tz[i1] - tr.tz[i0]) * t;
  const tl = Math.hypot(tx, tz) || 1;
  tx /= tl;
  tz /= tl;
  const rxv = -tz;
  const rzv = tx;
  const bnk = tr.bank[i0] + (tr.bank[i1] - tr.bank[i0]) * t;
  out.set(x + rxv * lat, y + lat * bnk + yOff, z + rzv * lat);
  return out;
}

export function antiAt(tr: TrackRuntime, dist: number): boolean {
  const s = mod(dist, tr.length);
  for (const z of tr.anti) {
    if (s >= z.startS && s <= z.endS) return true;
  }
  return false;
}

export function antiAtFrac(tr: TrackRuntime, frac: number): boolean {
  for (const z of tr.anti) {
    if (frac >= z.startFrac && frac <= z.endFrac) return true;
  }
  return false;
}

/** 世界坐标 → 小地图坐标 */
export function toMinimap(tr: TrackRuntime, x: number, z: number): [number, number] {
  // 与 buildTrack 相同映射：scale 与中心偏移
  const cx = (tr.bounds.minX + tr.bounds.maxX) / 2;
  const cz = (tr.bounds.minZ + tr.bounds.maxZ) / 2;
  return [50 + (x - cx) * tr.minimapScale, 50 + (z - cz) * tr.minimapScale];
}

/** 给定横向位置和曲线，返回路面高度（含侧倾） */
export function surfaceHeight(tr: TrackRuntime, dist: number, lat: number): number {
  const s = mod(dist, tr.length);
  const f = s / tr.ds;
  const i0 = Math.floor(f) % tr.n;
  const i1 = (i0 + 1) % tr.n;
  const t = f - Math.floor(f);
  const y = tr.py[i0] + (tr.py[i1] - tr.py[i0]) * t;
  const bnk = tr.bank[i0] + (tr.bank[i1] - tr.bank[i0]) * t;
  return y + lat * bnk;
}

/** 转向提示：前方一段距离内的平均有符号曲率（用于 AI 与箭头提示） */
export function curvatureAhead(tr: TrackRuntime, dist: number, ahead = 18, back = 4): number {
  const steps = 5;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const d = dist + back + ((ahead - back) * i) / (steps - 1);
    const s = mod(d, tr.length);
    const f = s / tr.ds;
    const i0 = Math.floor(f) % tr.n;
    const i1 = (i0 + 1) % tr.n;
    const t = f - Math.floor(f);
    sum += tr.curv[i0] + (tr.curv[i1] - tr.curv[i0]) * t;
  }
  return sum / steps;
}

export function curvatureAt(tr: TrackRuntime, dist: number): number {
  const s = mod(dist, tr.length);
  const f = s / tr.ds;
  const i0 = Math.floor(f) % tr.n;
  const i1 = (i0 + 1) % tr.n;
  const t = f - Math.floor(f);
  return tr.curv[i0] + (tr.curv[i1] - tr.curv[i0]) * t;
}
