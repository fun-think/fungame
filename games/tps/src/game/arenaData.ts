/**
 * 废弃独立别墅战场：建筑/道具布局、碰撞体、敌人寻路网格与出生点。
 * 纯 TypeScript（不依赖 Three.js），渲染见 Arena.tsx，物理与寻路都从这里取数据。
 *
 * 坐标系：X 向右、Z 朝向玩家出生点（+Z 为别墅正面/前院），单位米。
 * 别墅主体：x ∈ [-10, 10]，z ∈ [-9, 5]，两层；前院是车道、废弃轿车与大门，后院是石板露台。
 */
export const ARENA_HALF = 24;

export const PLAYER_START = { x: 0, y: 1.1, z: 17.5 } as const;

export type BoxMaterial =
  | "villa_plaster"
  | "villa_brick"
  | "concrete"
  | "wall_interior"
  | "rust_metal"
  | "floor_wood"
  | "floor_tiles"
  | "ceiling_plaster"
  | "dark_wood"
  | "door_wood"
  | "driveway"
  | "yard_ground";

const MATERIAL_TILE: Record<BoxMaterial, number | [number, number]> = {
  villa_plaster: [2.8, 2.8],
  villa_brick: [2.0, 2.0],
  concrete: [2.4, 2.4],
  wall_interior: [2.3, 2.3],
  rust_metal: [1.6, 1.6],
  floor_wood: [2.2, 2.2],
  floor_tiles: [2.2, 2.2],
  ceiling_plaster: [2.6, 2.6],
  dark_wood: [1.2, 1.2],
  door_wood: [1.0, 2.4],
  driveway: [4.2, 4.2],
  yard_ground: [4.5, 4.5],
};

export type OpeningKind = "door" | "window" | "arch" | "windowPanel";

export interface Opening {
  u0: number;
  u1: number;
  y0: number;
  y1: number;
  kind: OpeningKind;
  /** windowPanel 使用第几张破窗贴图（1..4） */
  variant?: number;
}

export interface WallSpec {
  id: string;
  /** x = 沿 X 方向延伸（固定 Z = at）；z = 沿 Z 方向延伸（固定 X = at） */
  axis: "x" | "z";
  at: number;
  from: number;
  to: number;
  base?: number;
  height: number;
  thickness: number;
  material: BoxMaterial;
  openings?: Opening[];
  collide?: boolean;
  tile?: number | [number, number];
}

export interface WallBox {
  id: string;
  /** 中心坐标 */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: BoxMaterial;
  tile: number | [number, number];
  collide: boolean;
  kind: "wall" | "extra";
}

export const VILLA = {
  outerX: 10,
  frontZ: 5,
  backZ: -9,
  floorHeight: 3.3,
  eaves: 6.6,
  ridgeY: 9.7,
  ridgeZ: -2,
  roofOverhangX: 0.6,
  roofOverhangZ: 0.75,
  porch: { minX: -3.1, maxX: 3.1, minZ: 5.2, maxZ: 8.2, slabY: 0.08 },
} as const;

const EXT = 0.4;
const INT = 0.2;
const H1 = VILLA.floorHeight;
const UP_H = VILLA.eaves - H1;

const WINDOW_SILL = 1.0;
const WINDOW_TOP = 2.6;
const DOOR_TOP = 2.4;

