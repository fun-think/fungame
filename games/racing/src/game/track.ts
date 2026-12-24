import * as THREE from "three";

/** 赛道宽度（米） */
export const TRACK_WIDTH = 15;
/** 护栏高度（米） */
export const WALL_HEIGHT = 1.6;
/** 赛道采样段数 */
export const SEGMENTS = 420;
/** AI 对手数量 */
export const AI_COUNT = 2;

/** 操场跑道：两条长直道（沿 x 方向）+ 两端半圆，没有急弯与发卡弯 */
const STRAIGHT_HALF = 200;
/** 端部半圆半径（米）：决定弯道缓急 */
const BEND_RADIUS = 130;
/** 中心线控制点间距（米）：等距取点才能让 Catmull-Rom 贴合直线与圆弧 */
const CONTROL_STEP = 10;

/** 按弧长等距取中心线：北直道 → 东半圆 → 南直道 → 西半圆 */
const CONTROL_POINTS: Array<[number, number]> = (() => {
  const straight = STRAIGHT_HALF * 2;
  const bend = Math.PI * BEND_RADIUS;
  const total = straight * 2 + bend * 2;
  const count = Math.round(total / CONTROL_STEP);
  const step = total / count;
  const points: Array<[number, number]> = [];

  for (let i = 0; i < count; i++) {
    const s = i * step;
    let x = 0;
    let z = 0;

    if (s < straight) {
      x = -STRAIGHT_HALF + s;
      z = BEND_RADIUS;
    } else if (s < straight + bend) {
      const a = Math.PI / 2 - (s - straight) / BEND_RADIUS;
      x = STRAIGHT_HALF + Math.cos(a) * BEND_RADIUS;
      z = Math.sin(a) * BEND_RADIUS;
    } else if (s < straight + bend + straight) {
      x = STRAIGHT_HALF - (s - straight - bend);
      z = -BEND_RADIUS;
    } else {
      const a = -Math.PI / 2 - (s - straight - bend - straight) / BEND_RADIUS;
      x = -STRAIGHT_HALF + Math.cos(a) * BEND_RADIUS;
      z = Math.sin(a) * BEND_RADIUS;
    }

    points.push([x, z]);
  }

  return points;
})();

export const curve = new THREE.CatmullRomCurve3(
  CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  true,
  "catmullrom",
  0.5
);

export const TRACK_LENGTH = curve.getLength();

interface Rows {
  points: THREE.Vector3[];
  tangents: THREE.Vector3[];
  sides: THREE.Vector3[];
}

function buildRows(): Rows {
  const points = curve.getSpacedPoints(SEGMENTS);
  const n = SEGMENTS;
  const tangents: THREE.Vector3[] = [];
  const sides: THREE.Vector3[] = [];

  for (let i = 0; i <= n; i++) {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const tangent = new THREE.Vector3(next.x - prev.x, 0, next.z - prev.z).normalize();
    tangents.push(tangent);
    // 水平横向向量（与切线垂直）
    sides.push(new THREE.Vector3(tangent.z, 0, -tangent.x));
  }

  return { points, tangents, sides };
}

const ROWS = buildRows();

export interface TrackSample {
  p: THREE.Vector3;
  tangent: THREE.Vector3;
  side: THREE.Vector3;
  angle: number;
}

export const SAMPLES: TrackSample[] = ROWS.points.slice(0, SEGMENTS).map((p, i) => ({
  p,
  tangent: ROWS.tangents[i],
  side: ROWS.sides[i],
  angle: Math.atan2(ROWS.tangents[i].x, ROWS.tangents[i].z),
}));

export const START = SAMPLES[0];

export interface TrackPoint {
  x: number;
  z: number;
  angle: number;
}

