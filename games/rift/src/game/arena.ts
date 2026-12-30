/** Sector 1 竞技场：24×24 m 回廊房间的布局、碰撞体、传送门位置与刷怪点（引擎与渲染共用）。 */
import type { Collider } from "./types";

export const ARENA = {
  half: 12,
  wallHeight: 6,
  playerSpawn: { x: 0, z: 8.8 },
  playerYaw: 0,
} as const;

export const PILLARS: Array<{ x: number; z: number }> = [
  { x: -6, z: -6 },
  { x: 6, z: -6 },
  { x: -6, z: 6 },
  { x: 6, z: 6 },
];

export const CRATES: Array<{ x: number; z: number; rot: number }> = [
  { x: 0, z: -5.5, rot: 0.18 },
  { x: -4.5, z: 1.0, rot: -0.3 },
  { x: 4.5, z: 2.0, rot: 0.5 },
  { x: 8.5, z: -3.0, rot: 0.1 },
  { x: -8.5, z: -5.5, rot: -0.22 },
  { x: 3.0, z: 7.5, rot: 0.35 },
  { x: -7.5, z: 7.0, rot: 0.6 },
];

export const REACTOR = { x: 8.5, z: -8.5 } as const;

/** 传送门（房间出口）：触发点在房间内侧，模型贴墙。 */
export const DOOR_SPOTS = [
  { x: 0, z: -10.5, rotY: 0, mx: 0, mz: -11.25 },
  { x: -10.5, z: 0, rotY: Math.PI / 2, mx: -11.25, mz: 0 },
  { x: 10.5, z: 0, rotY: -Math.PI / 2, mx: 11.25, mz: 0 },
] as const;

/** 补给房间的武器台位置。 */
export const PEDESTAL_SPOTS = [
  { x: -3.0, z: 3.8 },
  { x: 3.0, z: 3.8 },
  { x: 0, z: 1.6 },
] as const;

export const SPAWN_POINTS: Array<{ x: number; z: number }> = [
  { x: -10, z: -10 },
  { x: 10, z: -10 },
  { x: -10, z: 10 },
  { x: 10, z: 10 },
  { x: 0, z: -9.5 },
  { x: -10, z: 0 },
  { x: 10, z: 0 },
];

function buildColliders(): Collider[] {
  const h = ARENA.half;
  const colliders: Collider[] = [
    // 四面墙（内表面在 ±half，厚 1 m，向外延伸）
    { id: "wall-n", kind: "wall", x: 0, z: -h - 0.5, hx: h + 1, hz: 0.5, y0: 0, y1: ARENA.wallHeight, blocksSight: true },
    { id: "wall-s", kind: "wall", x: 0, z: h + 0.5, hx: h + 1, hz: 0.5, y0: 0, y1: ARENA.wallHeight, blocksSight: true },
    { id: "wall-w", kind: "wall", x: -h - 0.5, z: 0, hx: 0.5, hz: h + 1, y0: 0, y1: ARENA.wallHeight, blocksSight: true },
    { id: "wall-e", kind: "wall", x: h + 0.5, z: 0, hx: 0.5, hz: h + 1, y0: 0, y1: ARENA.wallHeight, blocksSight: true },
  ];
  PILLARS.forEach((p, i) => {
    colliders.push({ id: `pillar-${i}`, kind: "pillar", x: p.x, z: p.z, hx: 0.7, hz: 0.7, y0: 0, y1: ARENA.wallHeight, blocksSight: true });
  });
  CRATES.forEach((c, i) => {
    colliders.push({ id: `crate-${i}`, kind: "crate", x: c.x, z: c.z, hx: 0.55, hz: 0.55, y0: 0, y1: 1.1, blocksSight: false });
  });
  colliders.push({ id: "reactor", kind: "prop", x: REACTOR.x, z: REACTOR.z, hx: 0.95, hz: 0.95, y0: 0, y1: 2.4, blocksSight: true });
  return colliders;
}

export const COLLIDERS: Collider[] = buildColliders();

/** 会挡视线的碰撞体子集（墙 / 柱子 / 反应堆）。 */
export const SIGHT_COLLIDERS: Collider[] = COLLIDERS.filter((c) => c.blocksSight);

/** 飞行单位（浮游炮）的碰撞体：可以越过 1.1m 高的货箱。 */
export const FLY_COLLIDERS: Collider[] = COLLIDERS.filter((c) => c.y1 >= 1.4);