/** 底层外墙：正门 + 四组前窗、后门 + 卧室/书房窗、两侧窗 */
const EXTERIOR_WALLS: WallSpec[] = [
  {
    id: "ext-front",
    axis: "x",
    at: VILLA.frontZ,
    from: -9.8,
    to: 9.8,
    height: H1,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -7.95, u1: -6.45, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
      { u0: -5.35, u1: -3.85, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
      { u0: -1.1, u1: 1.1, y0: 0, y1: 2.5, kind: "door" },
      { u0: 3.85, u1: 5.35, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
      { u0: 6.45, u1: 7.95, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
    ],
  },
  {
    id: "ext-back",
    axis: "x",
    at: VILLA.backZ,
    from: -9.8,
    to: 9.8,
    height: H1,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -6.95, u1: -5.45, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
      { u0: -1.0, u1: 1.0, y0: 0, y1: DOOR_TOP, kind: "door" },
      { u0: 5.45, u1: 6.95, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
    ],
  },
  {
    id: "ext-left",
    axis: "z",
    at: -VILLA.outerX,
    from: -9.2,
    to: 5.2,
    height: H1,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -6.25, u1: -4.75, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
      { u0: 1.45, u1: 2.95, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
    ],
  },
  {
    id: "ext-right",
    axis: "z",
    at: VILLA.outerX,
    from: -9.2,
    to: 5.2,
    height: H1,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -6.25, u1: -4.75, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
      { u0: 1.45, u1: 2.95, y0: WINDOW_SILL, y1: WINDOW_TOP, kind: "window" },
    ],
  },
];

/** 底层内墙：客厅 / 门厅 / 餐厅 + 横向走廊 + 卧室 / 后厅 / 书房 */
const INTERIOR_WALLS: WallSpec[] = [
  {
    id: "int-living-foyer",
    axis: "z",
    at: -2.4,
    from: 0.1,
    to: 4.8,
    height: H1,
    thickness: INT,
    material: "wall_interior",
    openings: [{ u0: 1.6, u1: 3.6, y0: 0, y1: 2.6, kind: "arch" }],
  },
  {
    id: "int-foyer-dining",
    axis: "z",
    at: 2.4,
    from: 0.1,
    to: 4.8,
    height: H1,
    thickness: INT,
    material: "wall_interior",
    openings: [{ u0: 1.6, u1: 3.4, y0: 0, y1: DOOR_TOP, kind: "door" }],
  },
  {
    id: "int-front-corridor",
    axis: "x",
    at: 0,
    from: -9.8,
    to: 9.8,
    height: H1,
    thickness: INT,
    material: "wall_interior",
    openings: [
      { u0: -7.4, u1: -5.6, y0: 0, y1: DOOR_TOP, kind: "door" },
      { u0: -1.0, u1: 1.0, y0: 0, y1: 2.6, kind: "arch" },
      { u0: 4.5, u1: 6.3, y0: 0, y1: DOOR_TOP, kind: "door" },
    ],
  },
  {
    id: "int-corridor-back",
    axis: "x",
    at: -2.6,
    from: -9.8,
    to: 9.8,
    height: H1,
    thickness: INT,
    material: "wall_interior",
    openings: [
      { u0: -6.0, u1: -4.2, y0: 0, y1: DOOR_TOP, kind: "door" },
      { u0: -0.9, u1: 0.9, y0: 0, y1: DOOR_TOP, kind: "door" },
      { u0: 5.0, u1: 6.8, y0: 0, y1: DOOR_TOP, kind: "door" },
    ],
  },
  {
    id: "int-bedroom-store",
    axis: "z",
    at: -2.4,
    from: -8.8,
    to: -2.7,
    height: H1,
    thickness: INT,
    material: "wall_interior",
  },
  {
    id: "int-store-study",
    axis: "z",
    at: 2.4,
    from: -8.8,
    to: -2.7,
    height: H1,
    thickness: INT,
    material: "wall_interior",
  },
];

/** 二层外墙：真实可进入——带窗框 / 玻璃的窗户 + 正对门廊露台的落地门洞 */
const UPPER_WALLS: WallSpec[] = [
  {
    id: "up-front",
    axis: "x",
    at: VILLA.frontZ,
    from: -9.8,
    to: 9.8,
    base: H1,
    height: UP_H,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -7.85, u1: -6.55, y0: 4.45, y1: 6.0, kind: "window" },
      { u0: -5.25, u1: -3.95, y0: 4.45, y1: 6.0, kind: "window" },
      // 正中：通往门廊上方露台的落地门
      { u0: -0.85, u1: 0.85, y0: H1, y1: 5.9, kind: "arch" },
      { u0: 3.95, u1: 5.25, y0: 4.45, y1: 6.0, kind: "window" },
      { u0: 6.55, u1: 7.85, y0: 4.45, y1: 6.0, kind: "window" },
    ],
  },
  {
    id: "up-back",
    axis: "x",
    at: VILLA.backZ,
    from: -9.8,
    to: 9.8,
    base: H1,
    height: UP_H,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -6.85, u1: -5.55, y0: 4.5, y1: 6.0, kind: "window" },
      { u0: -0.65, u1: 0.65, y0: 4.5, y1: 6.0, kind: "window" },
      { u0: 5.55, u1: 6.85, y0: 4.5, y1: 6.0, kind: "window" },
    ],
  },
  {
    id: "up-left",
    axis: "z",
    at: -VILLA.outerX,
    from: -9.2,
    to: 5.2,
    base: H1,
    height: UP_H,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -6.15, u1: -4.85, y0: 4.5, y1: 6.0, kind: "window" },
      { u0: 1.55, u1: 2.85, y0: 4.5, y1: 6.0, kind: "window" },
    ],
  },
  {
    id: "up-right",
    axis: "z",
    at: VILLA.outerX,
    from: -9.2,
    to: 5.2,
    base: H1,
    height: UP_H,
    thickness: EXT,
    material: "villa_plaster",
    openings: [
      { u0: -6.15, u1: -4.85, y0: 4.5, y1: 6.0, kind: "window" },
      { u0: 1.55, u1: 2.85, y0: 4.5, y1: 6.0, kind: "window" },
    ],
  },
];

// ---------------------------------------------------------------- 二楼（可进入）+ 楼梯

/** 二楼地面标高（与一层墙顶 / 层高一致） */
export const FLOOR2_Y = H1;
/** 二楼吊顶标高 */
export const FLOOR2_CEIL_Y = H1 + 3.2;
const FLOOR2_WALL_H = 3.2;
const SLAB_THICK = 0.26;
/** 二层楼板底 = 一层吊顶标高 */
export const SLAB_BOTTOM = FLOOR2_Y - SLAB_THICK;

/** 二楼内墙：沿用一层平面，门洞整体上移一层层高（同一套房间布局） */
const SECOND_FLOOR_INTERIOR_WALLS: WallSpec[] = INTERIOR_WALLS.map((wall) => ({
  ...wall,
  id: `f2-${wall.id}`,
  base: H1,
  height: FLOOR2_WALL_H,
  openings: (wall.openings ?? []).map((op) => ({ ...op, y0: op.y0 + H1, y1: op.y1 + H1 })),
}));

/** 后厅（x -2.4..2.4，z -9..-2.6）西墙边的直跑木楼梯：从一层后厅上到二楼楼梯厅 */
export const STAIRS = {
  minX: -2.3,
  maxX: -1.15,
  /** 第一级台阶前沿（南侧，距后厅南墙 0.8m 作楼梯口缓冲） */
  zBottom: -3.5,
  /** 踏步数量（另有顶部二楼楼板作为最后一级踢面，共 18 级） */
  steps: 17,
  risers: 18,
  rise: FLOOR2_Y / 18,
  run: 0.27,
} as const;

/** 二楼楼板在楼梯正上方的预留洞口（楼梯口） */
export const STAIRWELL = {
  minX: STAIRS.minX,
  maxX: STAIRS.maxX,
  minZ: STAIRS.zBottom - STAIRS.steps * STAIRS.run,
  maxZ: STAIRS.zBottom,
} as const;

function stairRampSpec() {
  const x = (STAIRS.minX + STAIRS.maxX) / 2;
  const hw = (STAIRS.maxX - STAIRS.minX) / 2 + 0.03;
  const slope = STAIRS.rise / STAIRS.run;
  const zLow = STAIRS.zBottom + 0.28;
  const zHigh = STAIRWELL.minZ - 0.02;
  const yLow = STAIRS.rise - (STAIRS.zBottom - zLow) * slope;
  const yHigh = STAIRS.rise + (STAIRS.zBottom - zHigh) * slope;
  const dz = zHigh - zLow;
  const dy = yHigh - yLow;
  const len = Math.hypot(dz, dy);
  const angle = Math.atan2(dy, -dz);
  const thick = 0.3;
  const ny = Math.cos(angle);
  const nz = Math.sin(angle);
  return {
    halfExtents: [hw, thick / 2, len / 2 + 0.06] as [number, number, number],
    position: [x, (yLow + yHigh) / 2 - ny * (thick / 2), (zLow + zHigh) / 2 - nz * (thick / 2)] as [number, number, number],
    angle,
    handrail: {
      tilt: angle,
      length: len + 0.12,
      center: [STAIRS.maxX + 0.05, (yLow + yHigh) / 2 + 0.97, (zLow + zHigh) / 2 - 0.04] as [number, number, number],
    },
  };
}

