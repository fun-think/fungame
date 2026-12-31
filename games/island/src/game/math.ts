/** 数学 / 噪声 / 射线求交（纯函数，可在 Vitest 中直接测试）。 */

export const TAU = Math.PI * 2;
export const PI = Math.PI;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  return smoothstep01((x - edge0) / (edge1 - edge0));
}

/** 把角度归一到 [-π, π] */
export function wrapAngle(a: number): number {
  let x = (a + PI) % TAU;
  if (x < 0) x += TAU;
  return x - PI;
}

/** 朝目标角度平滑转动，返回新角度 */
export function turnToward(current: number, target: number, maxDelta: number): number {
  const d = wrapAngle(target - current);
  if (Math.abs(d) <= maxDelta) return wrapAngle(target);
  return wrapAngle(current + Math.sign(d) * maxDelta);
}

export function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

/** 确定性 2D 哈希 → [0, 1) */
export function hash2(ix: number, iz: number, seed = 0): number {
  let h = (ix | 0) * 374761393 + (iz | 0) * 668265263 + (seed | 0) * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}

export function valueNoise2(x: number, z: number, seed = 0): number {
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
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

/** 分形噪声 → 约 [0, 1] */
export function fbm2(x: number, z: number, octaves = 3, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fz = z;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2(fx, fz, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.03;
    fz *= 1.97;
  }
  return sum / norm;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 射线与球求交，返回最近的非负 t；不相交返回 null。 */
export function raySphere(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  cx: number, cy: number, cz: number,
  r: number,
): number | null {
  const mx = ox - cx;
  const my = oy - cy;
  const mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t < 0) t = -b + s;
  return t < 0 ? null : t;
}

/**
 * 射线与轴对齐盒子（盒心 cx,cz，半尺寸 hx,hz，高度 y0..y1，绕 Y 轴旋转 rot）求交。
 * 返回最近非负 t（起点在盒内返回 0），不相交返回 null。
 */
export function rayObb(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  cx: number, cz: number,
  hx: number, hz: number,
  y0: number, y1: number,
  rot: number,
): number | null {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // 世界 → 局部：lx = wx*c - wz*s, lz = wx*s + wz*c
  const rx = ox - cx;
  const rz = oz - cz;
  const lox = rx * c - rz * s;
  const loz = rx * s + rz * c;
  const ldx = dx * c - dz * s;
  const ldz = dx * s + dz * c;
  let tmin = 0;
  let tmax = Infinity;

  // X slab
  if (Math.abs(ldx) < 1e-9) {
    if (lox < -hx || lox > hx) return null;
  } else {
    let t1 = (-hx - lox) / ldx;
    let t2 = (hx - lox) / ldx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  // Z slab
  if (Math.abs(ldz) < 1e-9) {
    if (loz < -hz || loz > hz) return null;
  } else {
    let t1 = (-hz - loz) / ldz;
    let t2 = (hz - loz) / ldz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  // Y slab
  if (Math.abs(dy) < 1e-9) {
    if (oy < y0 || oy > y1) return null;
  } else {
    let t1 = (y0 - oy) / dy;
    let t2 = (y1 - oy) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin <= tmax ? tmin : null;
}

/** 射线与竖直圆柱（中心 cx,cz，半径 r，高度 y0..y1）求交。 */
export function rayCylinder(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  cx: number, cz: number,
  r: number,
  y0: number, y1: number,
): number | null {
  let best: number | null = null;
  const fx = ox - cx;
  const fz = oz - cz;
  const a = dx * dx + dz * dz;
  if (a > 1e-12) {
    const b = 2 * (fx * dx + fz * dz);
    const c = fx * fx + fz * fz - r * r;
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (t < 0) continue;
        const y = oy + dy * t;
        if (y >= y0 && y <= y1) {
          if (best === null || t < best) best = t;
        }
      }
    }
  }
  // 顶盖 / 底盖
  if (Math.abs(dy) > 1e-9) {
    for (const cap of [y0, y1]) {
      const t = (cap - oy) / dy;
      if (t < 0) continue;
      const px = ox + dx * t - cx;
      const pz = oz + dz * t - cz;
      if (px * px + pz * pz <= r * r) {
        if (best === null || t < best) best = Math.min(best ?? t, t);
      }
    }
  }
  return best;
}

/** 2D 点到线段距离，同时返回最近点参数 t */
export function pointSegment2D(
  px: number, pz: number,
  ax: number, az: number, bx: number, bz: number,
): { dist: number; t: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 1e-9 ? ((px - ax) * abx + (pz - az) * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const qx = ax + abx * t;
  const qz = az + abz * t;
  return { dist: Math.hypot(px - qx, pz - qz), t };
}

/** 圆与旋转矩形的水平推出：返回把圆心推出矩形后的位移 [dx, dz]（不相交返回 null）。 */
export function circleVsObb(
  px: number, pz: number, radius: number,
  cx: number, cz: number,
  hx: number, hz: number,
  rot: number,
): [number, number] | null {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const rx = px - cx;
  const rz = pz - cz;
  const lx = rx * c - rz * s;
  const lz = rx * s + rz * c;
  const qx = clamp(lx, -hx, hx);
  const qz = clamp(lz, -hz, hz);
  let dx = lx - qx;
  let dz = lz - qz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= radius * radius) return null;
  let pushX: number;
  let pushZ: number;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    const push = radius - d;
    pushX = (dx / d) * push;
    pushZ = (dz / d) * push;
  } else {
    // 圆心在矩形内：沿最近边推出
    const ox = hx - Math.abs(lx);
    const oz = hz - Math.abs(lz);
    if (ox < oz) {
      pushX = (lx >= 0 ? 1 : -1) * (ox + radius);
      pushZ = 0;
    } else {
      pushX = 0;
      pushZ = (lz >= 0 ? 1 : -1) * (oz + radius);
    }
  }
  // 局部 → 世界：wx = lx*c + lz*s, wz = -lx*s + lz*c
  return [pushX * c + pushZ * s, -pushX * s + pushZ * c];
}

/** 圆与圆的水平推出。 */
export function circleVsCircle(
  px: number, pz: number, radius: number,
  cx: number, cz: number, cr: number,
): [number, number] | null {
  const dx = px - cx;
  const dz = pz - cz;
  const d = Math.hypot(dx, dz);
  const min = radius + cr;
  if (d >= min) return null;
  if (d < 1e-6) return [min, 0];
  const push = min - d;
  return [(dx / d) * push, (dz / d) * push];
}

/** 单位方向向量的 yaw / pitch（与引擎视角约定一致：forward = (-sin yaw * cos pitch, sin pitch, -cos yaw * cos pitch)）。 */
export function dirToAngles(dx: number, dy: number, dz: number): { yaw: number; pitch: number } {
  const len = Math.hypot(dx, dy, dz) || 1;
  const pitch = Math.asin(clamp(dy / len, -1, 1));
  const yaw = Math.atan2(-dx, -dz);
  return { yaw, pitch };
}

export function anglesToDir(yaw: number, pitch: number): [number, number, number] {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
