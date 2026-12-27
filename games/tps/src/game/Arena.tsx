import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  ARENA_HALF,
  COLLIDER_BOXES,
  EXTRA_BOXES,
  FLOOR2_CEIL_Y,
  FLOOR2_Y,
  MODEL_PROPS,
  PERIMETER_PILLARS,
  SLAB_BOTTOM,
  STAIRWELL,
  STAIR_RAMP,
  VILLA,
  WALLS,
  WALL_BOXES,
  type BoxMaterial,
  type ModelProp,
  type Opening,
  type WallSpec,
} from "./arenaData";
import { combat } from "./combat";
import { doorLeafGeometry, worldBoxGeometry, worldPlaneGeometry } from "./world/geometry";
import {
  buildVillaMaterials,
  createFallbackVillaMaterials,
  preloadVillaTextures,
  useVillaTextures,
  type VillaMaterials,
} from "./world/villaTextures";
import { preloadVillaModels, VillaModelProp } from "./world/villaModels";
import {
  NatureInstances,
  preloadNatureAssets,
  useNatureAssets,
  type NatureInstance,
  type NatureModelKey,
} from "./world/natureModels";

preloadVillaTextures();
preloadVillaModels();
preloadNatureAssets();

/** 透明 / 装饰物不参与子弹与相机射线检测 */
const noRaycast = (): void => {};

// ---------------------------------------------------------------- 几何合并工具