/** 楼梯的隐形斜坡碰撞体（玩家用平滑斜坡上下楼，视觉台阶不参与碰撞）+ 斜扶手的位置参数 */
export const STAIR_RAMP = stairRampSpec();

/** 围墙：2.3m 高旧砖墙围出整个院子 */
const PERIMETER_HEIGHT = 2.3;
const PERIMETER_THICK = 0.5;
const PERIMETER_WALLS: WallSpec[] = [
  {
    id: "perim-north",
    axis: "x",
    at: -ARENA_HALF,
    from: -ARENA_HALF,
    to: ARENA_HALF,
    height: PERIMETER_HEIGHT,
    thickness: PERIMETER_THICK,
    material: "villa_brick",
  },
  {
    id: "perim-south",
    axis: "x",
    at: ARENA_HALF,
    from: -ARENA_HALF,
    to: ARENA_HALF,
    height: PERIMETER_HEIGHT,
    thickness: PERIMETER_THICK,
    material: "villa_brick",
  },
  {
    id: "perim-west",
    axis: "z",
    at: -ARENA_HALF,
    from: -ARENA_HALF + PERIMETER_THICK / 2,
    to: ARENA_HALF - PERIMETER_THICK / 2,
    height: PERIMETER_HEIGHT,
    thickness: PERIMETER_THICK,
    material: "villa_brick",
  },
  {
    id: "perim-east",
    axis: "z",
    at: ARENA_HALF,
    from: -ARENA_HALF + PERIMETER_THICK / 2,
    to: ARENA_HALF - PERIMETER_THICK / 2,
    height: PERIMETER_HEIGHT,
    thickness: PERIMETER_THICK,
    material: "villa_brick",
  },
];

export const WALLS: WallSpec[] = [
  ...EXTERIOR_WALLS,
  ...INTERIOR_WALLS,
  ...UPPER_WALLS,
  ...SECOND_FLOOR_INTERIOR_WALLS,
  ...PERIMETER_WALLS,
];

function buildWallBoxes(wall: WallSpec): WallBox[] {
  const base = wall.base ?? 0;
  const top = base + wall.height;
  const tile = wall.tile ?? MATERIAL_TILE[wall.material];
  const collide = wall.collide !== false;
  const boxes: WallBox[] = [];
  const openings = (wall.openings ?? []).slice().sort((a, b) => a.u0 - b.u0);

  const push = (u0: number, u1: number, y0: number, y1: number): void => {
    if (u1 - u0 < 0.001 || y1 - y0 < 0.001) return;
    const uc = (u0 + u1) / 2;
    const yc = (y0 + y1) / 2;
    boxes.push({
      id: `${wall.id}-${boxes.length}`,
      x: wall.axis === "x" ? uc : wall.at,
      y: yc,
      z: wall.axis === "x" ? wall.at : uc,
      w: wall.axis === "x" ? u1 - u0 : wall.thickness,
      h: y1 - y0,
      d: wall.axis === "x" ? wall.thickness : u1 - u0,
      material: wall.material,
      tile,
      collide,
      kind: "wall",
    });
  };

  let cursor = wall.from;
  for (const op of openings) {
    push(cursor, op.u0, base, top);
    push(op.u0, op.u1, base, op.y0);
    push(op.u0, op.u1, op.y1, top);
    cursor = op.u1;
  }
  push(cursor, wall.to, base, top);
  return boxes;
}

export const WALL_BOXES: WallBox[] = WALLS.flatMap(buildWallBoxes);

// ---------------------------------------------------------------- 额外箱体：门廊、柱子、院落围墙柱、茶几

interface ExtraSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: BoxMaterial;
  tile?: number | [number, number];
  collide?: boolean;
}

const EXTRA_SPECS: ExtraSpec[] = [];
const addExtra = (spec: ExtraSpec): void => {
  EXTRA_SPECS.push(spec);
};

// 门廊石台 + 一级台阶 + 四根立柱
const porch = VILLA.porch;
addExtra({
  id: "porch-slab",
  x: (porch.minX + porch.maxX) / 2,
  y: porch.slabY / 2,
  z: (porch.minZ + porch.maxZ) / 2,
  w: porch.maxX - porch.minX,
  h: porch.slabY,
  d: porch.maxZ - porch.minZ,
  material: "concrete",
  tile: 2.0,
});
addExtra({ id: "porch-step", x: 0, y: 0.02, z: porch.maxZ + 0.25, w: 3.4, h: 0.04, d: 0.5, material: "concrete", tile: 2.0 });
for (const [cx, cz] of [
  [-2.85, 5.5],
  [2.85, 5.5],
  [-2.85, 7.85],
  [2.85, 7.85],
] as const) {
  addExtra({
    id: `porch-column-${cx}-${cz}`,
    x: cx,
    y: porch.slabY + (3.22 - porch.slabY) / 2,
    z: cz,
    w: 0.34,
    h: 3.22 - porch.slabY,
    d: 0.34,
    material: "concrete",
    tile: 1.6,
  });
}

