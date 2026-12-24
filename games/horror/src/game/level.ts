export type InteractKind = "fuse" | "battery" | "fusebox" | "exit";

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface InteractableDef {
  id: string;
  kind: InteractKind;
  pos: [number, number, number];
  label: string;
}

export type ModelId =
  | "Barrel_01"
  | "WoodenChair_01"
  | "Shelf_01"
  | "GothicCabinet_01"
  | "WoodenTable_01"
  | "old_bed_frame"
  | "ClassicNightstand_01"
  | "cardboard_box_01"
  | "plastic_crate_01"
  | "old_military_crate"
  | "metal_trash_can"
  | "medical_box"
  | "hand_truck"
  | "industrial_storage_cart"
  | "propane_tank"
  | "ornate_mirror_01"
  | "gothic_statue"
  | "fire_alarm";

export interface PropDef {
  model: ModelId;
  pos: [number, number, number];
  rot?: number;
  scale?: number;
  collider?: [number, number];
}

export interface LampDef {
  pos: [number, number, number];
  color: string;
  intensity: number;
  flicker: number;
  broken?: boolean;
}

export const WALL_H = 3.2;
export const PLAYER_RADIUS = 0.32;
export const FUSE_TOTAL = 5;
const T = 0.3;

function wallX(id: string, x: number, z1: number, z2: number): AABB {
  return {
    id,
    minX: x - T / 2,
    maxX: x + T / 2,
    minZ: Math.min(z1, z2),
    maxZ: Math.max(z1, z2),
  };
}

function wallZ(id: string, z: number, x1: number, x2: number): AABB {
  return {
    id,
    minX: Math.min(x1, x2),
    maxX: Math.max(x1, x2),
    minZ: z - T / 2,
    maxZ: z + T / 2,
  };
}

// 走廊 x∈[-1.7,1.7]，两侧共五间病房，尽头是配电箱，起点是电梯。
export const WALLS: AABB[] = [
  // 走廊左墙（三处门洞：A、E、C）
  wallX("corridor-left-a", -1.7, 7.8, 13.5),
  wallX("corridor-left-b", -1.7, -0.4, 5.8),
  wallX("corridor-left-c", -1.7, -9.2, -2.6),
  wallX("corridor-left-d", -1.7, -15, -11.2),
  // 走廊右墙（两处门洞：D、B）
  wallX("corridor-right-a", 1.7, 10.4, 13.5),
  wallX("corridor-right-b", 1.7, 1.2, 7.6),
  wallX("corridor-right-c", 1.7, -15, -0.8),
  // 尽头与电梯门两侧
  wallZ("corridor-end", -15, -1.85, 1.85),
  wallZ("exit-left", 13.5, -1.85, -0.85),
  wallZ("exit-right", 13.5, 0.85, 1.85),
  // 病房 A
  wallX("room-a-left", -9.5, 3, 10),
  wallZ("room-a-top", 10, -9.5, -1.85),
  wallZ("room-a-bottom", 3, -9.5, -1.85),
  // 病房 B
  wallX("room-b-right", 10, -4.5, 4),
  wallZ("room-b-top", 4, 1.85, 10),
  wallZ("room-b-bottom", -4.5, 1.85, 10),
  // 病房 C
  wallX("room-c-left", -9.5, -14, -6.5),
  wallZ("room-c-top", -6.5, -9.5, -1.85),
  wallZ("room-c-bottom", -14, -9.5, -1.85),
  // 病房 D（右侧北段）
  wallX("room-d-right", 10, 6, 12.5),
  wallZ("room-d-top", 12.5, 1.85, 10),
  wallZ("room-d-bottom", 6, 1.85, 10),
  // 病房 E（左侧中段）
  wallX("room-e-left", -9.5, -4.5, 1.5),
  wallZ("room-e-top", 1.5, -9.5, -1.85),
  wallZ("room-e-bottom", -4.5, -9.5, -1.85),
];

export const EXIT_DOOR: AABB = {
  id: "exit-door",
  minX: -0.85,
  maxX: 0.85,
  minZ: 13.35,
  maxZ: 13.65,
};

export const FLOOR = { minX: -9.65, maxX: 10.15, minZ: -15.15, maxZ: 13.65 };

export const LAMPS: LampDef[] = [
  { pos: [0, 3.06, 10.5], color: "#b9cbd6", intensity: 4.6, flicker: 0.6 },
  { pos: [0, 3.06, 8], color: "#b9cbd6", intensity: 5.5, flicker: 0.55 },
  { pos: [0, 3.06, 0.5], color: "#9fb3bd", intensity: 4, flicker: 0.9, broken: true },
  { pos: [0, 3.06, -8.5], color: "#a8bcc7", intensity: 3.4, flicker: 0.7 },
  { pos: [0, 3.06, -12.8], color: "#a4b2bb", intensity: 2.6, flicker: 0.8 },
  { pos: [-5.4, 3.06, 6.5], color: "#c8bda6", intensity: 2.4, flicker: 0.3 },
  { pos: [5.4, 3.06, 0], color: "#aebbc4", intensity: 2.1, flicker: 0.35 },
  { pos: [-5.4, 3.06, -10.5], color: "#b9a894", intensity: 1.8, flicker: 0.5, broken: true },
  { pos: [7, 3.06, 9.2], color: "#c3b49c", intensity: 2.5, flicker: 0.45 },
  { pos: [-5.6, 3.06, -1.4], color: "#a99c86", intensity: 2.2, flicker: 0.85, broken: true },
];