interface BoxPiece {
  size: [number, number, number];
  tile: number | [number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
}

const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const vec3 = new THREE.Vector3();
const unitScale = new THREE.Vector3(1, 1, 1);

function pieceGeometry(piece: BoxPiece): THREE.BufferGeometry {
  const geometry = worldBoxGeometry(piece.size, piece.tile);
  euler.set(...(piece.rotation ?? [0, 0, 0]));
  quat.setFromEuler(euler);
  vec3.set(...piece.position);
  geometry.applyMatrix4(new THREE.Matrix4().compose(vec3, quat, unitScale));
  return geometry;
}

/** 把大量小箱体按 [材质+贴图密度] 合并成少数几个 draw call */
function mergeBoxPieces(pieces: BoxPiece[], keepBounds = false): THREE.BufferGeometry | null {
  if (pieces.length === 0) return null;
  const geometries = pieces.map(pieceGeometry);
  const merged = mergeGeometries(geometries, keepBounds);
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

function mergedPlanePieces(
  pieces: Array<{ width: number; height: number; position: [number, number, number]; rotationY?: number }>,
): THREE.BufferGeometry | null {
  if (pieces.length === 0) return null;
  const geometries = pieces.map((p) => {
    const geometry = new THREE.PlaneGeometry(p.width, p.height);
    quat.setFromEuler(euler.set(0, p.rotationY ?? 0, 0));
    vec3.set(...p.position);
    geometry.applyMatrix4(new THREE.Matrix4().compose(vec3, quat, unitScale));
    return geometry;
  });
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function unitHash(seed: number): number {
  let s = seed ^ 0x9e3779b9;
  s = Math.imul(s ^ (s >>> 16), 0x85ebca6b);
  s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35);
  return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function useArenaMaterials(): VillaMaterials {
  const world = useVillaTextures();
  const fallback = useMemo(createFallbackVillaMaterials, []);
  const pbr = useMemo(() => (world.ready ? buildVillaMaterials(world.textures) : null), [world.ready, world.textures]);
  return pbr ?? fallback;
}

function materialFor(mats: VillaMaterials, key: BoxMaterial): THREE.MeshStandardMaterial {
  switch (key) {
    case "villa_plaster":
      return mats.plaster;
    case "villa_brick":
      return mats.brick;
    case "concrete":
      return mats.concrete;
    case "wall_interior":
      return mats.wallInterior;
    case "rust_metal":
      return mats.rustMetal;
    case "floor_wood":
      return mats.floorWood;
    case "floor_tiles":
      return mats.floorTiles;
    case "ceiling_plaster":
      return mats.ceilingPlaster;
    case "dark_wood":
      return mats.darkWood;
    case "door_wood":
      return mats.doorWood;
    case "driveway":
      return mats.driveway;
    case "yard_ground":
      return mats.yardGround;
  }
}

/** 世界米制 UV 的单个箱体 */
function WorldBox({
  size,
  tile,
  position,
  material,
  castShadow = true,
  receiveShadow = true,
  rotation,
}: {
  size: [number, number, number];
  tile: number | [number, number];
  position: [number, number, number];
  material: THREE.Material;
  castShadow?: boolean;
  receiveShadow?: boolean;
  rotation?: [number, number, number];
}) {
  const geometry = useMemo(() => worldBoxGeometry(size, tile), [size, tile]);
  return (
    <mesh
      geometry={geometry}
      position={position}
      rotation={rotation}
      material={material}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
}

/** 地面 / 楼板 / 天花板薄片（按世界米制 UV 平铺） */
function GroundArea({
  x0,
  x1,
  z0,
  z1,
  y,
  tile,
  material,
  facing = "up",
  receiveShadow = true,
}: {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  tile: number | [number, number];
  material: THREE.Material;
  facing?: "up" | "down";
  receiveShadow?: boolean;
}) {
  const width = x1 - x0;
  const depth = z1 - z0;
  const geometry = useMemo(() => worldPlaneGeometry(width, depth, tile), [width, depth, tile]);
  return (
    <mesh
      geometry={geometry}
      position={[(x0 + x1) / 2, y, (z0 + z1) / 2]}
      rotation={[facing === "up" ? -Math.PI / 2 : Math.PI / 2, 0, 0]}
      material={material}
      receiveShadow={receiveShadow}
    />
  );
}

/** 墙体局部坐标（沿墙 u 轴 + 高度 y）下的一个箱体，写到 pieces 里 */
function wallPieceBox(wall: WallSpec, u0: number, u1: number, y0: number, y1: number, depth: number, tile: number): BoxPiece {
  const alongX = wall.axis === "x";
  const uc = (u0 + u1) / 2;
  const yc = (y0 + y1) / 2;
  return {
    size: [alongX ? u1 - u0 : depth, y1 - y0, alongX ? depth : u1 - u0],
    tile,
    position: [alongX ? uc : wall.at, yc, alongX ? wall.at : uc],
  };
}

/** 底层外窗：木窗框 + 石窗台 + 十字窗棂 + 部分缺失的玻璃（玻璃不挡子弹），按材质合并绘制 */
function WindowUnit({ wall, opening, mats }: { wall: WallSpec; opening: Opening; mats: VillaMaterials }) {
  const { u0, u1, y0, y1 } = opening;
  const wood = mats.darkWood;

  const parts = useMemo(() => {
    const t = wall.thickness;
    const frame = 0.09;
    const rail = 0.06;
    const bar = 0.028;
    const depth = t + 0.05;
    const innerU0 = u0 + frame;
    const innerU1 = u1 - frame;
    const innerY0 = y0 + rail;
    const innerY1 = y1 - frame;
    const midU = (innerU0 + innerU1) / 2;
    const midY = innerY0 + (innerY1 - innerY0) * 0.6;

    const woodPieces: BoxPiece[] = [
      wallPieceBox(wall, u0, u0 + frame, y0, y1, depth, 0.7),
      wallPieceBox(wall, u1 - frame, u1, y0, y1, depth, 0.7),
      wallPieceBox(wall, u0, u1, y1 - frame, y1, depth, 0.7),
      wallPieceBox(wall, u0, u1, y0, y0 + rail, depth, 0.7),
      wallPieceBox(wall, midU - bar, midU + bar, innerY0, innerY1, 0.07, 0.6),
      wallPieceBox(wall, innerU0, innerU1, midY - bar, midY + bar, 0.07, 0.6),
    ];
    const sillPieces: BoxPiece[] = [wallPieceBox(wall, u0 - 0.08, u1 + 0.08, y0 - 0.08, y0, t + 0.2, 1.2)];

    // 2×2 分格：一部分玻璃被打碎（由确定性哈希决定）
    const seed = hashString(`${wall.id}:${u0.toFixed(2)}:${y0.toFixed(2)}`);
    const cols = [innerU0, midU + bar];
    const rows = [innerY0, midY + bar];
    const colWidths = [midU - bar - innerU0, innerU1 - (midU + bar)];
    const rowHeights = [midY - bar - innerY0, innerY1 - (midY + bar)];
    const rotationY = wall.axis === "x" ? 0 : Math.PI / 2;
    const panes: Array<{ width: number; height: number; position: [number, number, number]; rotationY: number }> = [];
    cols.forEach((cu, ci) =>
      rows.forEach((ry, ri) => {
        if (unitHash(seed + ci * 13 + ri * 29) < 0.24) return;
        const pw = colWidths[ci];
        const ph = rowHeights[ri];
        const puc = cu + pw / 2;
        const prc = ry + ph / 2;
        panes.push({
          width: pw,
          height: ph,
          position: wall.axis === "x" ? [puc, prc, wall.at] : [wall.at, prc, puc],
          rotationY,
        });
      }),
    );

    return {
      woodGeometry: mergeBoxPieces(woodPieces),
      sillGeometry: mergeBoxPieces(sillPieces),
      glassGeometry: mergedPlanePieces(panes),
    };
  }, [wall, u0, u1, y0, y1]);

  return (
    <group>
      {parts.woodGeometry && <mesh geometry={parts.woodGeometry} material={wood} castShadow receiveShadow />}
      {parts.sillGeometry && <mesh geometry={parts.sillGeometry} material={mats.concrete} castShadow receiveShadow />}
      {parts.glassGeometry && <mesh geometry={parts.glassGeometry} material={mats.glass} raycast={noRaycast} />}
    </group>
  );
}

/** 门洞 / 拱门木门套 */
function DoorTrim({ wall, opening, mats }: { wall: WallSpec; opening: Opening; mats: VillaMaterials }) {
  const { u0, u1, y0, y1 } = opening;
  const geometry = useMemo(() => {
    const frame = opening.kind === "arch" ? 0.11 : 0.08;
    const depth = wall.thickness + 0.07;
    return mergeBoxPieces([
      wallPieceBox(wall, u0, u0 + frame, y0, y1, depth, 0.7),
      wallPieceBox(wall, u1 - frame, u1, y0, y1, depth, 0.7),
      wallPieceBox(wall, u0 - frame, u1 + frame, y1, y1 + frame, depth, 0.7),
    ]);
  }, [wall, u0, u1, y0, y1, opening.kind]);
  if (!geometry) return null;
  return <mesh geometry={geometry} material={mats.darkWood} castShadow receiveShadow />;
}

/** 大门的两扇旧木门（半开 / 斜挂在门厅内），以及倒在门廊上的一扇 */
function BrokenFrontDoor({ mats }: { mats: VillaMaterials }) {
  const leafWidth = 1.05;
  const leafHeight = 2.4;
  const leftGeo = useMemo(() => doorLeafGeometry(leafWidth, leafHeight, true), []);
  const rightGeo = useMemo(() => doorLeafGeometry(leafWidth, leafHeight, false), []);
  const material = useMemo(() => {
    const mat = mats.doorWood.clone();
    mat.side = THREE.DoubleSide;
    return mat;
  }, [mats]);
  const porchTop = VILLA.porch.slabY + 0.012;
  return (
    <group>
      {/* 左门扇：推开后贴着门厅西侧（朝 +X 露出门板） */}
      <mesh geometry={leftGeo} position={[-1.13, leafHeight / 2, 4.78 - leafWidth / 2]} rotation={[0, Math.PI / 2, 0]} material={material} castShadow />
      {/* 右门扇：斜挂在门厅东侧 */}
      <mesh
        geometry={rightGeo}
        position={[1.08, leafHeight / 2 - 0.04, 4.78 - leafWidth / 2 + 0.12]}
        rotation={[0.04, -Math.PI / 2 + 0.34, 0.05]}
        material={material}
        castShadow
      />
      {/* 掉在门廊上的右门扇 */}
      <mesh
        geometry={rightGeo}
        position={[0.55, porchTop, 6.95]}
        rotation={[-Math.PI / 2, 0, 0.55]}
        material={material}
        receiveShadow
      />
    </group>
  );
}

/** 屋顶：双坡瓦屋面 + 山墙 + 砖烟囱 + 檐口排水管 */
function Roof({ mats }: { mats: VillaMaterials }) {
  const { outerX, frontZ, backZ, eaves, ridgeY, ridgeZ, roofOverhangX, roofOverhangZ } = VILLA;
  const eaveY = eaves - 0.05;
  const eaveFront = frontZ + 0.2 + roofOverhangZ;
  const eaveBack = backZ - 0.2 - roofOverhangZ;
  const run = eaveFront - ridgeZ;
  const rise = ridgeY - eaveY;
  const slopeLen = Math.hypot(run, rise);
  const angle = Math.atan2(rise, run);
  const width = (outerX + 0.2) * 2 + roofOverhangX * 2;
  const slopeMidY = (eaveY + ridgeY) / 2 + 0.08;
  const frontMidZ = (eaveFront + ridgeZ) / 2;
  const backMidZ = (eaveBack + ridgeZ) / 2;

  const gableGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    // shape 的 X 轴映射到世界 -Z，Y 轴到世界 Y
    shape.moveTo(-(frontZ + 0.2), eaves);
    shape.lineTo(-(backZ - 0.2), eaves);
    shape.lineTo(-ridgeZ, ridgeY - 0.12);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false });
    geometry.rotateY(Math.PI / 2);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, uv.getX(i) / 2.8, uv.getY(i) / 2.8);
    }
    uv.needsUpdate = true;
    return geometry;
  }, [frontZ, backZ, eaves, ridgeY, ridgeZ]);

  const pipeGeometry = useMemo(
    () =>
      mergeGeometries(
        [
          [-outerX - 0.24, 5.32],
          [outerX + 0.24, 5.32],
          [-outerX - 0.24, backZ - 0.32],
          [outerX + 0.24, backZ - 0.32],
        ].map(([x, z]) => {
          const g = new THREE.CylinderGeometry(0.055, 0.055, 6.4, 8);
          g.translate(x, 3.3, z);
          return g;
        }),
      )!,
    [outerX, backZ],
  );

  return (
    <group>
      {/* 前坡 / 后坡 */}
      <WorldBox
        size={[width, 0.16, slopeLen]}
        tile={2.5}
        position={[0, slopeMidY, frontMidZ]}
        rotation={[angle, 0, 0]}
        material={mats.roofTiles}
      />
      <WorldBox
        size={[width, 0.16, slopeLen]}
        tile={2.5}
        position={[0, slopeMidY, backMidZ]}
        rotation={[-angle, 0, 0]}
        material={mats.roofTiles}
      />
      {/* 屋脊压条 */}
      <WorldBox size={[width + 0.06, 0.18, 0.36]} tile={1.6} position={[0, ridgeY + 0.06, ridgeZ]} material={mats.roofTiles} />
      {/* 山墙（左右） */}
      <mesh geometry={gableGeometry} position={[outerX - 0.2, 0, 0]} material={mats.plaster} castShadow receiveShadow />
      <mesh geometry={gableGeometry} position={[-(outerX + 0.2), 0, 0]} material={mats.plaster} castShadow receiveShadow />
      {/* 封檐板 */}
      <WorldBox size={[width, 0.14, 0.12]} tile={1.2} position={[0, eaveY + 0.02, eaveFront - 0.06]} material={mats.darkWood} />
      <WorldBox size={[width, 0.14, 0.12]} tile={1.2} position={[0, eaveY + 0.02, eaveBack + 0.06]} material={mats.darkWood} />
      {/* 烟囱 */}
      <WorldBox size={[0.92, 3.4, 0.92]} tile={1.6} position={[6.2, 9.5, -5.4]} material={mats.brick} />
      <WorldBox size={[1.12, 0.14, 1.12]} tile={1.2} position={[6.2, 11.27, -5.4]} material={mats.concrete} />
      <mesh position={[6.2, 11.55, -5.4]} castShadow material={mats.concrete}>
        <cylinderGeometry args={[0.16, 0.2, 0.42, 10]} />
      </mesh>
      {/* 落水管（四角合并成一个网格） */}
      <mesh geometry={pipeGeometry} material={mats.rustMetal} castShadow />
    </group>
  );
}