// 院落围墙柱（含大门两侧较粗的门柱）
export interface PillarSite {
  x: number;
  z: number;
  size: number;
  height: number;
}
export const PERIMETER_PILLARS: PillarSite[] = [];
const addPillar = (x: number, z: number, size: number, height: number): void => {
  PERIMETER_PILLARS.push({ x, z, size, height });
  addExtra({
    id: `pillar-${x}-${z}`,
    x,
    y: height / 2,
    z,
    w: size,
    h: height,
    d: size,
    material: "villa_brick",
    tile: 2.0,
  });
};
for (const x of [-21, -15, -9, -3, 3, 9, 15, 21]) addPillar(x, -ARENA_HALF, 0.8, 2.7);
for (const x of [-21, -15, -9, -3, 3, 9, 15, 21]) addPillar(x, ARENA_HALF, 0.8, 2.7);
addPillar(-2.95, ARENA_HALF, 1.0, 3.0);
addPillar(2.95, ARENA_HALF, 1.0, 3.0);
for (const z of [-21, -15, -9, -3, 3, 9, 15, 21]) {
  addPillar(-ARENA_HALF, z, 0.8, 2.7);
  addPillar(ARENA_HALF, z, 0.8, 2.7);
}

// 客厅茶几（深色旧木矮桌，兼作掩体）
addExtra({ id: "coffee-table", x: -6.5, y: 0.22, z: 2.5, w: 1.15, h: 0.44, d: 0.65, material: "dark_wood", tile: 0.9 });

// 外墙勒脚：沿外墙底部一圈略凸出的混凝土基座（前后墙在门洞处断开）
addExtra({ id: "plinth-front-l", x: -5.715, y: 0.17, z: 5.28, w: 9.13, h: 0.34, d: 0.16, material: "concrete", tile: 1.6 });
addExtra({ id: "plinth-front-r", x: 5.715, y: 0.17, z: 5.28, w: 9.13, h: 0.34, d: 0.16, material: "concrete", tile: 1.6 });
addExtra({ id: "plinth-back-l", x: -5.665, y: 0.17, z: -9.28, w: 9.23, h: 0.34, d: 0.16, material: "concrete", tile: 1.6 });
addExtra({ id: "plinth-back-r", x: 5.665, y: 0.17, z: -9.28, w: 9.23, h: 0.34, d: 0.16, material: "concrete", tile: 1.6 });
addExtra({ id: "plinth-left", x: -10.28, y: 0.17, z: -2.0, w: 0.16, h: 0.34, d: 14.56, material: "concrete", tile: 1.6 });
addExtra({ id: "plinth-right", x: 10.28, y: 0.17, z: -2.0, w: 0.16, h: 0.34, d: 14.56, material: "concrete", tile: 1.6 });

// ---- 楼梯：实心木踏步（仅视觉，碰撞用 STAIR_RAMP 斜坡）+ 二楼洞口木收边 + 扶手立柱 ----
for (let i = 0; i < STAIRS.steps; i += 1) {
  const top = (i + 1) * STAIRS.rise;
  const zSouth = STAIRS.zBottom - i * STAIRS.run;
  addExtra({
    id: `stair-step-${i}`,
    x: (STAIRS.minX + STAIRS.maxX) / 2,
    y: top / 2,
    z: zSouth - STAIRS.run / 2,
    w: STAIRS.maxX - STAIRS.minX,
    h: top,
    d: STAIRS.run,
    material: "floor_wood",
    tile: [1.1, 1.1],
    collide: false,
  });
}
const stairHoleZ = (STAIRWELL.minZ + STAIRWELL.maxZ) / 2;
const stairHoleD = STAIRWELL.maxZ - STAIRWELL.minZ;
const stairHoleX = (STAIRWELL.minX + STAIRWELL.maxX) / 2;
const stairHoleW = STAIRWELL.maxX - STAIRWELL.minX;
const trimY = (SLAB_BOTTOM + FLOOR2_Y) / 2;
addExtra({ id: "stair-trim-west", x: STAIRWELL.minX - 0.04, y: trimY, z: stairHoleZ, w: 0.08, h: SLAB_THICK, d: stairHoleD, material: "dark_wood", tile: 1.0, collide: false });
addExtra({ id: "stair-trim-east", x: STAIRWELL.maxX + 0.04, y: trimY, z: stairHoleZ, w: 0.08, h: SLAB_THICK, d: stairHoleD, material: "dark_wood", tile: 1.0, collide: false });
addExtra({ id: "stair-trim-north", x: stairHoleX, y: trimY, z: STAIRWELL.minZ - 0.04, w: stairHoleW, h: SLAB_THICK, d: 0.08, material: "dark_wood", tile: 1.0, collide: false });
addExtra({ id: "stair-trim-south", x: stairHoleX, y: trimY, z: STAIRWELL.maxZ + 0.04, w: stairHoleW, h: SLAB_THICK, d: 0.08, material: "dark_wood", tile: 1.0, collide: false });
const stairRailX = STAIRS.maxX + 0.05;
for (const i of [0, 4, 8, 12, 16]) {
  const zEdge = STAIRS.zBottom - i * STAIRS.run;
  const yStep = (i + 1) * STAIRS.rise;
  addExtra({
    id: `stair-post-${i}`,
    x: stairRailX,
    y: yStep + 0.48,
    z: zEdge - 0.04,
    w: 0.06,
    h: 0.96,
    d: 0.06,
    material: "dark_wood",
    tile: 0.6,
    collide: false,
  });
}
// 顶部平台（二楼楼梯口）东侧的护栏立柱
addExtra({ id: "stair-post-top", x: stairRailX, y: FLOOR2_Y + 0.47, z: STAIRWELL.minZ - 0.06, w: 0.06, h: 0.94, d: 0.06, material: "dark_wood", tile: 0.6, collide: false });

export const EXTRA_BOXES: WallBox[] = EXTRA_SPECS.map((spec) => ({
  id: spec.id,
  x: spec.x,
  y: spec.y,
  z: spec.z,
  w: spec.w,
  h: spec.h,
  d: spec.d,
  material: spec.material,
  tile: spec.tile ?? MATERIAL_TILE[spec.material],
  collide: spec.collide !== false,
  kind: "extra",
}));

// ---------------------------------------------------------------- 3D 道具（Comfy Trellis2 生成后 Blender 归一化）

export type VillaPropKey =
  | "sofa"
  | "dining_table"
  | "bookcase"
  | "fridge"
  | "barrel"
  | "crate"
  | "bench"
  | "garden_lamp"
  | "bed"
  | "wrecked_car";