export const PROPS: PropDef[] = [
  // 走廊
  { model: "Barrel_01", pos: [1.2, 0, 9.4], collider: [0.62, 0.62] },
  { model: "WoodenChair_01", pos: [-1.16, 0, 3.2], rot: 0.55, scale: 0.45, collider: [0.7, 0.7] },
  { model: "Barrel_01", pos: [-1.15, 0, -3.2], collider: [0.62, 0.62] },
  { model: "Shelf_01", pos: [1.44, 0, -8.6], rot: -Math.PI / 2, collider: [0.45, 1.05] },
  { model: "WoodenChair_01", pos: [1.1, 0, -12.4], rot: 2.4, scale: 0.45, collider: [0.7, 0.7] },
  { model: "old_military_crate", pos: [1.48, 0, 11.6], rot: -Math.PI / 2, collider: [0.45, 1.7] },
  { model: "metal_trash_can", pos: [-1.32, 0, 7.7], collider: [0.62, 0.62] },
  { model: "hand_truck", pos: [-1.25, 0, 12.3], rot: 0.6, collider: [0.7, 1.0] },
  { model: "medical_box", pos: [1.1, 0, -13.7], rot: 0.9 },
  { model: "cardboard_box_01", pos: [-1.3, 0, -7.2], rot: 0.3, collider: [0.42, 0.4] },
  // 病房 A
  { model: "Shelf_01", pos: [-9.1, 0, 8.2], rot: Math.PI / 2, collider: [0.45, 1.05] },
  { model: "GothicCabinet_01", pos: [-8.85, 0, 4.3], rot: Math.PI / 2, collider: [1.0, 1.72] },
  { model: "WoodenChair_01", pos: [-5.4, 0, 8.7], rot: -0.7, scale: 0.45, collider: [0.7, 0.7] },
  { model: "WoodenChair_01", pos: [-4.6, 0, 7.6], rot: 1.4, scale: 0.45, collider: [0.7, 0.7] },
  { model: "Barrel_01", pos: [-7.6, 0, 5.0], collider: [0.62, 0.62] },
  { model: "old_bed_frame", pos: [-5.7, 0, 4.9], collider: [0.95, 1.25] },
  { model: "ClassicNightstand_01", pos: [-7.35, 0, 4.15], rot: 0.2, collider: [0.6, 0.72] },
  // 病房 B
  { model: "GothicCabinet_01", pos: [9.55, 0, 2.9], rot: -Math.PI / 2, collider: [1.0, 1.72] },
  { model: "Shelf_01", pos: [9.62, 0, -2.9], rot: -Math.PI / 2, collider: [0.45, 1.05] },
  { model: "WoodenChair_01", pos: [4.4, 0, -1.9], rot: 0.35, scale: 0.45, collider: [0.7, 0.7] },
  { model: "Barrel_01", pos: [7.9, 0, 2.7], collider: [0.62, 0.62] },
  { model: "WoodenTable_01", pos: [6.1, 0, -2.4], rot: 0.15, collider: [1.8, 0.6] },
  { model: "plastic_crate_01", pos: [9.2, 0, 2.2], rot: 0.5, collider: [0.34, 0.3] },
  { model: "cardboard_box_01", pos: [8.75, 0, 3.1], rot: -0.4, collider: [0.4, 0.35] },
  // 病房 C
  { model: "Shelf_01", pos: [-9.1, 0, -12.8], rot: Math.PI / 2, collider: [0.45, 1.05] },
  { model: "GothicCabinet_01", pos: [-2.9, 0, -13.5], rot: Math.PI, collider: [0.95, 1.75] },
  { model: "WoodenChair_01", pos: [-6.6, 0, -8.6], rot: -2.1, scale: 0.45, collider: [0.7, 0.7] },
  { model: "Barrel_01", pos: [-3.6, 0, -10.4], collider: [0.62, 0.62] },
  { model: "industrial_storage_cart", pos: [-6.6, 0, -9.6], rot: 0.4, collider: [1.6, 1.4] },
  { model: "propane_tank", pos: [-8.1, 0, -7.6], collider: [0.4, 0.4] },
  { model: "metal_trash_can", pos: [-4.55, 0, -13.3], collider: [0.6, 0.6] },
  // 病房 D
  { model: "gothic_statue", pos: [8.1, 0, 11.2], rot: -0.5, collider: [1.5, 1.5] },
  { model: "ornate_mirror_01", pos: [9.76, 1.5, 10.7], rot: -Math.PI / 2 },
  { model: "old_military_crate", pos: [7.3, 0, 6.3], collider: [1.7, 0.4] },
  { model: "cardboard_box_01", pos: [2.7, 0, 11.5], rot: 0.7, collider: [0.42, 0.4] },
  { model: "ClassicNightstand_01", pos: [2.75, 0, 6.7], rot: -0.3, collider: [0.6, 0.72] },
  { model: "fire_alarm", pos: [1.52, 2.3, 8.9] },
  // 病房 E
  { model: "old_bed_frame", pos: [-6.5, 0, -2.9], collider: [0.95, 1.25] },
  { model: "ClassicNightstand_01", pos: [-4.15, 0, -3.7], rot: -0.15, collider: [0.6, 0.72] },
  { model: "medical_box", pos: [-3.3, 0, 0.2], rot: 1.2 },
  { model: "Barrel_01", pos: [-8.2, 0, -4.0], collider: [0.62, 0.62] },
];