/** 门廊雨棚 + 二层露台栏杆（所有铁艺件合并成一个网格） */
function PorchCanopy({ mats }: { mats: VillaMaterials }) {
  const railY = 4.5;
  const floorY = 3.46;
  const railingGeometry = useMemo(() => {
    const pieces: BoxPiece[] = [];
    const bar = (x: number, y: number, z: number, w: number, h: number, d: number): void => {
      pieces.push({ size: [w, h, d], tile: 0.8, position: [x, y, z] });
    };
    // 扶手
    bar(0, railY, 8.42, 6.55, 0.07, 0.07);
    bar(-3.22, railY, 6.92, 0.07, 0.07, 3.05);
    bar(3.22, railY, 6.92, 0.07, 0.07, 3.05);
    // 细立柱
    const postH = railY - floorY;
    const postY = (floorY + railY) / 2;
    for (let x = -3.1; x <= 3.1001; x += 0.4) bar(x, postY, 8.42, 0.035, postH, 0.035);
    for (let z = 5.45; z <= 8.3; z += 0.4) {
      bar(-3.22, postY, z, 0.035, postH, 0.035);
      bar(3.22, postY, z, 0.035, postH, 0.035);
    }
    // 四角粗立柱
    for (const [x, z] of [
      [-3.22, 8.42],
      [3.22, 8.42],
      [-3.22, 5.35],
      [3.22, 5.35],
    ] as const) {
      bar(x, postY + 0.02, z, 0.09, postH + 0.04, 0.09);
    }
    return mergeBoxPieces(pieces);
  }, []);

  return (
    <group>
      {/* 门廊顶板 / 露台楼板 */}
      <WorldBox size={[6.7, 0.18, 3.55]} tile={2.0} position={[0, 3.35, 6.85]} material={mats.concrete} />
      {/* 雨棚边沿木饰条 */}
      <WorldBox size={[6.78, 0.1, 0.12]} tile={1.0} position={[0, 3.3, 8.62]} material={mats.darkWood} />
      {railingGeometry && <mesh geometry={railingGeometry} material={mats.rustMetal} castShadow raycast={noRaycast} />}
    </group>
  );
}

/** 院门：大门柱之间的锈铁花门 */
function FrontGate({ mats }: { mats: VillaMaterials }) {
  const geometry = useMemo(() => worldPlaneGeometry(4.9, 2.5, 1.22), []);
  return (
    <group>
      <mesh geometry={geometry} position={[0, 1.35, ARENA_HALF - 0.29]} rotation={[0, Math.PI, 0]} material={mats.rustMetal} castShadow />
      <mesh geometry={geometry} position={[0, 1.35, ARENA_HALF - 0.26]} material={mats.rustMetal} receiveShadow />
    </group>
  );
}

/** 围墙柱的混凝土压顶（合并成一个网格） */
function PillarCaps({ mats }: { mats: VillaMaterials }) {
  const geometry = useMemo(
    () =>
      mergeBoxPieces(
        PERIMETER_PILLARS.map((pillar) => ({
          size: [pillar.size + 0.14, 0.1, pillar.size + 0.14] as [number, number, number],
          tile: 1.2,
          position: [pillar.x, pillar.height + 0.05, pillar.z] as [number, number, number],
        })),
      ),
    [],
  );
  if (!geometry) return null;
  return <mesh geometry={geometry} material={mats.concrete} castShadow={false} receiveShadow />;
}

/** 楼梯斜扶手（沿斜坡的深色木扶手，立柱与踏步在 EXTRA_BOXES 里合并绘制） */
function StairRail({ mats }: { mats: VillaMaterials }) {
  const { tilt, length, center } = STAIR_RAMP.handrail;
  return (
    <WorldBox
      size={[0.075, 0.075, length]}
      tile={0.6}
      position={center}
      rotation={[tilt, 0, 0]}
      material={mats.darkWood}
      castShadow
    />
  );
}