/** 按 0..1 的进度取样赛道中心线，lateral 为横向偏移（正值朝 side 方向） */
export function sampleAt(u: number, lateral = 0): TrackPoint {
  const n = SAMPLES.length;
  const f = (((u % 1) + 1) % 1) * n;
  const i = Math.floor(f);
  const t = f - i;
  const a = SAMPLES[i];
  const b = SAMPLES[(i + 1) % n];

  const px = a.p.x + (b.p.x - a.p.x) * t;
  const pz = a.p.z + (b.p.z - a.p.z) * t;
  const sx = a.side.x + (b.side.x - a.side.x) * t;
  const sz = a.side.z + (b.side.z - a.side.z) * t;
  const tx = a.tangent.x + (b.tangent.x - a.tangent.x) * t;
  const tz = a.tangent.z + (b.tangent.z - a.tangent.z) * t;
  const len = Math.hypot(sx, sz) || 1;

  return {
    x: px + (sx / len) * lateral,
    z: pz + (sz / len) * lateral,
    angle: Math.atan2(tx, tz),
  };
}

/** 找到最近采样点，返回 0..1 的赛道进度 */
export function nearestU(x: number, z: number): number {
  let best = Infinity;
  let bestIndex = 0;

  for (let i = 0; i < SAMPLES.length; i++) {
    const p = SAMPLES[i].p;
    const dx = p.x - x;
    const dz = p.z - z;
    const dist = dx * dx + dz * dz;
    if (dist < best) {
      best = dist;
      bestIndex = i;
    }
  }

  return bestIndex / SAMPLES.length;
}

/** 每段采样的弧长 */
const SEG_LEN = TRACK_LENGTH / SAMPLES.length;

/** 河流中心线（沿 z 轴穿过赛场）与河槽半宽 */
export const RIVER_X = 0;
export const RIVER_HALF = 9;
/** 河槽从满深过渡到自然地面的肩宽 */
export const RIVER_SHOULDER = 14;
/** 河床下切深度 */
export const RIVER_DEPTH = 5.5;
/** 水面高度 */
export const WATER_Y = -2.4;
/** 水面半宽（需大于水陆交界，否则水面边缘会悬空） */
export const WATER_HALF = 30;

export interface RiverGap {
  u: number;
  index: number;
}

/** 赛道穿过河带的交点（按 z 排序） */
const CROSSINGS = (() => {
  const n = SAMPLES.length;
  const clusters: number[][] = [];
  let current: number[] = [];

  for (let i = 0; i < n; i++) {
    if (Math.abs(SAMPLES[i].p.x - RIVER_X) <= RIVER_HALF) {
      current.push(i);
    } else if (current.length > 0) {
      clusters.push(current);
      current = [];
    }
  }
  if (current.length > 0) clusters.push(current);

  return clusters
    .map((cluster) => {
      const index = cluster[Math.floor(cluster.length / 2)];
      return { index, u: index / n };
    })
    .sort((a, b) => SAMPLES[a.index].p.z - SAMPLES[b.index].p.z);
})();

/** 河面上没有桥，每处跨河点都是一段必须靠跳板飞跃的缺口 */
export const GAPS: RiverGap[] = CROSSINGS;

/** 跨河缺口长度（米）：满速踩跳板可越过，不踩跳板必掉河（要盖住整条河面） */
export const GAP_LENGTH = 22;

const GAP_INDEXES = Math.max(1, Math.round(GAP_LENGTH / SEG_LEN));
const GAP_HALF = Math.floor(GAP_INDEXES / 2);

/** 该采样段是否落在某个跨河缺口内（路面、护栏、护栏碰撞体共用） */
export function inGap(index: number): boolean {
  const n = SAMPLES.length;
  const i = (((index % n) + n) % n);
  for (const gap of GAPS) {
    if (((i - gap.index + GAP_HALF + n) % n) < GAP_INDEXES) return true;
  }
  return false;
}

/** 到最近跨河缺口的距离（米，取前后较近一侧） */
export function toGapMeters(u: number): number {
  let best = Infinity;
  for (const gap of GAPS) {
    const raw = ((((u - gap.u) % 1) + 1) % 1) * TRACK_LENGTH;
    best = Math.min(best, Math.min(raw, TRACK_LENGTH - raw));
  }
  return best;
}