export interface ModelProp {
  id: string;
  model: VillaPropKey;
  x: number;
  z: number;
  /** 绕 Y 轴旋转（弧度）。旋转后模型正面朝 rotY 方向。 */
  rotY: number;
  /** 碰撞 / 寻路 AABB 尺寸 [w, h, d]（归一化后的真实米制尺寸） */
  size: [number, number, number];
  /** 离地高度，默认 0（用于叠放的木箱） */
  y?: number;
  collide?: boolean;
  nav?: boolean;
  /** 灯具的暖光点光源（相对模型底部的高度） */
  light?: { y: number; color: string; intensity: number; distance: number; flicker?: number };
}

const HALF_PI = Math.PI / 2;

// 以下尺寸均为 Blender 归一化后的真实米制 AABB（见 .comfy-work/tps_villa_models_post.py）
export const MODEL_PROPS: ModelProp[] = [
  // ---- 客厅：沙发靠左墙、书柜靠走廊墙、角落木桶 ----
  { id: "living-sofa", model: "sofa", x: -9.28, z: 2.45, rotY: HALF_PI, size: [0.97, 0.93, 2.0] },
  { id: "living-bookcase", model: "bookcase", x: -4.0, z: 0.34, rotY: 0, size: [0.9, 2.05, 0.44] },
  { id: "living-barrel", model: "barrel", x: -9.1, z: 0.64, rotY: 0.4, size: [0.62, 0.92, 0.62] },

  // ---- 餐厅 / 厨房：餐桌居中、冰箱靠墙、角落木箱堆 + 木桶 ----
  { id: "dining-table", model: "dining_table", x: 5.5, z: 2.65, rotY: 0, size: [1.7, 0.94, 1.14] },
  { id: "dining-fridge", model: "fridge", x: 8.85, z: 0.55, rotY: 0, size: [0.74, 1.8, 0.85] },
  { id: "dining-crate-a", model: "crate", x: 9.3, z: 3.65, rotY: 0.12, size: [0.78, 0.72, 0.78] },
  { id: "dining-crate-b", model: "crate", x: 9.26, z: 3.62, rotY: -0.3, size: [0.72, 0.72, 0.72], y: 0.72, collide: false, nav: false },
  { id: "dining-barrel", model: "barrel", x: 3.15, z: 4.05, rotY: 1.1, size: [0.62, 0.92, 0.62] },

  // ---- 门厅：角落木箱 ----
  { id: "foyer-crate", model: "crate", x: -1.78, z: 4.28, rotY: 0.25, size: [0.77, 0.72, 0.78] },

  // ---- 走廊：两端杂物 ----
  { id: "corridor-barrel", model: "barrel", x: -9.25, z: -1.35, rotY: 2.1, size: [0.62, 0.92, 0.62] },
  { id: "corridor-crate", model: "crate", x: 9.1, z: -1.45, rotY: 0.5, size: [0.86, 0.72, 0.86] },

  // ---- 卧室：床头板靠左墙、书柜靠隔墙、角落木箱 ----
  { id: "bedroom-bed", model: "bed", x: -8.77, z: -5.6, rotY: 0, size: [2.0, 0.95, 1.22] },
  { id: "bedroom-bookcase", model: "bookcase", x: -2.74, z: -6.5, rotY: -HALF_PI, size: [0.44, 2.05, 0.9] },
  { id: "bedroom-crate", model: "crate", x: -4.35, z: -8.25, rotY: -0.2, size: [0.77, 0.72, 0.76] },

  // ---- 后厅：两侧木桶 / 木箱，中间留出后门通道；西墙边是上二楼的木楼梯 ----
  { id: "store-barrel-a", model: "barrel", x: 1.92, z: -8.0, rotY: 0.7, size: [0.62, 0.92, 0.62] },
  { id: "store-barrel-b", model: "barrel", x: 1.94, z: -7.0, rotY: 2.4, size: [0.62, 0.92, 0.62] },
  { id: "store-crate-a", model: "crate", x: -1.82, z: -8.32, rotY: 0.15, size: [0.75, 0.72, 0.76] },
  { id: "store-crate-b", model: "crate", x: 1.9, z: -5.35, rotY: -0.4, size: [0.78, 0.72, 0.78] },

  // ---- 书房：书柜靠隔墙、旧桌靠后墙、木桶与木箱 ----
  { id: "study-bookcase", model: "bookcase", x: 2.74, z: -4.05, rotY: HALF_PI, size: [0.44, 2.05, 0.9] },
  { id: "study-desk", model: "dining_table", x: 7.55, z: -7.45, rotY: 0, size: [1.7, 0.94, 1.14] },
  { id: "study-barrel", model: "barrel", x: 3.15, z: -7.9, rotY: 1.7, size: [0.62, 0.92, 0.62] },
  { id: "study-crate", model: "crate", x: 9.28, z: -3.05, rotY: 0.35, size: [0.82, 0.72, 0.82] },

  // ---- 前院：草坪上的废弃轿车（车头朝别墅）、车道两侧庭院灯、右侧旧长椅 ----
  { id: "yard-car", model: "wrecked_car", x: -6.1, z: 12.4, rotY: Math.PI, size: [1.72, 1.45, 4.0] },
  {
    id: "yard-lamp-a",
    model: "garden_lamp",
    x: -3.35,
    z: 9.8,
    rotY: 0,
    size: [0.47, 3.6, 0.47],
    light: { y: 3.22, color: "#ffb45c", intensity: 26, distance: 14, flicker: 0.12 },
  },
  {
    id: "yard-lamp-b",
    model: "garden_lamp",
    x: 4.6,
    z: 22.2,
    rotY: 0,
    size: [0.47, 3.6, 0.47],
    light: { y: 3.22, color: "#ffb45c", intensity: 22, distance: 13, flicker: 0.2 },
  },
  { id: "yard-bench", model: "bench", x: 8.6, z: 11.2, rotY: -HALF_PI, size: [0.78, 0.98, 1.65] },

  // ---- 后院：石板露台上的长椅、木箱堆与木桶 ----
  { id: "back-bench", model: "bench", x: -4.5, z: -15.6, rotY: 0, size: [1.65, 0.98, 0.78] },
  { id: "back-crate-a", model: "crate", x: 4.0, z: -12.6, rotY: 0.3, size: [0.77, 0.72, 0.78] },
  { id: "back-crate-b", model: "crate", x: 4.75, z: -13.3, rotY: -0.2, size: [0.77, 0.72, 0.76] },
  { id: "back-crate-c", model: "crate", x: 4.04, z: -12.62, rotY: 0.06, size: [0.72, 0.72, 0.72], y: 0.72, collide: false, nav: false },
  { id: "back-barrel", model: "barrel", x: -7.4, z: -12.3, rotY: 0.9, size: [0.62, 0.92, 0.62] },

  // ---- 侧院：零散掩体 ----
  { id: "side-crate-west", model: "crate", x: -13.6, z: 4.2, rotY: 0.4, size: [0.82, 0.72, 0.82] },
  { id: "side-barrel-west", model: "barrel", x: -15.4, z: -9.2, rotY: 1.3, size: [0.62, 0.92, 0.62] },
  { id: "side-crate-east", model: "crate", x: 13.4, z: -1.2, rotY: 0.2, size: [0.76, 0.72, 0.74] },
  { id: "side-barrel-east", model: "barrel", x: 15.2, z: 8.4, rotY: 0.5, size: [0.62, 0.92, 0.62] },

  // ---- 二楼：主卧（西后）/ 书房（东后）/ 起居室（西前）/ 棋牌餐厅（东前），楼梯口位于原后厅位置 ----
  { id: "f2-master-bed", model: "bed", x: -8.77, z: -5.6, rotY: 0, size: [2.0, 0.95, 1.22], y: H1 },
  { id: "f2-master-bookcase", model: "bookcase", x: -2.74, z: -6.5, rotY: -HALF_PI, size: [0.44, 2.05, 0.9], y: H1 },
  { id: "f2-master-crate", model: "crate", x: -4.35, z: -8.25, rotY: -0.2, size: [0.77, 0.72, 0.76], y: H1 },
  { id: "f2-study-desk", model: "dining_table", x: 7.55, z: -7.45, rotY: 0, size: [1.7, 0.94, 1.14], y: H1 },
  { id: "f2-study-bookcase", model: "bookcase", x: 2.74, z: -4.05, rotY: HALF_PI, size: [0.44, 2.05, 0.9], y: H1 },
  { id: "f2-study-barrel", model: "barrel", x: 3.15, z: -7.9, rotY: 1.7, size: [0.62, 0.92, 0.62], y: H1 },
  { id: "f2-living-sofa", model: "sofa", x: -9.28, z: 2.45, rotY: HALF_PI, size: [0.97, 0.93, 2.0], y: H1 },
  { id: "f2-living-bookcase", model: "bookcase", x: -4.0, z: 0.34, rotY: 0, size: [0.9, 2.05, 0.44], y: H1 },
  { id: "f2-living-barrel", model: "barrel", x: -9.1, z: 0.64, rotY: 0.4, size: [0.62, 0.92, 0.62], y: H1 },
  { id: "f2-dining-table", model: "dining_table", x: 5.5, z: 2.65, rotY: 0, size: [1.7, 0.94, 1.14], y: H1 },
  { id: "f2-dining-barrel", model: "barrel", x: 3.15, z: 4.05, rotY: 1.1, size: [0.62, 0.92, 0.62], y: H1 },
];