/** 室内暖光吊灯 + 轻微闪烁 */
const INTERIOR_LAMPS: Array<{
  id: string;
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  flicker: number;
}> = [
  { id: "foyer", x: 0, y: 2.85, z: 2.4, color: "#ffb45c", intensity: 30, distance: 14, flicker: 0.07 },
  { id: "living", x: -6.2, y: 2.85, z: 2.6, color: "#ff9f4a", intensity: 19, distance: 11, flicker: 0.36 },
  { id: "dining", x: 6.2, y: 2.85, z: 2.5, color: "#ffb45c", intensity: 19, distance: 11, flicker: 0.06 },
  { id: "bedroom", x: -6.2, y: 2.85, z: -5.7, color: "#ffae58", intensity: 13, distance: 10, flicker: 0.42 },
  { id: "study", x: 6.2, y: 2.85, z: -5.7, color: "#ffb45c", intensity: 13, distance: 10, flicker: 0.1 },
  { id: "store", x: 0, y: 2.85, z: -5.7, color: "#ffc074", intensity: 8, distance: 8, flicker: 0.3 },
  // ---- 二层吊灯 ----
  { id: "f2-hall", x: 0.55, y: 6.05, z: -5.3, color: "#ffc074", intensity: 15, distance: 11, flicker: 0.24 },
  { id: "f2-living", x: -6.2, y: 6.05, z: 2.6, color: "#ff9f4a", intensity: 13, distance: 10.5, flicker: 0.3 },
  { id: "f2-foyer", x: 0, y: 6.05, z: 2.4, color: "#ffb45c", intensity: 16, distance: 11, flicker: 0.08 },
  { id: "f2-study", x: 6.2, y: 6.05, z: -5.7, color: "#ffae58", intensity: 12, distance: 10, flicker: 0.36 },
];

function FlickerPointLight({
  position,
  color,
  intensity,
  distance,
  flicker,
  seed,
}: {
  position: [number, number, number];
  color: string;
  intensity: number;
  distance: number;
  flicker: number;
  seed: number;
}) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    const n = Math.sin(t * 9.3 + seed) * Math.sin(t * 2.7 + seed * 1.7) * 0.5 + 0.5;
    ref.current.intensity = intensity * (1 - flicker * n);
  });
  return <pointLight ref={ref} position={position} color={color} intensity={intensity} distance={distance} decay={2} />;
}

const lampFixtureMaterial = new THREE.MeshStandardMaterial({ color: "#2a2622", roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide });
const lampBulbMaterial = new THREE.MeshBasicMaterial({ color: "#ffd9a3", toneMapped: false });
const lampBulbGeometry = new THREE.SphereGeometry(0.075, 10, 8);
const lampShadeGeometry = new THREE.ConeGeometry(0.26, 0.2, 14, 1, true);
const lampRodGeometry = new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6);

function InteriorLamps() {
  return (
    <group>
      {INTERIOR_LAMPS.map((lamp, index) => (
        <group key={lamp.id}>
          <FlickerPointLight
            position={[lamp.x, lamp.y, lamp.z]}
            color={lamp.color}
            intensity={lamp.intensity}
            distance={lamp.distance}
            flicker={lamp.flicker}
            seed={index * 2.17 + 1.3}
          />
          {/* 灯罩 + 发光灯泡 */}
          <mesh geometry={lampShadeGeometry} material={lampFixtureMaterial} position={[lamp.x, lamp.y + 0.28, lamp.z]} raycast={noRaycast} />
          <mesh geometry={lampBulbGeometry} material={lampBulbMaterial} position={[lamp.x, lamp.y + 0.16, lamp.z]} raycast={noRaycast} />
          <mesh geometry={lampRodGeometry} material={lampFixtureMaterial} position={[lamp.x, lamp.y + 0.5, lamp.z]} raycast={noRaycast} />
        </group>
      ))}
    </group>
  );
}