/** 沿行驶方向到下一个跨河缺口的距离（米） */
export function nextGapMeters(u: number): number {
  let best = Infinity;
  for (const gap of GAPS) {
    best = Math.min(best, ((((gap.u - u) % 1) + 1) % 1) * TRACK_LENGTH);
  }
  return best;
}

/** 沿行驶方向已经经过的最近缺口 */
export function gapBehind(u: number): RiverGap {
  let best = GAPS[0];
  let bestBack = Infinity;
  for (const gap of GAPS) {
    const back = (((u - gap.u) % 1) + 1) % 1;
    if (back < bestBack) {
      bestBack = back;
      best = gap;
    }
  }
  return best;
}

export interface Straight {
  fromU: number;
  toU: number;
  midU: number;
  length: number;
}

/** 找出足够长的直线段（用采样点到直线段起点切线的横向偏差判定），供金币与跳板摆位 */
export function findStraights(minLength = 60, tolerance = 1.2): Straight[] {
  const n = SAMPLES.length;
  const straights: Straight[] = [];
  let i = 0;

  while (i < n) {
    const origin = SAMPLES[i].p;
    const tangent = SAMPLES[i].tangent;
    let j = i + 1;

    while (j < i + n / 2) {
      const p = SAMPLES[j % n].p;
      const dx = p.x - origin.x;
      const dz = p.z - origin.z;
      if (Math.abs(dx * tangent.z - dz * tangent.x) > tolerance) break;
      j++;
    }

    const count = j - i;
    if (count * SEG_LEN >= minLength) {
      const mid = (i + j) / 2;
      straights.push({
        fromU: i / n,
        toU: j / n,
        midU: (mid % n) / n,
        length: count * SEG_LEN,
      });
      i = j;
    } else {
      i++;
    }
  }

  return straights;
}