// ---------------------------------------------------------------- 碰撞体

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

function boxFromCenter(id: string, x: number, y: number, z: number, w: number, h: number, d: number): ColliderBox {
  return { id, minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2 };
}

function rectBox(id: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): ColliderBox {
  return { id, minX, maxX, minY, maxY, minZ, maxZ };
}

/**
 * 二楼的不可见碰撞体：楼板（围绕楼梯口分块）、二层吊顶、门廊上方的露台楼板与栏杆、楼梯口护栏。
 * 只参与物理 / 投射物遮挡，不渲染（视觉由 GROUND_AREAS 楼板 / 吊顶与既有栏杆网格负责）。
 */
const FLOOR2_COLLIDERS: ColliderBox[] = [
  // 二层楼板（洞口：x STAIRWELL.minX..maxX，z STAIRWELL.minZ..maxZ）
  rectBox("f2-slab-w", -9.8, STAIRWELL.minX, SLAB_BOTTOM, FLOOR2_Y, -8.8, 4.8),
  rectBox("f2-slab-n", STAIRWELL.minX, STAIRWELL.maxX, SLAB_BOTTOM, FLOOR2_Y, -8.8, STAIRWELL.minZ),
  rectBox("f2-slab-s", STAIRWELL.minX, STAIRWELL.maxX, SLAB_BOTTOM, FLOOR2_Y, STAIRWELL.maxZ, 4.8),
  rectBox("f2-slab-e", STAIRWELL.maxX, 9.8, SLAB_BOTTOM, FLOOR2_Y, -8.8, 4.8),
  // 二层吊顶
  rectBox("f2-ceiling", -9.8, 9.8, FLOOR2_CEIL_Y, FLOOR2_CEIL_Y + 0.2, -8.8, 4.8),
  // 楼梯口东侧护栏（防止从二楼走道跌进楼梯洞；北端留出 0.35m 与楼梯口平台相接的出口）
  rectBox("stair-rail", STAIRWELL.maxX - 0.01, STAIRWELL.maxX + 0.11, FLOOR2_Y, FLOOR2_Y + 1.05, STAIRWELL.minZ + 0.35, STAIRWELL.maxZ),
  // 门廊上方露台楼板（雨棚顶面）+ 三面栏杆
  rectBox("balcony-floor", -3.35, 3.35, 3.26, 3.44, 4.8, 8.62),
  rectBox("balcony-rail-front", -3.35, 3.35, 3.44, 4.64, 8.36, 8.5),
  rectBox("balcony-rail-left", -3.34, -3.16, 3.44, 4.64, 5.2, 8.42),
  rectBox("balcony-rail-right", 3.16, 3.34, 3.44, 4.64, 5.2, 8.42),
];