/** 庭院灯模型自带的暖光点光源 + 灯泡亮芯 */
function GardenLampLight({ prop }: { prop: ModelProp }) {
  const light = prop.light!;
  const y = (prop.y ?? 0) + light.y;
  return (
    <group>
      <FlickerPointLight
        position={[prop.x, y, prop.z]}
        color={light.color}
        intensity={light.intensity}
        distance={light.distance}
        flicker={light.flicker ?? 0}
        seed={prop.x * 1.31 + prop.z * 0.77}
      />
      <mesh position={[prop.x, y + 0.05, prop.z]} raycast={noRaycast}>
        <sphereGeometry args={[0.1, 10, 8]} />
        <meshBasicMaterial color="#ffd9a3" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 室内地面 / 室外地面 / 车道 / 露台 */
const GROUND_AREAS: Array<{
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  tile: number;
  material: BoxMaterial;
  facing?: "up" | "down";
  receiveShadow?: boolean;
}> = [
  // 室外（地面一直铺到远山脚下）
  { id: "ground", x0: -160, x1: 160, z0: -160, z1: 160, y: 0, tile: 4.5, material: "yard_ground" },
  { id: "driveway", x0: -2.6, x1: 2.6, z0: 8.75, z1: ARENA_HALF - 0.25, y: 0.012, tile: 4.2, material: "driveway" },
  { id: "patio", x0: -8.0, x1: -1.0, z0: -16.5, z1: -12.5, y: 0.014, tile: 2.0, material: "concrete" },
  // 室内：门厅 / 走廊 / 餐厅铺旧花砖，其余铺木地板
  { id: "floor-foyer", x0: -2.3, x1: 2.3, z0: 0.1, z1: 4.8, y: 0.02, tile: 2.2, material: "floor_tiles" },
  { id: "floor-corridor", x0: -9.8, x1: 9.8, z0: -2.5, z1: -0.1, y: 0.02, tile: 2.2, material: "floor_tiles" },
  { id: "floor-dining", x0: 2.5, x1: 9.8, z0: 0.1, z1: 4.8, y: 0.02, tile: 2.2, material: "floor_tiles" },
  { id: "floor-living", x0: -9.8, x1: -2.5, z0: 0.1, z1: 4.8, y: 0.02, tile: 2.3, material: "floor_wood" },
  { id: "floor-bedroom", x0: -9.8, x1: -2.5, z0: -8.8, z1: -2.7, y: 0.02, tile: 2.3, material: "floor_wood" },
  { id: "floor-store", x0: -2.3, x1: 2.3, z0: -8.8, z1: -2.7, y: 0.02, tile: 2.3, material: "floor_wood" },
  { id: "floor-study", x0: 2.5, x1: 9.8, z0: -8.8, z1: -2.7, y: 0.02, tile: 2.3, material: "floor_wood" },

  // 一层吊顶（= 二层楼板底，在楼梯口处留洞）
  { id: "ceiling-w", x0: -9.8, x1: STAIRWELL.minX, z0: -8.8, z1: 4.8, y: SLAB_BOTTOM, tile: 2.6, material: "ceiling_plaster", facing: "down", receiveShadow: false },
  { id: "ceiling-n", x0: STAIRWELL.minX, x1: STAIRWELL.maxX, z0: -8.8, z1: STAIRWELL.minZ, y: SLAB_BOTTOM, tile: 2.6, material: "ceiling_plaster", facing: "down", receiveShadow: false },
  { id: "ceiling-s", x0: STAIRWELL.minX, x1: STAIRWELL.maxX, z0: STAIRWELL.maxZ, z1: 4.8, y: SLAB_BOTTOM, tile: 2.6, material: "ceiling_plaster", facing: "down", receiveShadow: false },
  { id: "ceiling-e", x0: STAIRWELL.maxX, x1: 9.8, z0: -8.8, z1: 4.8, y: SLAB_BOTTOM, tile: 2.6, material: "ceiling_plaster", facing: "down", receiveShadow: false },

  // 二层地面（围绕楼梯口分块）
  { id: "f2-floor-living", x0: -9.8, x1: -2.5, z0: 0.1, z1: 4.8, y: FLOOR2_Y + 0.004, tile: 2.3, material: "floor_wood" },
  { id: "f2-floor-foyer", x0: -2.3, x1: 2.3, z0: 0.1, z1: 4.8, y: FLOOR2_Y + 0.004, tile: 2.2, material: "floor_tiles" },
  { id: "f2-floor-dining", x0: 2.5, x1: 9.8, z0: 0.1, z1: 4.8, y: FLOOR2_Y + 0.004, tile: 2.2, material: "floor_tiles" },
  { id: "f2-floor-corridor", x0: -9.8, x1: 9.8, z0: -2.5, z1: -0.1, y: FLOOR2_Y + 0.004, tile: 2.2, material: "floor_tiles" },
  { id: "f2-floor-bedroom", x0: -9.8, x1: -2.5, z0: -8.8, z1: -2.7, y: FLOOR2_Y + 0.004, tile: 2.3, material: "floor_wood" },
  { id: "f2-floor-study", x0: 2.5, x1: 9.8, z0: -8.8, z1: -2.7, y: FLOOR2_Y + 0.004, tile: 2.3, material: "floor_wood" },
  // 二层楼梯厅（原后厅位置）：楼梯口北侧平台 + 洞口南侧窄条 + 楼梯口东侧走道
  { id: "f2-floor-hall-n", x0: -2.3, x1: 2.3, z0: -8.8, z1: STAIRWELL.minZ, y: FLOOR2_Y + 0.004, tile: 2.3, material: "floor_wood" },
  { id: "f2-floor-hall-s", x0: -2.3, x1: 2.3, z0: STAIRWELL.maxZ, z1: -2.7, y: FLOOR2_Y + 0.004, tile: 2.3, material: "floor_wood" },
  { id: "f2-floor-hall-e", x0: STAIRWELL.maxX, x1: 2.3, z0: STAIRWELL.minZ, z1: STAIRWELL.maxZ, y: FLOOR2_Y + 0.004, tile: 2.3, material: "floor_wood" },
  // 二层吊顶
  { id: "f2-ceiling", x0: -9.8, x1: 9.8, z0: -8.8, z1: 4.8, y: FLOOR2_CEIL_Y, tile: 2.6, material: "ceiling_plaster", facing: "down", receiveShadow: false },
];

// ---------------------------------------------------------------- 灌木丛 / 枯树 / 森林（纯装饰、不参与寻路与子弹检测）

const BUSH_GEOMETRY = new THREE.IcosahedronGeometry(1, 1);
const BUSH_MATERIALS = [
  new THREE.MeshStandardMaterial({ color: "#2b3622", roughness: 0.96, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: "#232e1c", roughness: 0.96, flatShading: true }),
];
const TRUNK_MATERIAL = new THREE.MeshStandardMaterial({ color: "#241e19", roughness: 0.95 });

const BUSH_SITES: Array<[number, number, number]> = [
  [-9.4, 5.9, 0.95],
  [-8.2, 5.8, 0.7],
  [-4.0, 5.85, 0.8],
  [4.3, 5.85, 0.75],
  [8.5, 5.8, 0.9],
  [9.5, 5.9, 0.7],
  [-10.9, 4.5, 0.9],
  [-10.8, -2.2, 0.75],
  [-10.9, -8.3, 0.95],
  [10.9, 4.4, 0.85],
  [10.8, -1.9, 0.7],
  [10.9, -8.2, 0.9],
  [-8.2, -9.9, 0.9],
  [-3.0, -10.0, 0.75],
  [3.9, -9.9, 0.8],
  [8.3, -10.0, 0.85],
  [-16.5, 8.5, 1.25],
  [16.8, 11.5, 1.1],
  [-18.0, 21.5, 1.35],
  [19.5, 5.6, 1.25],
  [-19.5, -3.0, 1.3],
  [20.0, -12.0, 1.35],
  [-12.5, -14.5, 1.1],
  [10.5, -15.5, 1.25],
  [-4.0, -19.5, 1.2],
  [7.5, -20.5, 1.1],
  [-21.5, 14.0, 1.3],
  [21.2, 17.5, 1.2],
];

/** 旧回退版灌木：把 28 丛灌木（每丛 4 团）合并成 2 个 instancedMesh（自然资产加载完成前使用） */
function LegacyBushes() {
  const groups = useMemo(() => {
    const lists: THREE.Matrix4[][] = [[], []];
    BUSH_SITES.forEach(([x, z, scale], siteIndex) => {
      const rand = seeded(siteIndex * 97 + 13);
      for (let i = 0; i < 4; i += 1) {
        const dx = (rand() - 0.5) * 0.95;
        const dy = 0.3 + rand() * 0.22;
        const dz = (rand() - 0.5) * 0.95;
        const s = 0.42 + rand() * 0.42;
        const matrix = new THREE.Matrix4().compose(
          new THREE.Vector3(x + dx * scale, dy * scale, z + dz * scale),
          new THREE.Quaternion(),
          new THREE.Vector3(s * 1.2 * scale, s * 0.85 * scale, s * 1.2 * scale),
        );
        lists[i % 2].push(matrix);
      }
    });
    return lists;
  }, []);
  const refs = useRef<Array<THREE.InstancedMesh | null>>([null, null]);
  useLayoutEffect(() => {
    groups.forEach((list, gi) => {
      const mesh = refs.current[gi];
      if (!mesh) return;
      list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [groups]);
  return (
    <>
      {groups.map((list, gi) => (
        <instancedMesh
          key={gi}
          ref={(node) => {
            refs.current[gi] = node;
          }}
          args={[BUSH_GEOMETRY, BUSH_MATERIALS[gi], list.length]}
          raycast={noRaycast}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------- 围墙外的森林与远山（纯装饰，不参与寻路 / 子弹检测）

/** 低模针叶树（树干 + 4 层锥形树冠，顶点色区分），实例化后组成围墙外的森林 */
function buildPineGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (geometry: THREE.BufferGeometry, color: THREE.Color, shadeBottom: number, shadeTop: number): void => {
    const pos = geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let i = 0; i < pos.count; i += 1) {
      const t = maxY > minY ? (pos.getY(i) - minY) / (maxY - minY) : 0;
      const k = shadeBottom + (shadeTop - shadeBottom) * t;
      colors[i * 3] = color.r * k;
      colors[i * 3 + 1] = color.g * k;
      colors[i * 3 + 2] = color.b * k;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  };
  const trunk = new THREE.CylinderGeometry(0.11, 0.22, 2.4, 6);
  trunk.translate(0, 1.2, 0);
  paint(trunk, new THREE.Color("#2a1d14"), 0.75, 1.0);
  const layers: Array<[number, number, number]> = [
    [2.05, 2.9, 2.25],
    [1.65, 2.7, 3.55],
    [1.22, 2.45, 4.8],
    [0.78, 2.1, 5.95],
  ];
  for (const [radius, height, baseY] of layers) {
    const cone = new THREE.ConeGeometry(radius, height, 7, 1);
    cone.translate(0, baseY + height / 2 - 0.55, 0);
    paint(cone, new THREE.Color("#16251c"), 0.55, 1.18);
  }
  const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  for (const part of parts) part.dispose();
  return merged!;
}

const PINE_GEOMETRY = buildPineGeometry();
const PINE_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.94,
  metalness: 0,
  flatShading: true,
});

/** 旧回退版森林生成参数：围墙（±24）之外的方环带，从贴近围墙一直铺到远山脚下 */
function buildLegacyForestInstances(): THREE.Matrix4[] {
  const rand = seeded(0x5eed1);
  const list: THREE.Matrix4[] = [];
  let attempts = 0;
  while (list.length < 520 && attempts < 6000) {
    attempts += 1;
    const x = (rand() * 2 - 1) * 96;
    const z = (rand() * 2 - 1) * 96;
    if (Math.hypot(x - 0, z - 0) > 100) continue;
    const outside = Math.max(Math.abs(x), Math.abs(z));
    if (outside < ARENA_HALF + 2.6) continue; // 围墙与院内不种
    // 越远越密一些（近处留出围墙视野，远处连成林线）
    if (outside < 38 && rand() > 0.42) continue;
    // 正门（+Z）外留一条通向山谷的路
    if (z > ARENA_HALF && Math.abs(x) < 2.2 + (z - ARENA_HALF) * 0.12) continue;
    const dist = Math.hypot(x, z);
    // 近处（围墙边）树略矮、远处更高大，形成向远方抬升的林线
    const scale = (0.8 + rand() * 0.55) * (0.92 + Math.min(1, dist / 105) * 0.95);
    const yaw = rand() * Math.PI * 2;
    const y = -0.05;
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
      new THREE.Vector3(scale * (0.9 + rand() * 0.2), scale, scale * (0.9 + rand() * 0.2)),
    );
    list.push(matrix);
  }
  return list;
}

function LegacyForest() {
  const matrices = useMemo(buildLegacyForestInstances, []);
  const ref = useRef<THREE.InstancedMesh | null>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const tint = new THREE.Color();
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      const shade = 0.72 + rand() * 0.42;
      tint.setRGB(shade * (0.94 + rand() * 0.1), shade, shade * (0.96 + rand() * 0.1));
      mesh.setColorAt(i, tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);
  return (
    <instancedMesh
      ref={ref}
      args={[PINE_GEOMETRY, PINE_MATERIAL, matrices.length]}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
      raycast={noRaycast}
    />
  );
}

/** 远山：围绕院子的两圈起伏山脊（近处林线丘陵 + 远处高山剪影），不受雾影响 */
function buildRidgeGeometry(options: {
  radius: number;
  width: number;
  minHeight: number;
  maxHeight: number;
  seed: number;
  segments: number;
  baseColor: string;
  peakColor: string;
}): THREE.BufferGeometry {
  const { radius, width, minHeight, maxHeight, seed, segments, baseColor, peakColor } = options;
  const rand = seeded(seed);
  const harmonics: Array<[number, number, number]> = [];
  for (const k of [2, 3, 5, 8, 13, 21, 34]) {
    harmonics.push([k, (0.8 + rand() * 0.5) / Math.pow(k, 0.72), rand() * Math.PI * 2]);
  }
  const hNorm = (t: number): number => {
    let v = 0;
    let norm = 0;
    for (const [k, amp, phase] of harmonics) {
      v += Math.sin(t * k + phase) * amp;
      norm += amp;
    }
    v = v / norm; // -1..1
    v = 0.5 + 0.5 * v;
    return Math.pow(Math.max(0, Math.min(1, v)), 1.25);
  };
  const rJit = (t: number): number => {
    let v = 0;
    for (const [k, amp, phase] of harmonics.slice(1, 5)) v += Math.sin(t * k + phase * 1.7) * amp;
    return v;
  };
  const positions: number[] = [];
  const colors: number[] = [];
  const base = new THREE.Color(baseColor);
  const peak = new THREE.Color(peakColor);
  const pushVertex = (x: number, y: number, z: number, k: number): void => {
    positions.push(x, y, z);
    colors.push(base.r + (peak.r - base.r) * k, base.g + (peak.g - base.g) * k, base.b + (peak.b - base.b) * k);
  };
  const peakAt = (i: number, inner: boolean): [number, number, number] => {
    const t = (i / segments) * Math.PI * 2;
    let h = minHeight + (maxHeight - minHeight) * hNorm(t);
    // 正门方向（+Z）压低一点，露出通向远山的山谷
    const south = Math.max(0, Math.cos(t - Math.PI / 2));
    h *= 1 - 0.4 * Math.pow(south, 3);
    const r = radius + rJit(t) * (inner ? 2.5 : 7);
    return [Math.cos(t) * r, h, Math.sin(t) * r];
  };
  for (let i = 0; i < segments; i += 1) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const in0: [number, number, number] = [Math.cos(a0) * (radius - width), -0.5, Math.sin(a0) * (radius - width)];
    const in1: [number, number, number] = [Math.cos(a1) * (radius - width), -0.5, Math.sin(a1) * (radius - width)];
    const out0: [number, number, number] = [Math.cos(a0) * (radius + width), -0.5, Math.sin(a0) * (radius + width)];
    const out1: [number, number, number] = [Math.cos(a1) * (radius + width), -0.5, Math.sin(a1) * (radius + width)];
    const p0 = peakAt(i, true);
    const p1 = peakAt(i + 1, true);
    // 内侧坡面
    pushVertex(in0[0], in0[1], in0[2], 0.05);
    pushVertex(p0[0], p0[1], p0[2], 1);
    pushVertex(p1[0], p1[1], p1[2], 1);
    pushVertex(in0[0], in0[1], in0[2], 0.05);
    pushVertex(p1[0], p1[1], p1[2], 1);
    pushVertex(in1[0], in1[1], in1[2], 0.05);
    // 外侧坡面
    pushVertex(out0[0], out0[1], out0[2], 0.05);
    pushVertex(p1[0], p1[1], p1[2], 1);
    pushVertex(p0[0], p0[1], p0[2], 1);
    pushVertex(out0[0], out0[1], out0[2], 0.05);
    pushVertex(out1[0], out1[1], out1[2], 0.05);
    pushVertex(p1[0], p1[1], p1[2], 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const MOUNTAIN_RIDGES = [
  {
    key: "far",
    geometry: buildRidgeGeometry({
      radius: 146,
      width: 26,
      minHeight: 20,
      maxHeight: 46,
      seed: 4101,
      segments: 150,
      baseColor: "#12213c",
      peakColor: "#3d5588",
    }),
    color: "#ffffff",
  },
  {
    key: "near",
    geometry: buildRidgeGeometry({
      radius: 116,
      width: 16,
      minHeight: 8,
      maxHeight: 22,
      seed: 9203,
      segments: 130,
      baseColor: "#0a1322",
      peakColor: "#1d2e4b",
    }),
    color: "#ffffff",
  },
];

function Mountains() {
  return (
    <group>
      {MOUNTAIN_RIDGES.map((ridge) => (
        <mesh key={ridge.key} geometry={ridge.geometry} frustumCulled={false} raycast={noRaycast}>
          <meshStandardMaterial vertexColors color={ridge.color} roughness={1} metalness={0} flatShading fog={false} />
        </mesh>
      ))}
    </group>
  );
}

/** 围墙外仅保留几棵枯树剪影（其余由森林与远山取代） */
const TREE_SITES: Array<[number, number, number]> = [
  [-28.5, 6, 10.5],
  [29, -5, 11],
  [-20, -31, 9.5],
  [15, -31, 9],
];

/** 旧回退版枯树剪影：树干 + 几根斜枝，整棵树合并成一个网格 */
function LegacyDeadTree({ x, z, height, seed }: { x: number; z: number; height: number; seed: number }) {
  const geometry = useMemo(() => {
    const rand = seeded(seed);
    const parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, px: number, py: number, pz: number, rx: number, ry: number, rz: number): void => {
      euler.set(rx, ry, rz);
      quat.setFromEuler(euler);
      g.applyMatrix4(new THREE.Matrix4().compose(vec3.set(px, py, pz), quat, unitScale));
      parts.push(g);
    };
    add(new THREE.CylinderGeometry(0.16, 0.34, height * 0.9, 8), x, height * 0.45, z, 0, 0, 0);
    const count = 5 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i += 1) {
      const t = 0.42 + (i / count) * 0.5 + rand() * 0.05;
      const angle = rand() * Math.PI * 2;
      const tilt = 0.55 + rand() * 0.5;
      const length = height * (0.26 + rand() * 0.2) * (1.15 - t * 0.5);
      add(
        new THREE.CylinderGeometry(0.02, 0.09 * (1.3 - t * 0.6), length, 6),
        x + Math.cos(angle) * length * 0.28,
        height * t + length * 0.32,
        z + Math.sin(angle) * length * 0.28,
        Math.sin(angle) * tilt,
        0,
        -Math.cos(angle) * tilt,
      );
    }
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    return merged;
  }, [x, z, height, seed]);
  if (!geometry) return null;
  return <mesh geometry={geometry} material={TRUNK_MATERIAL} castShadow raycast={noRaycast} />;
}

// ---------------------------------------------------------------- 高精度自然环境（ComfyUI 贴图 + Blender 程序化模型）

const FOREST_COUNT = 500;
const FOREST_RADIUS = 92;
const FOREST_NEAR_DIST = 46; // 距院子中心在此半径内用 LOD0，其余远处用 _lod1

type NaturePlan = Partial<Record<NatureModelKey, NatureInstance[]>>;

function pushInstance(plan: NaturePlan, model: NatureModelKey, instance: NatureInstance): void {
  const list = plan[model] ?? (plan[model] = []);
  list.push(instance);
}

/** 围墙外的针叶林：方形环带随机采样，贴墙一圈留出视野、远处连成林线，正门外留出通向山谷的路 */
function buildForestPlan(): NaturePlan {
  const plan: NaturePlan = {};
  const rand = seeded(0x5eed1);
  let attempts = 0;
  let placed = 0;
  while (placed < FOREST_COUNT && attempts < 12000) {
    attempts += 1;
    const x = (rand() * 2 - 1) * FOREST_RADIUS;
    const z = (rand() * 2 - 1) * FOREST_RADIUS;
    const dist = Math.hypot(x, z);
    if (dist > FOREST_RADIUS) continue;
    const outside = Math.max(Math.abs(x), Math.abs(z));
    if (outside < ARENA_HALF + 2.8) continue; // 围墙与院内不种
    if (outside < 38 && rand() > 0.5) continue;
    if (z > ARENA_HALF && Math.abs(x) < 2.4 + (z - ARENA_HALF) * 0.12) continue;
    const roll = rand();
    const variant: "spruce_a" | "spruce_b" | "pine_a" = roll < 0.46 ? "spruce_a" : roll < 0.88 ? "spruce_b" : "pine_a";
    // 近处略矮、远处更高大，形成向远方抬升的林线
    const scale = (0.55 + rand() * 0.4) * (0.9 + Math.min(1, dist / 95) * 0.62);
    const yaw = rand() * Math.PI * 2;
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, -0.1, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.05, yaw, (rand() - 0.5) * 0.05)),
      new THREE.Vector3(scale * (0.9 + rand() * 0.22), scale * (0.92 + rand() * 0.2), scale * (0.9 + rand() * 0.22)),
    );
    const shade = 0.78 + rand() * 0.32;
    const warmth = 0.94 + rand() * 0.12;
    const tint = new THREE.Color(shade * warmth, shade, shade / warmth);
    const model = (dist <= FOREST_NEAR_DIST ? variant : `${variant}_lod1`) as NatureModelKey;
    pushInstance(plan, model, { matrix, tint });
    placed += 1;
  }
  return plan;
}

const DEAD_TREE_HEIGHTS: Record<"dead_tree_a" | "dead_tree_b", number> = { dead_tree_a: 10.36, dead_tree_b: 9.38 };

/** 墙外几棵枯树剪影（dead_tree_a / dead_tree_b 按目标高度缩放摆放） */
function buildDeadTreePlan(): NaturePlan {
  const plan: NaturePlan = {};
  TREE_SITES.forEach(([x, z, height], index) => {
    const model: "dead_tree_a" | "dead_tree_b" = index % 2 === 0 ? "dead_tree_a" : "dead_tree_b";
    const scale = height / DEAD_TREE_HEIGHTS[model];
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, -0.1, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), index * 2.1 + 0.5),
      new THREE.Vector3(scale, scale, scale),
    );
    const k = 0.9 + (index % 3) * 0.05;
    pushInstance(plan, model, { matrix, tint: new THREE.Color(k, k, k * 1.02) });
  });
  return plan;
}