export function createRoadGeometry(): THREE.BufferGeometry {
  const { points, sides } = ROWS;
  const n = SEGMENTS;
  const half = TRACK_WIDTH / 2;
  /** 贴图按世界长度铺瓦（约 22 米一循环），赛道加长后纹理密度不变 */
  const tiles = Math.round(TRACK_LENGTH / 22.2);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const p = points[i];
    const s = sides[i];
    positions.push(p.x + s.x * half, 0, p.z + s.z * half);
    positions.push(p.x - s.x * half, 0, p.z - s.z * half);
    const v = (i / n) * tiles;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < n; i++) {
    if (inGap(i)) continue;
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createWallGeometry(sign: 1 | -1): THREE.BufferGeometry {
  const { points, sides } = ROWS;
  const n = SEGMENTS;
  const offset = TRACK_WIDTH / 2 + 0.12;
  /** 护栏红白条纹按世界长度铺瓦（约 6.4 米一循环） */
  const tiles = Math.round(TRACK_LENGTH / 6.4);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const p = points[i];
    const s = sides[i];
    const x = p.x + s.x * offset * sign;
    const z = p.z + s.z * offset * sign;
    positions.push(x, 0, z, x, WALL_HEIGHT, z);
    const v = (i / n) * tiles;
    uvs.push(v, 0, v, 1);
  }

  for (let i = 0; i < n; i++) {
    if (inGap(i)) continue;
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export interface WallBlock {
  pos: [number, number, number];
  rotY: number;
  half: [number, number, number];
}

/** 护栏碰撞体（沿赛道左右两侧分段） */
export const WALL_BLOCKS: WallBlock[] = (() => {
  const blocks: WallBlock[] = [];
  const n = SAMPLES.length;
  const step = 4;
  const offset = TRACK_WIDTH / 2 + 0.12;
  const halfDepth = (SEG_LEN * step) / 2 + 0.15;

  for (let i = 0; i < n; i += step) {
    if (inGap(i) || inGap(i + step)) continue;

    const a = SAMPLES[i];
    const b = SAMPLES[(i + step) % n];
    const mx = (a.p.x + b.p.x) / 2;
    const mz = (a.p.z + b.p.z) / 2;
    const rotY = Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z);
    const sx = (a.side.x + b.side.x) / 2;
    const sz = (a.side.z + b.side.z) / 2;
    const len = Math.hypot(sx, sz) || 1;

    for (const sign of [1, -1]) {
      blocks.push({
        pos: [mx + (sx / len) * offset * sign, WALL_HEIGHT / 2, mz + (sz / len) * offset * sign],
        rotY,
        half: [0.3, WALL_HEIGHT / 2, halfDepth],
      });
    }
  }

  return blocks;
})();

export interface AiSetup {
  startU: number;
  lane: number;
  color: string;
}

export const AI_SETUP: AiSetup[] = [
  { startU: 0.02, lane: 2.8, color: "#3aa7ff" },
  { startU: 0.03, lane: -2.8, color: "#5ce08a" },
];

export interface TreeData {
  x: number;
  z: number;
  scale: number;
  hue: number;
  /** true 为阔叶树，false 为针叶树 */
  broad: boolean;
  rot: number;
}

function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 树到赛道中心线的最小距离：路面上和紧贴路边不长树 */
const TREE_CLEARANCE = TRACK_WIDTH / 2 + 6;

/** 该点是否离赛道太近（弯道内侧的横向偏移可能把树甩到另一段赛道上） */
function nearTrack(x: number, z: number): boolean {
  const limit = TREE_CLEARANCE * TREE_CLEARANCE;
  for (const sample of SAMPLES) {
    const dx = sample.p.x - x;
    const dz = sample.p.z - z;
    if (dx * dx + dz * dz < limit) return true;
  }
  return false;
}

export function makeTrees(count: number): TreeData[] {
  const random = mulberry32(20261116);
  const trees: TreeData[] = [];

  for (let attempt = 0; trees.length < count && attempt < count * 20; attempt++) {
    const u = random();
    const sign = random() > 0.5 ? 1 : -1;
    const offset = 26 + random() * 118;
    const point = sampleAt(u, sign * offset);
    if (nearTrack(point.x, point.z)) continue;
    trees.push({
      x: point.x,
      z: point.z,
      scale: 0.7 + random() * 1.25,
      hue: 0.22 + random() * 0.13,
      broad: random() > 0.68,
      rot: random() * Math.PI * 2,
    });
  }

  return trees;
}

export const MAP = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const sample of SAMPLES) {
    minX = Math.min(minX, sample.p.x);
    maxX = Math.max(maxX, sample.p.x);
    minZ = Math.min(minZ, sample.p.z);
    maxZ = Math.max(maxZ, sample.p.z);
  }

  const size = 100;
  const pad = 8;
  const scale = (size - pad * 2) / Math.max(maxX - minX, maxZ - minZ);
  const offsetX = (size - (maxX - minX) * scale) / 2;
  const offsetZ = (size - (maxZ - minZ) * scale) / 2;

  const path = SAMPLES.map((sample, index) => {
    const x = offsetX + (sample.p.x - minX) * scale;
    const z = offsetZ + (sample.p.z - minZ) * scale;
    return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${z.toFixed(2)}`;
  }).join(" ");

  return {
    path: `${path} Z`,
    toSvg(x: number, z: number): [number, number] {
      return [offsetX + (x - minX) * scale, offsetZ + (z - minZ) * scale];
    },
  };
})();

export function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#35383e";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4800; i++) {
    const shade = Math.floor(38 + Math.random() * 36);
    ctx.fillStyle = `rgba(${shade},${shade},${shade + 5},0.35)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6);
  }

  ctx.fillStyle = "#e8ecf1";
  ctx.fillRect(9, 0, 6, 256);
  ctx.fillRect(241, 0, 6, 256);
  ctx.fillRect(124, 0, 8, 126);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "#e23b2e";
  ctx.fillRect(0, 0, 32, 64);
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(0, 60, 64, 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#15181d";
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      if ((row + col) % 2 === 0) {
        ctx.fillRect(col * 32, row * 32, 32, 32);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