export const PROP_COLLIDERS: AABB[] = PROPS.flatMap((prop, index) => {
  if (!prop.collider) return [];
  const [w, d] = prop.collider;
  return [
    {
      id: `prop-${index}`,
      minX: prop.pos[0] - w / 2,
      maxX: prop.pos[0] + w / 2,
      minZ: prop.pos[2] - d / 2,
      maxZ: prop.pos[2] + d / 2,
    },
  ];
});

export const PICKUPS: InteractableDef[] = [
  { id: "fuse-a", kind: "fuse", pos: [-7.2, 0.92, 8.4], label: "保险丝" },
  { id: "fuse-b", kind: "fuse", pos: [7.6, 0.92, -3.0], label: "保险丝" },
  { id: "fuse-c", kind: "fuse", pos: [-7.4, 0.92, -12.2], label: "保险丝" },
  { id: "fuse-d", kind: "fuse", pos: [6.6, 0.92, 8.6], label: "保险丝" },
  { id: "fuse-e", kind: "fuse", pos: [-8.1, 0.92, -2.2], label: "保险丝" },
  { id: "battery-a", kind: "battery", pos: [-3.0, 0.55, 5.2], label: "电池" },
  { id: "battery-b", kind: "battery", pos: [3.4, 0.55, 2.4], label: "电池" },
  { id: "battery-c", kind: "battery", pos: [0.8, 0.55, -6.8], label: "电池" },
  { id: "battery-d", kind: "battery", pos: [2.2, 0.55, 4.7], label: "电池" },
  { id: "battery-e", kind: "battery", pos: [8.4, 0.55, 10.4], label: "电池" },
];

export const FIXED_INTERACTIONS: InteractableDef[] = [
  { id: "fusebox", kind: "fusebox", pos: [0, 1.4, -14.55], label: "配电箱" },
  { id: "exit", kind: "exit", pos: [0, 1.2, 13.05], label: "电梯门" },
];

export const ALL_INTERACTIONS: InteractableDef[] = [...PICKUPS, ...FIXED_INTERACTIONS];

export const GHOST_SPAWN: [number, number, number] = [-7.8, 0, -12.9];
export const GHOST_WAYPOINTS: [number, number][] = [
  [-1.7, -10.2],
  [0, -12],
  [0, 11.8],
  [0, -9],
];

export const DOORWAY: Record<"A" | "B" | "C" | "D" | "E", [number, number]> = {
  A: [-1.7, 6.8],
  B: [1.7, 0.2],
  C: [-1.7, -10.2],
  D: [1.7, 9],
  E: [-1.7, -1.5],
};

export function roomOf(x: number, z: number): "A" | "B" | "C" | "D" | "E" | null {
  if (x < -1.85) {
    if (z > 3 && z < 10) return "A";
    if (z > -4.5 && z < 1.5) return "E";
    if (z > -14 && z < -6.5) return "C";
  }
  if (x > 1.85) {
    if (z > 6 && z < 12.5) return "D";
    if (z > -4.5 && z < 4) return "B";
  }
  return null;
}

function blocked(x: number, z: number, radius: number, boxes: AABB[]): boolean {
  for (const box of boxes) {
    const nearestX = Math.max(box.minX, Math.min(x, box.maxX));
    const nearestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - nearestX;
    const dz = z - nearestZ;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

// 分轴移动，撞墙时沿墙滑动。
export function moveWithCollision(
  position: { x: number; z: number },
  dx: number,
  dz: number,
  radius: number,
  boxes: AABB[],
): void {
  const nextX = position.x + dx;
  if (!blocked(nextX, position.z, radius, boxes)) position.x = nextX;
  const nextZ = position.z + dz;
  if (!blocked(position.x, nextZ, radius, boxes)) position.z = nextZ;
  position.x = Math.max(FLOOR.minX + radius, Math.min(FLOOR.maxX - radius, position.x));
  position.z = Math.max(FLOOR.minZ + radius, Math.min(FLOOR.maxZ - radius, position.z));
}