/** 院内外的灌木丛：每个丛位种 2 丛（一大一小错开），由 shrub_a / shrub_b 实例化 */
function buildShrubPlan(): NaturePlan {
  const plan: NaturePlan = {};
  BUSH_SITES.forEach(([x, z, siteScale], siteIndex) => {
    const rand = seeded(siteIndex * 97 + 13);
    for (let k = 0; k < 2; k += 1) {
      const angle = rand() * Math.PI * 2;
      const offset = (k === 0 ? 0.08 : 0.36) * siteScale;
      const s = siteScale * (k === 0 ? 0.62 + rand() * 0.12 : 0.46 + rand() * 0.1);
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x + Math.cos(angle) * offset, -0.05, z + Math.sin(angle) * offset),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
        new THREE.Vector3(s * (0.92 + rand() * 0.16), s * (0.88 + rand() * 0.2), s * (0.92 + rand() * 0.16)),
      );
      const shade = 0.82 + rand() * 0.3;
      const warmth = 0.93 + rand() * 0.14;
      const tint = new THREE.Color(shade * warmth, shade, shade / warmth);
      pushInstance(plan, (siteIndex + k) % 2 === 0 ? "shrub_a" : "shrub_b", { matrix, tint });
    }
  });
  return plan;
}

const FOREST_MODELS: NatureModelKey[] = ["spruce_a", "spruce_b", "pine_a", "spruce_a_lod1", "spruce_b_lod1", "pine_a_lod1"];
const DEAD_TREE_MODELS: NatureModelKey[] = ["dead_tree_a", "dead_tree_b"];
const SHRUB_MODELS: NatureModelKey[] = ["shrub_a", "shrub_b"];

