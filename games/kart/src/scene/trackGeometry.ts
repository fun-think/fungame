/** 由 TrackRuntime 生成路面、路肩、护栏、护坡、反重力覆盖层与跳台等几何体。 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ThemeDef } from "../game/types";
import { antiAtFrac, type TrackRuntime } from "../game/spline";

export interface Section {
  lat: number;
  h: number;
}

export interface StripOptions {
  /** 采样起止（含 i0，含 i1；i1 可以等于 n 表示绕回起点） */
  i0?: number;
  i1?: number;
  vScale?: number;
  color?: (sample: number, s: number, section: number, t: number) => [number, number, number];
  flipU?: boolean;
}

/** 构建一条沿赛道中心线的带状网格。sections 的 lat 递增时正面朝上。 */
export function buildStrip(tr: TrackRuntime, sections: Section[], opts: StripOptions = {}): THREE.BufferGeometry {
  const n = tr.n;
  const i0 = opts.i0 ?? 0;
  const i1 = opts.i1 ?? n;
  const rows = i1 - i0 + 1;
  const S = sections.length;
  const pos = new Float32Array(rows * S * 3);
  const uv = new Float32Array(rows * S * 2);
  const col = opts.color ? new Float32Array(rows * S * 3) : null;
  const vScale = opts.vScale ?? 10;
  const tmp = new THREE.Color();

  for (let r = 0; r < rows; r++) {
    const si = (i0 + r) % n;
    const s = (i0 + r) * tr.ds;
    const cx = tr.px[si];
    const cy = tr.py[si];
    const cz = tr.pz[si];
    const rx = tr.rx[si];
    const rz = tr.rz[si];
    const bank = tr.bank[si];
    for (let j = 0; j < S; j++) {
      const sec = sections[j];
      const k = (r * S + j) * 3;
      pos[k] = cx + rx * sec.lat;
      pos[k + 1] = cy + bank * sec.lat + sec.h;
      pos[k + 2] = cz + rz * sec.lat;
      const u = j / Math.max(1, S - 1);
      const k2 = (r * S + j) * 2;
      uv[k2] = opts.flipU ? 1 - u : u;
      uv[k2 + 1] = s / vScale;
      if (col && opts.color) {
        const c = opts.color(si, s, j, u);
        tmp.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
        col[k] = tmp.r;
        col[k + 1] = tmp.g;
        col[k + 2] = tmp.b;
      }
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let j = 0; j < S - 1; j++) {
      const a = r * S + j;
      const b = a + 1;
      const c = a + S;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (col) geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function hexRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  // 输出 sRGB 分量，交给 buildStrip 按 sRGB 写入顶点色
  const out = { r: 0, g: 0, b: 0 };
  c.getRGB(out, THREE.SRGBColorSpace);
  return [out.r, out.g, out.b];
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function buildRoadGeometry(tr: TrackRuntime, theme: ThemeDef): THREE.BufferGeometry {
  const hw = tr.halfWidth;
  const sections: Section[] = [
    { lat: -hw, h: 0 },
    { lat: -hw * 0.5, h: 0 },
    { lat: 0, h: 0 },
    { lat: hw * 0.5, h: 0 },
    { lat: hw, h: 0 },
  ];
  if (theme.rainbow) {
    return buildStrip(tr, sections, {
      vScale: 18,
      color: (si, s, _j, t) => {
        const hue = (((s / tr.length) * 1.5 + t * 0.22 + (si % 12) * 0.004) % 1 + 1) % 1;
        const c = new THREE.Color().setHSL(hue, 0.86, 0.45 + 0.06 * Math.sin(s * 0.11 + t * 6));
        const o = { r: 0, g: 0, b: 0 };
        c.getRGB(o, THREE.SRGBColorSpace);
        return [o.r, o.g, o.b];
      },
    });
  }
  return buildStrip(tr, sections, { vScale: 13 });
}

export function buildEdgeLinesGeometry(tr: TrackRuntime): THREE.BufferGeometry {
  const hw = tr.halfWidth;
  const w = 0.22;
  const a = buildStrip(tr, [
    { lat: -hw + 0.04, h: 0.024 },
    { lat: -hw + 0.04 + w, h: 0.024 },
  ]);
  const b = buildStrip(tr, [
    { lat: hw - 0.04 - w, h: 0.024 },
    { lat: hw - 0.04, h: 0.024 },
  ]);
  const merged = mergeGeometries([a, b], false);
  a.dispose();
  b.dispose();
  return merged ?? buildStrip(tr, [{ lat: -hw + 0.04, h: 0.024 }, { lat: -hw + 0.04 + w, h: 0.024 }]);
}

export function buildCurb(tr: TrackRuntime, theme: ThemeDef): THREE.BufferGeometry {
  const hw = tr.halfWidth;
  const cw = 0.58;
  const A = hexRgb(theme.curbA);
  const B = hexRgb(theme.curbB);
  const stripe = Math.max(1, Math.round(2.1 / tr.ds));
  const colorAt = (si: number): [number, number, number] => (Math.floor(si / stripe) % 2 === 0 ? A : B);
  const l = buildStrip(
    tr,
    [
      { lat: -hw - cw, h: 0.08 },
      { lat: -hw, h: 0.035 },
    ],
    { color: (si) => colorAt(si) },
  );
  const r = buildStrip(
    tr,
    [
      { lat: hw, h: 0.035 },
      { lat: hw + cw, h: 0.08 },
    ],
    { color: (si) => colorAt(si) },
  );
  const merged = mergeGeometries([l, r], false) ?? l;
  l.dispose();
  r.dispose();
  return merged;
}

export function buildShoulderGeometry(tr: TrackRuntime, theme: ThemeDef): THREE.BufferGeometry {
  const inner = tr.halfWidth + 0.58;
  const outer = tr.shoulderOuter;
  const c = hexRgb(theme.shoulder);
  const colorAt = (si: number, j: number): [number, number, number] => {
    const shade = 0.9 + 0.1 * Math.sin(si * 0.21 + j);
    return [c[0] * shade, c[1] * shade, c[2] * shade];
  };
  const l = buildStrip(
    tr,
    [
      { lat: -outer, h: 0.0 },
      { lat: -inner, h: 0.025 },
    ],
    { color: (si, _s, j) => colorAt(si, 1 - j) },
  );
  const r = buildStrip(
    tr,
    [
      { lat: inner, h: 0.025 },
      { lat: outer, h: 0.0 },
    ],
    { color: (si, _s, j) => colorAt(si, j) },
  );
  const merged = mergeGeometries([l, r], false) ?? l;
  l.dispose();
  r.dispose();
  return merged;
}

export interface WallGeo {
  inner: THREE.BufferGeometry;
  caps: THREE.BufferGeometry;
}

export function buildWalls(tr: TrackRuntime, theme: ThemeDef): WallGeo {
  const lat = tr.maxLat;
  const topW = 0.32;
  const H = 0.95;
  const A = hexRgb(theme.wallA);
  const B = hexRgb(theme.wallB);
  const AC = hexRgb(theme.accent);
  const BC = hexRgb(theme.accent2);
  const stripe = Math.max(2, Math.round(3.6 / tr.ds));
  const col = (si: number): [number, number, number] => {
    const f = (si * tr.ds) / tr.length;
    if (antiAtFrac(tr, f)) return Math.floor(si / stripe) % 2 === 0 ? AC : BC;
    return Math.floor(si / stripe) % 2 === 0 ? A : B;
  };
  // 内侧面（靠近赛道）：分别构建左右并合并
  const lInner = buildStrip(tr, [
    { lat: -lat, h: H },
    { lat: -lat, h: 0.02 },
  ], { color: (si, _s, j) => (j === 0 ? [0.85, 0.85, 0.88] : col(si)) });
  const rInner = buildStrip(tr, [
    { lat: lat, h: 0.02 },
    { lat: lat, h: H },
  ], { color: (si, _s, j) => (j === 1 ? [0.85, 0.85, 0.88] : col(si)) });
  const inner = mergeGeometries([lInner, rInner], false) ?? lInner;
  lInner.dispose();
  rInner.dispose();

  const lCap = buildStrip(tr, [
    { lat: -lat - topW, h: H },
    { lat: -lat, h: H },
  ], { color: (si) => col(si) });
  const rCap = buildStrip(tr, [
    { lat: lat, h: H },
    { lat: lat + topW, h: H },
  ], { color: (si) => col(si) });
  const caps = mergeGeometries([lCap, rCap], false) ?? lCap;
  lCap.dispose();
  rCap.dispose();
  return { inner, caps };
}

export function buildSkirtGeometry(tr: TrackRuntime, theme: ThemeDef): THREE.BufferGeometry {
  const n = tr.n;
  const base = tr.shoulderOuter;
  const gY = tr.groundY;
  const cShoulder = hexRgb(theme.shoulder);
  const cGround = hexRgb(theme.ground);
  const cAlt = hexRgb(theme.groundAlt);
  const rows = n + 1;
  const S = 4;
  const lats = [0, 3.4, 8.8, 24];
  const pos = new Float32Array(rows * 2 * S * 3);
  const col = new Float32Array(rows * 2 * S * 3);
  const uv = new Float32Array(rows * 2 * S * 2);
  const tmp = new THREE.Color();
  let vp = 0;
  for (let side = -1; side <= 1; side += 2) {
    for (let r = 0; r < rows; r++) {
      const si = r % n;
      const proad = tr.py[si];
      const lat = side * (base + lats[0]);
      for (let j = 0; j < S; j++) {
        const al = base + lats[j];
        const sx = tr.px[si] + tr.rx[si] * side * al;
        const sz = tr.pz[si] + tr.rz[si] * side * al;
        let y: number;
        if (j === 0) y = proad + tr.bank[si] * lat + 0.0;
        else if (j === 1) y = proad + (gY - proad) * 0.42;
        else if (j === 2) y = gY - 0.02;
        else y = gY - 0.08;
        pos[vp] = sx;
        pos[vp + 1] = y;
        pos[vp + 2] = sz;
        let c: [number, number, number];
        if (j === 0) c = cShoulder;
        else if (j === 1) c = mixRgb(cShoulder, j === 1 && r % 5 === 0 ? cAlt : cGround, 0.72);
        else if (j === 2) c = mixRgb(cGround, cAlt, 0.4 + 0.2 * Math.sin(si * 0.13));
        else c = cAlt;
        tmp.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
        col[vp] = tmp.r;
        col[vp + 1] = tmp.g;
        col[vp + 2] = tmp.b;
        uv[(vp / 3) * 2] = j / (S - 1);
        uv[(vp / 3) * 2 + 1] = r / 8;
        vp += 3;
      }
    }
  }
  const idx: number[] = [];
  for (let side = 0; side < 2; side++) {
    const off = side * rows * S;
    for (let r = 0; r < rows - 1; r++) {
      for (let j = 0; j < S - 1; j++) {
        const a = off + r * S + j;
        const b = a + 1;
        const c = a + S;
        const d = c + 1;
        // 两侧采用相反绕序，使法线都朝上
        if (side === 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** 反重力区间路面叠加层（含 u/v，v 沿赛道滚动） */
export function buildAntiRoadGeometry(tr: TrackRuntime, startFrac: number, endFrac: number): THREE.BufferGeometry {
  const n = tr.n;
  const i0 = Math.max(0, Math.floor(startFrac * n));
  const i1 = Math.min(n, Math.ceil(endFrac * n));
  const hw = tr.halfWidth * 0.97;
  return buildStrip(
    tr,
    [
      { lat: -hw, h: 0.035 },
      { lat: hw, h: 0.035 },
    ],
    { i0, i1, vScale: 16 },
  );
}

/** 反重力区间的霓虹护栏顶条 */
export function buildAntiEdgeGeometry(tr: TrackRuntime, startFrac: number, endFrac: number): THREE.BufferGeometry {
  const n = tr.n;
  const i0 = Math.max(0, Math.floor(startFrac * n));
  const i1 = Math.min(n, Math.ceil(endFrac * n));
  const lat = tr.maxLat;
  const a = buildStrip(tr, [
    { lat: -lat - 0.36, h: 0.985 },
    { lat: -lat + 0.04, h: 0.985 },
  ], { i0, i1 });
  const b = buildStrip(tr, [
    { lat: lat - 0.04, h: 0.985 },
    { lat: lat + 0.36, h: 0.985 },
  ], { i0, i1 });
  const merged = mergeGeometries([a, b], false) ?? a;
  a.dispose();
  b.dispose();
  return merged;
}

/** 跳台楔形几何：顶面（带 UV）与两侧面；原点在坡顶，沿 -Z 方向下降到地面 */
export function buildRampGeometries(width: number, length: number, height: number): {
  top: THREE.BufferGeometry;
  sides: THREE.BufferGeometry;
} {
  const steps = 10;
  const cols = 4;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= steps; r++) {
    const t = r / steps; // 0 = 坡顶(z=0)，1 = 坡底(z=-length)
    const z = -length * t;
    const h = 0.03 + height * Math.pow(1 - t, 1.65);
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = (u - 0.5) * width;
      // 轻微弧形横截面
      const crown = Math.sin(u * Math.PI) * 0.08 * (1 - t);
      pos.push(x, h + crown, z);
      uv.push(u, t);
    }
  }
  for (let r = 0; r < steps; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      // 顶面朝上：从坡顶看向坡底时 x 向右
      idx.push(a, b, d, b, e, d);
    }
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  top.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  top.setIndex(idx);
  top.computeVertexNormals();
  top.computeBoundingSphere();

  // 侧面 + 前立面
  const sp: number[] = [];
  const si: number[] = [];
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    const base = sp.length / 3;
    sp.push(...a, ...b, ...c, ...d);
    si.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  };
  for (const sideX of [-width / 2, width / 2]) {
    for (let r = 0; r < steps; r++) {
      const t0 = r / steps;
      const t1 = (r + 1) / steps;
      const z0 = -length * t0;
      const z1 = -length * t1;
      const h0 = 0.03 + height * Math.pow(1 - t0, 1.65);
      const h1 = 0.03 + height * Math.pow(1 - t1, 1.65);
      pushQuad([sideX, 0, z0], [sideX, 0, z1], [sideX, h0, z0], [sideX, h1, z1]);
    }
  }
  // 坡顶立面（朝 +Z）
  pushQuad([-width / 2, 0, 0], [width / 2, 0, 0], [-width / 2, 0.03 + height, 0], [width / 2, 0.03 + height, 0]);
  const sides = new THREE.BufferGeometry();
  sides.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
  sides.setIndex(si);
  sides.computeVertexNormals();
  sides.computeBoundingSphere();
  return { top, sides };
}
