export interface ArenaBox {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  kind: "container" | "pillar" | "cover" | "barrier";
}

export interface ArenaSpawn {
  x: number;
  z: number;
}

export const ARENA_FLOOR = { width: 36, depth: 28, height: 10 } as const;
export const ARENA_WALL_HEIGHT = 10;

export const ARENA_WALLS: Array<{
  position: [number, number, number];
  size: [number, number, number];
}> = [
  { position: [0, ARENA_WALL_HEIGHT / 2, -14.5], size: [38, ARENA_WALL_HEIGHT, 1] },
  { position: [0, ARENA_WALL_HEIGHT / 2, 14.5], size: [38, ARENA_WALL_HEIGHT, 1] },
  { position: [-18.5, ARENA_WALL_HEIGHT / 2, 0], size: [1, ARENA_WALL_HEIGHT, 29] },
  { position: [18.5, ARENA_WALL_HEIGHT / 2, 0], size: [1, ARENA_WALL_HEIGHT, 29] },
];

export const STATIC_BOXES: ArenaBox[] = [
  { id: "container-a", position: [-7.2, 1.25, -4.8], size: [6.4, 2.5, 2.5], color: "#5d6670", kind: "container" },
  { id: "container-b", position: [7.2, 1.25, 4.8], size: [6.4, 2.5, 2.5], color: "#6b5a4a", kind: "container" },
  { id: "container-c", position: [-7.2, 1.1, 5.6], size: [5.4, 2.2, 2.2], color: "#554d43", kind: "container" },
  { id: "container-d", position: [7.2, 1.1, -5.6], size: [5.4, 2.2, 2.2], color: "#58606a", kind: "container" },
  { id: "cover-a", position: [-12.5, 0.85, 0], size: [2.2, 1.7, 3.4], color: "#4b5158", kind: "cover" },
  { id: "cover-b", position: [12.5, 0.85, 0], size: [2.2, 1.7, 3.4], color: "#4b5158", kind: "cover" },
  { id: "cover-c", position: [0, 0.8, -1.5], size: [2.8, 1.6, 2.8], color: "#6a5b48", kind: "cover" },
  { id: "pillar-a", position: [-13.5, 2.5, -8.5], size: [1, 5, 1], color: "#3c4248", kind: "pillar" },
  { id: "pillar-b", position: [13.5, 2.5, -8.5], size: [1, 5, 1], color: "#3c4248", kind: "pillar" },
  { id: "pillar-c", position: [-13.5, 2.5, 8.5], size: [1, 5, 1], color: "#3c4248", kind: "pillar" },
  { id: "pillar-d", position: [13.5, 2.5, 8.5], size: [1, 5, 1], color: "#3c4248", kind: "pillar" },
  // 水泥路障：尺寸与 public/models/barrier.glb（2.4 × 1.63 × 1.22 m，原点在底面中心）一致
  { id: "side-cover-a", position: [-1.8, 0.815, 8.5], size: [2.4, 1.63, 1.22], color: "#8a8d8e", kind: "barrier" },
  { id: "side-cover-b", position: [2.8, 0.815, -9], size: [2.4, 1.63, 1.22], color: "#8a8d8e", kind: "barrier" },
];

export const ENEMY_SPAWNS: ArenaSpawn[] = [
  { x: -15.6, z: -10.8 },
  { x: 15.6, z: -10.8 },
  { x: -15.6, z: 10.5 },
  { x: 15.6, z: 10.5 },
];

export const BOSS_SPAWN: ArenaSpawn = { x: 0, z: -11.7 };

export const FORKLIFT_BLOCKER: NavRect = {
  minX: -4.7,
  maxX: -1.9,
  minZ: 6.1,
  maxZ: 7.5,
};

/** 叉车模型（public/models/forklift.glb，归一化后 1.25 × 2.1 × 2.78 m，叉齿朝 glTF +Z）。
 *  绕 Y 轴旋转 90° 后车身沿 X 轴摆放（叉齿指向场地中央），刚好落在 FORKLIFT_BLOCKER 内。 */
export const FORKLIFT_MODEL = {
  position: [-3.3, 0, 6.8] as [number, number, number],
  rotationY: Math.PI / 2,
  height: 2.1,
} as const;

export const DYNAMIC_CRATES: Array<{
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  color: string;
}> = [
  { id: "crate-1", position: [-16.2, 0.6, -2.4], size: [1.2, 1.2, 1.2], color: "#80664a" },
  { id: "crate-2", position: [-15.0, 0.6, -3.3], size: [1.2, 1.2, 1.2], color: "#715b43" },
  { id: "crate-3", position: [16.2, 0.6, 2.4], size: [1.2, 1.2, 1.2], color: "#80664a" },
  { id: "crate-4", position: [15.0, 0.6, 3.3], size: [1.2, 1.2, 1.2], color: "#715b43" },
  { id: "crate-5", position: [-16.2, 0.6, 6.2], size: [1.2, 1.2, 1.2], color: "#80664a" },
  { id: "crate-6", position: [16.2, 0.6, -6.2], size: [1.2, 1.2, 1.2], color: "#715b43" },
  { id: "crate-7", position: [-9.5, 0.6, -12.6], size: [1.2, 1.2, 1.2], color: "#80664a" },
  { id: "crate-8", position: [9.5, 0.6, -12.6], size: [1.2, 1.2, 1.2], color: "#715b43" },
];

export interface NavRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function staticNavBlockers(): NavRect[] {
  const blockers: NavRect[] = [];
  for (const wall of ARENA_WALLS) {
    blockers.push({
      minX: wall.position[0] - wall.size[0] / 2,
      maxX: wall.position[0] + wall.size[0] / 2,
      minZ: wall.position[2] - wall.size[2] / 2,
      maxZ: wall.position[2] + wall.size[2] / 2,
    });
  }
  for (const box of STATIC_BOXES) {
    blockers.push({
      minX: box.position[0] - box.size[0] / 2,
      maxX: box.position[0] + box.size[0] / 2,
      minZ: box.position[2] - box.size[2] / 2,
      maxZ: box.position[2] + box.size[2] / 2,
    });
  }
  blockers.push(FORKLIFT_BLOCKER);
  return blockers;
}

export function enemySpawnY(totalHeight: number): number {
  return totalHeight / 2 + 0.02;
}
