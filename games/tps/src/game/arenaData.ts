export const ARENA_HALF = 28;

export interface Obstacle {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  accent: string;
  kind: "crate" | "pillar";
}

export const obstacles: Obstacle[] = [
  { id: "barrier-n", x: 0, z: -7, w: 7, d: 1.2, h: 1.3, accent: "#35d6ff", kind: "crate" },
  { id: "barrier-w", x: -11, z: 4, w: 1.2, d: 7, h: 1.3, accent: "#ff3d7f", kind: "crate" },
  { id: "barrier-e", x: 11, z: 4, w: 1.2, d: 7, h: 1.3, accent: "#ff3d7f", kind: "crate" },
  { id: "crate-1", x: -6, z: -13, w: 2.4, d: 2.4, h: 2.2, accent: "#35d6ff", kind: "crate" },
  { id: "crate-2", x: 7, z: -14, w: 2.8, d: 2.8, h: 2.6, accent: "#ff8a3d", kind: "crate" },
  { id: "crate-3", x: -15, z: -4, w: 2.0, d: 2.0, h: 1.8, accent: "#ff3d7f", kind: "crate" },
  { id: "crate-4", x: 16, z: -3, w: 2.2, d: 2.2, h: 2.0, accent: "#35d6ff", kind: "crate" },
  { id: "crate-5", x: -7, z: 15, w: 2.6, d: 2.6, h: 2.3, accent: "#ff8a3d", kind: "crate" },
  { id: "crate-6", x: 8, z: 16, w: 2.2, d: 2.2, h: 1.7, accent: "#ff3d7f", kind: "crate" },
  { id: "pillar-1", x: -19, z: -18, w: 2.0, d: 2.0, h: 7.5, accent: "#35d6ff", kind: "pillar" },
  { id: "pillar-2", x: 19, z: -18, w: 2.0, d: 2.0, h: 7.5, accent: "#35d6ff", kind: "pillar" },
  { id: "pillar-3", x: -19, z: 18, w: 2.0, d: 2.0, h: 7.5, accent: "#ff3d7f", kind: "pillar" },
  { id: "pillar-4", x: 19, z: 18, w: 2.0, d: 2.0, h: 7.5, accent: "#ff3d7f", kind: "pillar" },
];

export const SPAWN_POINTS: Array<[number, number]> = [
  [-23, 0],
  [23, 0],
  [0, -23],
  [0, 23],
  [-16, -17],
  [17, -16],
  [-17, 16],
  [16, 17],
];

export function resolveCircleAgainstObstacles(x: number, z: number, radius: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (const o of obstacles) {
    const minX = o.x - o.w / 2 - radius;
    const maxX = o.x + o.w / 2 + radius;
    const minZ = o.z - o.d / 2 - radius;
    const maxZ = o.z + o.d / 2 + radius;
    if (px > minX && px < maxX && pz > minZ && pz < maxZ) {
      const dl = px - minX;
      const dr = maxX - px;
      const dn = pz - minZ;
      const df = maxZ - pz;
      const min = Math.min(dl, dr, dn, df);
      if (min === dl) px = minX;
      else if (min === dr) px = maxX;
      else if (min === dn) pz = minZ;
      else pz = maxZ;
    }
  }
  return { x: px, z: pz };
}

export function pointInObstacles(x: number, y: number, z: number): boolean {
  for (const o of obstacles) {
    if (
      y <= o.h + 0.25 &&
      x > o.x - o.w / 2 &&
      x < o.x + o.w / 2 &&
      z > o.z - o.d / 2 &&
      z < o.z + o.d / 2
    ) {
      return true;
    }
  }
  return false;
}
