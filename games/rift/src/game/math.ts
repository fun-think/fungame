/** 轻量几何 / 碰撞工具（纯函数，无 three 依赖，便于单测）。 */
import type { Box3, Collider } from "./types";

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/** 把角度差折算到 [-π, π]。 */
export function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** 把圆（x,z,r）从一组 AABB 碰撞体中推出，返回修正后的坐标。 */
export function resolveCircle(x: number, z: number, r: number, colliders: readonly Collider[], iterations = 2): [number, number] {
  let px = x;
  let pz = z;
  for (let it = 0; it < iterations; it++) {
    for (const c of colliders) {
      const qx = clamp(px, c.x - c.hx, c.x + c.hx);
      const qz = clamp(pz, c.z - c.hz, c.z + c.hz);
      const dx = px - qx;
      const dz = pz - qz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        const push = r - d;
        px += (dx / d) * push;
        pz += (dz / d) * push;
      } else {
        // 圆心在盒子内部：沿最近的边推出
        const left = px - (c.x - c.hx);
        const right = c.x + c.hx - px;
        const top = pz - (c.z - c.hz);
        const bottom = c.z + c.hz - pz;
        const m = Math.min(left, right, top, bottom);
        if (m === left) px = c.x - c.hx - r;
        else if (m === right) px = c.x + c.hx + r;
        else if (m === top) pz = c.z - c.hz - r;
        else pz = c.z + c.hz + r;
      }
    }
  }
  return [px, pz];
}

/** 圆与碰撞体是否重叠。 */
export function circleCollides(x: number, z: number, r: number, colliders: readonly Collider[]): boolean {
  for (const c of colliders) {
    const qx = clamp(x, c.x - c.hx, c.x + c.hx);
    const qz = clamp(z, c.z - c.hz, c.z + c.hz);
    const dx = x - qx;
    const dz = z - qz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

export function colliderBox(c: Collider): Box3 {
  return { x0: c.x - c.hx, x1: c.x + c.hx, y0: c.y0, y1: c.y1, z0: c.z - c.hz, z1: c.z + c.hz };
}

/** 射线与 3D AABB 求交（slab），返回最近正向交点 t 或 null。 */
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: Box3): number | null {
  let tmin = 0;
  let tmax = Infinity;
  const axes: Array<[number, number, number, number]> = [
    [ox, dx, b.x0, b.x1],
    [oy, dy, b.y0, b.y1],
    [oz, dz, b.z0, b.z1],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}

export interface RayHitCollider {
  t: number;
  collider: Collider;
}

/** 射线对一组碰撞体的最近命中（maxDist 内）。 */
export function raycastColliders(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  colliders: readonly Collider[],
  filter?: (c: Collider) => boolean,
): RayHitCollider | null {
  let best: RayHitCollider | null = null;
  for (const c of colliders) {
    if (filter && !filter(c)) continue;
    const t = rayBox(ox, oy, oz, dx, dy, dz, colliderBox(c));
    if (t !== null && t <= maxDist && (!best || t < best.t)) best = { t, collider: c };
  }
  return best;
}

/** 射线与球求交，返回最近正向交点 t 或 null。 */
export function raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number): number | null {
  const mx = ox - cx;
  const my = oy - cy;
  const mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}

/** 2D 线段是否被会挡视线的碰撞体（墙 / 柱子）挡住（AI 视线检测）。 */
export function segmentBlocked(ax: number, az: number, bx: number, bz: number, colliders: readonly Collider[]): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  for (const c of colliders) {
    if (!c.blocksSight) continue;
    let tmin = 0;
    let tmax = 1;
    if (Math.abs(dx) < 1e-9) {
      if (ax < c.x - c.hx || ax > c.x + c.hx) continue;
    } else {
      let t1 = (c.x - c.hx - ax) / dx;
      let t2 = (c.x + c.hx - ax) / dx;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-9) {
      if (az < c.z - c.hz || az > c.z + c.hz) continue;
    } else {
      let t1 = (c.z - c.hz - az) / dz;
      let t2 = (c.z + c.hz - az) / dz;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    return true;
  }
  return false;
}