/**
 * 只用于寻路 / 视线 / 投射物的“实心体”（不做 Rapier 碰撞）：
 * 一楼楼梯整体当作实心障碍——敌人不会穿楼梯走，子弹 / 抛射物也会被挡住；
 * 玩家则靠 STAIR_RAMP 斜坡平滑上楼。
 */
const STAIR_MASS: ColliderBox = rectBox(
  "stairs-mass",
  STAIRWELL.minX,
  STAIRWELL.maxX,
  0,
  FLOOR2_Y - 0.3,
  STAIRWELL.minZ - 0.05,
  STAIRS.zBottom,
);

export const COLLIDER_BOXES: ColliderBox[] = [
  ...WALL_BOXES.filter((b) => b.collide).map((b) => boxFromCenter(b.id, b.x, b.y, b.z, b.w, b.h, b.d)),
  ...EXTRA_BOXES.filter((b) => b.collide).map((b) => boxFromCenter(b.id, b.x, b.y, b.z, b.w, b.h, b.d)),
  ...MODEL_PROPS.filter((p) => p.collide !== false)
    .map((p) => boxFromCenter(`prop-${p.id}`, p.x, (p.y ?? 0) + p.size[1] / 2, p.z, p.size[0], p.size[1], p.size[2])),
  ...FLOOR2_COLLIDERS,
];

/** 阻挡地面单位（敌人寻路 / 推挤）的矩形：比脚踝高、且底部低于 1.5m 的碰撞体（含楼梯实心体） */
const NAV_RECTS: ColliderBox[] = [...COLLIDER_BOXES, STAIR_MASS].filter((b) => b.minY < 1.5 && b.maxY > 0.35);

/** 阻挡视线 / 子弹（胸口高度 1.1~1.25m）的矩形 */
const LOS_RECTS: ColliderBox[] = [...COLLIDER_BOXES, STAIR_MASS].filter((b) => b.minY < 1.25 && b.maxY > 1.05);

export interface NavRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface NavPoint {
  x: number;
  z: number;
}

