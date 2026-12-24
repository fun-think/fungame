import type { Vec2 } from "./types";

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, lambda: number, dt: number) =>
  lerp(a, b, 1 - Math.exp(-lambda * dt));

export const vec = (x = 0, z = 0): Vec2 => ({ x, z });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, z: a.z * s });
export const len = (a: Vec2) => Math.hypot(a.x, a.z);
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
export const dist2 = (a: Vec2, b: Vec2) => {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
};
export const norm = (a: Vec2): Vec2 => {
  const l = Math.hypot(a.x, a.z);
  return l > 1e-6 ? { x: a.x / l, z: a.z / l } : { x: 0, z: 0 };
};
export const lerpVec = (a: Vec2, b: Vec2, t: number): Vec2 => ({
  x: lerp(a.x, b.x, t),
  z: lerp(a.z, b.z, t),
});
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.z * b.z;
export const rotate = (a: Vec2, angle: number): Vec2 => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: a.x * c - a.z * s, z: a.x * s + a.z * c };
};
export const angleOf = (a: Vec2) => Math.atan2(a.x, a.z);
export const fromAngle = (a: number): Vec2 => ({ x: Math.sin(a), z: Math.cos(a) });
export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const choose = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

export function angleDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** shortest-arc angle damping */
export function dampAngle(a: number, b: number, lambda: number, dt: number) {
  return a + angleDiff(b, a) * (1 - Math.exp(-lambda * dt));
}

export function segmentDistance(p: Vec2, a: Vec2, b: Vec2) {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const l2 = abx * abx + abz * abz;
  if (l2 < 1e-8) return dist(p, a);
  let t = ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2;
  t = clamp(t, 0, 1);
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}

export function predictIntercept(from: Vec2, target: Vec2, velocity: Vec2, speed: number) {
  // one-step lead: solve |target + v*t - from| = speed*t approximately
  const rx = target.x - from.x;
  const rz = target.z - from.z;
  const a = velocity.x * velocity.x + velocity.z * velocity.z - speed * speed;
  const b = 2 * (rx * velocity.x + rz * velocity.z);
  const c = rx * rx + rz * rz;
  const disc = b * b - 4 * a * c;
  if (Math.abs(a) < 1e-4 || disc < 0) return target;
  const t = (-b + Math.sqrt(disc)) / (2 * a);
  if (t <= 0 || t > 3) return target;
  return { x: target.x + velocity.x * t, z: target.z + velocity.z * t };
}