/** 高精度自然环境：森林（近 LOD0 / 远 LOD1）、枯树剪影、灌木丛 */
function NatureFlora() {
  const forest = useMemo(buildForestPlan, []);
  const deadTrees = useMemo(buildDeadTreePlan, []);
  const shrubs = useMemo(buildShrubPlan, []);
  return (
    <group>
      {FOREST_MODELS.map((model) => (
        <NatureInstances key={model} model={model} instances={forest[model] ?? []} />
      ))}
      {DEAD_TREE_MODELS.map((model) => (
        <NatureInstances key={model} model={model} instances={deadTrees[model] ?? []} receiveShadow />
      ))}
      {SHRUB_MODELS.map((model) => (
        <NatureInstances key={model} model={model} instances={shrubs[model] ?? []} receiveShadow />
      ))}
    </group>
  );
}

/** 非实体装饰：院内灌木、墙外枯树、森林与远山（不参与寻路 / 子弹检测）；自然资产未就绪时用旧低模回退 */
function Surroundings() {
  const nature = useNatureAssets();
  return (
    // 森林 / 灌木 / 远山不参与 ecctrl 跟随相机的防穿墙射线检测（相机只被建筑与道具挡住）
    <group userData={{ camExcludeCollision: true }}>
      {nature.ready ? (
        <NatureFlora />
      ) : (
        <>
          <LegacyBushes />
          {TREE_SITES.map(([x, z, height], index) => (
            <LegacyDeadTree key={index} x={x} z={z} height={height} seed={index * 131 + 7} />
          ))}
          <LegacyForest />
        </>
      )}
      <Mountains />
    </group>
  );
}