/** 把圆形单位从障碍物里推出来（与 rapier 角色控制器并用的兜底）。 */
export function resolveCircleAgainstObstacles(x: number, z: number, radius: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (const o of NAV_RECTS) {
    const minX = o.minX - radius;
    const maxX = o.maxX + radius;
    const minZ = o.minZ - radius;
    const maxZ = o.maxZ + radius;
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

/** 子弹 / 抛射物是否命中场景实体（门洞与窗洞可穿过） */
export function pointInObstacles(x: number, y: number, z: number): boolean {
  for (const o of COLLIDER_BOXES) {
    if (y > o.minY - 0.15 && y < o.maxY + 0.2 && x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ) {
      return true;
    }
  }
  if (y > -0.15 && y < STAIR_MASS.maxY + 0.2 && x > STAIR_MASS.minX && x < STAIR_MASS.maxX && z > STAIR_MASS.minZ && z < STAIR_MASS.maxZ) {
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- 视线 / 行走直线检测（2D 线段 vs AABB）

function segmentHitsRect(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const p = [-dx, dx, -dz, dz];
  const q = [x1 - minX, maxX - x1, z1 - minZ, maxZ - z1];
  for (let i = 0; i < 4; i += 1) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] < 0) return false;
      continue;
    }
    const t = q[i] / p[i];
    if (p[i] < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
  }
  return true;
}

/** 两点之间是否没有遮挡视线的高墙 / 高掩体 */
export function hasLineOfSight(x1: number, z1: number, x2: number, z2: number): boolean {
  for (const o of LOS_RECTS) {
    if (segmentHitsRect(x1, z1, x2, z2, o.minX, o.maxX, o.minZ, o.maxZ)) return false;
  }
  return true;
}

/** 半径 clearance 的圆能否沿直线从 (x1,z1) 走到 (x2,z2) */
export function hasClearWalk(x1: number, z1: number, x2: number, z2: number, clearance = 0.42): boolean {
  const limit = ARENA_HALF - 0.75 - clearance;
  if (Math.abs(x1) > limit || Math.abs(z1) > limit || Math.abs(x2) > limit || Math.abs(z2) > limit) return false;
  for (const o of NAV_RECTS) {
    if (segmentHitsRect(x1, z1, x2, z2, o.minX - clearance, o.maxX + clearance, o.minZ - clearance, o.maxZ + clearance)) {
      return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------- A* 寻路网格（0.5m 格子）

const CELL = 0.5;
const GRID_EXTENT = 23.0;
const GRID_N = Math.round((GRID_EXTENT * 2) / CELL);
const GRID_MIN = -GRID_EXTENT;
const NAV_INFLATE = 0.45;

const navBlocked = new Uint8Array(GRID_N * GRID_N);
for (let iz = 0; iz < GRID_N; iz += 1) {
  const z = GRID_MIN + (iz + 0.5) * CELL;
  for (let ix = 0; ix < GRID_N; ix += 1) {
    const x = GRID_MIN + (ix + 0.5) * CELL;
    let blocked = 0;
    for (const o of NAV_RECTS) {
      if (x > o.minX - NAV_INFLATE && x < o.maxX + NAV_INFLATE && z > o.minZ - NAV_INFLATE && z < o.maxZ + NAV_INFLATE) {
        blocked = 1;
        break;
      }
    }
    navBlocked[iz * GRID_N + ix] = blocked;
  }
}

function cellOf(x: number, z: number): { ix: number; iz: number } {
  return {
    ix: Math.min(GRID_N - 1, Math.max(0, Math.floor((x - GRID_MIN) / CELL))),
    iz: Math.min(GRID_N - 1, Math.max(0, Math.floor((z - GRID_MIN) / CELL))),
  };
}

function centerOf(ix: number, iz: number): NavPoint {
  return { x: GRID_MIN + (ix + 0.5) * CELL, z: GRID_MIN + (iz + 0.5) * CELL };
}

function isBlocked(ix: number, iz: number): boolean {
  return ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N || navBlocked[iz * GRID_N + ix] === 1;
}

/** 从 (ix,iz) 向四周螺旋找最近的可走格子 */
function nearestFreeCell(ix: number, iz: number): { ix: number; iz: number } | null {
  if (!isBlocked(ix, iz)) return { ix, iz };
  for (let r = 1; r <= 10; r += 1) {
    let best: { ix: number; iz: number } | null = null;
    let bestD = Infinity;
    for (let dz = -r; dz <= r; dz += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = ix + dx;
        const nz = iz + dz;
        if (isBlocked(nx, nz)) continue;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = { ix: nx, iz: nz };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

// A* 复用的 typed array（避免每次寻路都分配）
const TOTAL_CELLS = GRID_N * GRID_N;
const gScore = new Float32Array(TOTAL_CELLS);
const cameFrom = new Int32Array(TOTAL_CELLS);
const cellState = new Uint8Array(TOTAL_CELLS); // 0 未访问 1 开放 2 关闭
const heapIdx: number[] = [];
const heapF: number[] = [];

function heapPush(idx: number, f: number): void {
  let i = heapIdx.length;
  heapIdx.push(idx);
  heapF.push(f);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapF[p] <= heapF[i]) break;
    [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
    [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
    i = p;
  }
}

function heapPop(): number {
  const top = heapIdx[0];
  const lastIdx = heapIdx.pop()!;
  const lastF = heapF.pop()!;
  if (heapIdx.length > 0) {
    heapIdx[0] = lastIdx;
    heapF[0] = lastF;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let m = i;
      if (l < heapF.length && heapF[l] < heapF[m]) m = l;
      if (r < heapF.length && heapF[r] < heapF[m]) m = r;
      if (m === i) break;
      [heapIdx[m], heapIdx[i]] = [heapIdx[i], heapIdx[m]];
      [heapF[m], heapF[i]] = [heapF[i], heapF[m]];
      i = m;
    }
  }
  return top;
}

function heuristic(ix: number, iz: number, gx: number, gz: number): number {
  const dx = Math.abs(ix - gx);
  const dz = Math.abs(iz - gz);
  return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
}

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * 网格 A*：返回从起点到终点的路点序列（不含起点、末尾尽量是精确目标点）。
 * 直线可走时直接返回 [目标]。无路可走返回空数组。
 */
export function findPath(sx: number, sz: number, tx: number, tz: number): NavPoint[] {
  if (hasClearWalk(sx, sz, tx, tz, 0.4)) return [{ x: tx, z: tz }];

  const s0 = cellOf(sx, sz);
  const g0 = cellOf(tx, tz);
  const start = nearestFreeCell(s0.ix, s0.iz);
  const goal = nearestFreeCell(g0.ix, g0.iz);
  if (!start || !goal) return [];

  const startIdx = start.iz * GRID_N + start.ix;
  const goalIdx = goal.iz * GRID_N + goal.ix;
  if (startIdx === goalIdx) return [{ x: tx, z: tz }];

  gScore.fill(Infinity);
  cameFrom.fill(-1);
  cellState.fill(0);
  heapIdx.length = 0;
  heapF.length = 0;

  gScore[startIdx] = 0;
  cellState[startIdx] = 1;
  heapPush(startIdx, heuristic(start.ix, start.iz, goal.ix, goal.iz));

  let found = false;
  while (heapIdx.length > 0) {
    const current = heapPop();
    if (cellState[current] === 2) continue;
    cellState[current] = 2;
    if (current === goalIdx) {
      found = true;
      break;
    }
    const cx = current % GRID_N;
    const cz = (current / GRID_N) | 0;
    for (const [dx, dz, cost] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (isBlocked(nx, nz)) continue;
      if (dx !== 0 && dz !== 0 && (isBlocked(cx + dx, cz) || isBlocked(cx, cz + dz))) continue; // 不切墙角
      const ni = nz * GRID_N + nx;
      if (cellState[ni] === 2) continue;
      const tentative = gScore[current] + cost;
      if (tentative < gScore[ni]) {
        gScore[ni] = tentative;
        cameFrom[ni] = current;
        cellState[ni] = 1;
        heapPush(ni, tentative + heuristic(nx, nz, goal.ix, goal.iz));
      }
    }
  }
  if (!found) return [];

  const cells: NavPoint[] = [];
  for (let idx = goalIdx; idx !== -1; idx = cameFrom[idx]) {
    cells.push(centerOf(idx % GRID_N, (idx / GRID_N) | 0));
    if (idx === startIdx) break;
  }
  cells.reverse();
  // 起点格子中心不用特意去绕，从第二个路点开始
  const points = cells.slice(1);
  if (points.length === 0) return [{ x: tx, z: tz }];
  const last = points[points.length - 1];
  if (hasClearWalk(last.x, last.z, tx, tz, 0.35)) points.push({ x: tx, z: tz });
  return points;
}

// ---------------------------------------------------------------- 出生点

/** 敌人出生点：室内各房间 + 后院 / 侧院 / 前院（全部保证可达） */
export const SPAWN_POINTS: Array<[number, number]> = [
  // 客厅
  [-8.3, 4.2],
  [-4.7, 1.3],
  // 门厅
  [1.55, 1.05],
  // 餐厅 / 厨房
  [8.5, 1.75],
  [4.0, 4.15],
  // 走廊
  [-4.6, -1.3],
  [4.6, -1.3],
  // 卧室
  [-6.6, -3.6],
  [-7.4, -7.4],
  // 后厅
  [0.0, -5.5],
  // 书房
  [5.8, -4.6],
  [4.4, -7.6],
  // 后院
  [-1.4, -12.0],
  [6.4, -13.2],
  [-9.6, -14.2],
  [0.0, -19.0],
  // 侧院
  [-14.5, 1.0],
  [-13.6, -6.8],
  [14.2, 1.6],
  [13.6, -6.4],
  // 前院
  [-14.6, 15.0],
  [13.6, 14.2],
  [-11.2, 8.8],
  [10.8, 9.2],
  [18.6, 19.6],
  [-18.2, 20.2],
];