/** 固定碰撞体：所有墙体、门廊、柱子、道具的 AABB + 楼梯斜坡 + 二楼楼板等不可见碰撞体 */
function StaticColliders() {
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[ARENA_HALF + 4, 0.5, ARENA_HALF + 4]} position={[0, -0.5, 0]} />
      {COLLIDER_BOXES.map((box) => (
        <CuboidCollider
          key={box.id}
          args={[(box.maxX - box.minX) / 2, (box.maxY - box.minY) / 2, (box.maxZ - box.minZ) / 2]}
          position={[(box.maxX + box.minX) / 2, (box.maxY + box.minY) / 2, (box.maxZ + box.minZ) / 2]}
        />
      ))}
      {/* 楼梯：平滑斜坡（视觉台阶不参与碰撞） */}
      <CuboidCollider args={STAIR_RAMP.halfExtents} position={STAIR_RAMP.position} rotation={[STAIR_RAMP.angle, 0, 0]} />
    </RigidBody>
  );
}

/** 把全部静态墙体 / 门廊 / 柱子 / 茶几按 [材质 + 贴图密度] 合并成少量网格 */
function useStaticGroups(): Array<{ key: string; material: BoxMaterial; geometry: THREE.BufferGeometry }> {
  return useMemo(() => {
    const groups = new Map<string, { key: string; material: BoxMaterial; pieces: BoxPiece[] }>();
    for (const box of [...WALL_BOXES, ...EXTRA_BOXES]) {
      const tileKey = Array.isArray(box.tile) ? box.tile.join(",") : String(box.tile);
      const key = `${box.material}|${tileKey}`;
      let group = groups.get(key);
      if (!group) {
        group = { key, material: box.material, pieces: [] };
        groups.set(key, group);
      }
      group.pieces.push({ size: [box.w, box.h, box.d], tile: box.tile, position: [box.x, box.y, box.z] });
    }
    const out: Array<{ key: string; material: BoxMaterial; geometry: THREE.BufferGeometry }> = [];
    for (const group of groups.values()) {
      const geometry = mergeBoxPieces(group.pieces);
      if (geometry) out.push({ key: group.key, material: group.material, geometry });
    }
    return out;
  }, []);
}

function VillaScene() {
  const mats = useArenaMaterials();
  const staticGroups = useStaticGroups();

  return (
    <group>
      {/* 地面 / 楼板 / 吊顶 */}
      {GROUND_AREAS.map((area) => (
        <GroundArea
          key={area.id}
          x0={area.x0}
          x1={area.x1}
          z0={area.z0}
          z1={area.z1}
          y={area.y}
          tile={area.tile}
          material={materialFor(mats, area.material)}
          facing={area.facing}
          receiveShadow={area.receiveShadow !== false}
        />
      ))}

      {/* 墙体实心段 + 门廊 / 柱子 / 茶几（按材质合并） */}
      {staticGroups.map((group) => (
        <mesh key={group.key} geometry={group.geometry} material={materialFor(mats, group.material)} castShadow receiveShadow />
      ))}

      {/* 门窗装饰 */}
      {WALLS.flatMap((wall) =>
        (wall.openings ?? []).map((opening, index) => {
          const key = `${wall.id}-${index}`;
          if (opening.kind === "window") return <WindowUnit key={key} wall={wall} opening={opening} mats={mats} />;
          return <DoorTrim key={key} wall={wall} opening={opening} mats={mats} />;
        }),
      )}

      <BrokenFrontDoor mats={mats} />
      <StairRail mats={mats} />
      <Roof mats={mats} />
      <PorchCanopy mats={mats} />
      <FrontGate mats={mats} />
      <PillarCaps mats={mats} />
      <InteriorLamps />

      {/* Comfy Trellis2 生成的道具模型 */}
      {MODEL_PROPS.map((prop) => (
        <VillaModelProp key={prop.id} prop={prop} />
      ))}
      {MODEL_PROPS.filter((prop) => prop.light).map((prop) => (
        <GardenLampLight key={`light-${prop.id}`} prop={prop} />
      ))}
    </group>
  );
}

export function Arena() {
  const group = useRef<THREE.Group>(null);

  useEffect(() => {
    if (group.current) combat.arena = group.current;
    return () => {
      if (combat.arena === group.current) combat.arena = null;
    };
  }, []);

  return (
    <>
      <group ref={group}>
        <VillaScene />
      </group>
      <Surroundings />
      <StaticColliders />
    </>
  );
}
