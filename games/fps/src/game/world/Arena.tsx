import { RoundedBox, Sparkles } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import { useModelLibrary, type WorldPropAsset } from "../assets/library";
import { useWorldTextures, WORLD_WINDOW_KEYS } from "../assets/worldTextures";
import { COLLISION_GROUPS } from "../physics/collisionGroups";
import {
  ARENA_FLOOR,
  ARENA_WALLS,
  BOSS_SPAWN,
  DYNAMIC_CRATES,
  ENEMY_SPAWNS,
  FORKLIFT_BLOCKER,
  FORKLIFT_MODEL,
  STATIC_BOXES,
  type ArenaBox,
} from "./arenaLayout";
import { worldBoxGeometry, worldPlaneGeometry } from "./geometry";
import { buildWorldMaterials, type WorldMaterials } from "./materials";
import { createConcreteTexture, createHazardTexture, createMetalTexture } from "./textures";

/** 贴图未加载完成 / 加载失败时的程序化 Canvas 回退材质（与 PBR 材质同接口） */
function createFallbackMaterials(): WorldMaterials {
  const concrete = createConcreteTexture();
  const metal = createMetalTexture();
  const hazard = createHazardTexture();
  // 平铺次数由几何体的世界米制 UV 决定，回退贴图不再叠加自身的 repeat
  concrete.repeat.set(1, 1);
  metal.repeat.set(1, 1);
  hazard.repeat.set(1, 1);
  const windowFallback = new MeshStandardMaterial({
    color: "#16233d",
    roughness: 0.3,
    metalness: 0.2,
    emissive: "#16233d",
    emissiveIntensity: 0.6,
  });
  return {
    floor: new MeshStandardMaterial({ map: concrete, color: "#c2c4c1", roughness: 0.97, metalness: 0.02 }),
    hazard: new MeshStandardMaterial({ map: hazard, color: "#a98a3a", roughness: 0.85, metalness: 0.1 }),
    wall: new MeshStandardMaterial({ map: metal, color: "#78838b", roughness: 0.82, metalness: 0.24 }),
    ceiling: new MeshStandardMaterial({ color: "#1c2125", roughness: 0.9, metalness: 0.2 }),
    containerBlue: new MeshStandardMaterial({ map: metal, color: "#aab5bd", roughness: 0.72, metalness: 0.3 }),
    containerRed: new MeshStandardMaterial({ map: metal, color: "#b79a72", roughness: 0.78, metalness: 0.24 }),
    containerGreen: new MeshStandardMaterial({ map: metal, color: "#8fa58f", roughness: 0.78, metalness: 0.24 }),
    pillar: new MeshStandardMaterial({ color: "#31373d", roughness: 0.5, metalness: 0.55 }),
    barrierConcrete: new MeshStandardMaterial({ color: "#8d9192", roughness: 0.9, metalness: 0.05 }),
    crateWood: new MeshStandardMaterial({ color: "#7a6142", roughness: 0.86, metalness: 0.08 }),
    metalPlate: new MeshStandardMaterial({ color: "#4a5157", roughness: 0.55, metalness: 0.5 }),
    doorShutter: new MeshStandardMaterial({ color: "#59636b", roughness: 0.6, metalness: 0.4 }),
    windows: WORLD_WINDOW_KEYS.map(() => windowFallback),
  };
}

/** 场景材质：ComfyUI 生成的 PBR 贴图就绪后替换为写实材质，否则回退程序化贴图 */
function useArenaMaterials(): WorldMaterials {
  const world = useWorldTextures();
  const fallback = useMemo(() => createFallbackMaterials(), []);
  const pbr = useMemo(
    () => (world.ready ? buildWorldMaterials(world.textures) : null),
    [world.ready, world.textures],
  );
  return pbr ?? fallback;
}

/** 世界米制 UV 盒体：同一份材质可在不同尺寸的箱体上保持一致的贴图密度 */
function WorldBox({
  size,
  tile,
  position,
  material,
  castShadow = false,
  receiveShadow = false,
}: {
  size: [number, number, number];
  tile: number | [number, number];
  position: [number, number, number];
  material: MeshStandardMaterial;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const geometry = useMemo(() => worldBoxGeometry(size, tile), [size, tile]);
  return (
    <mesh
      geometry={geometry}
      position={position}
      material={material}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
}

/** 地面警示漆条（平铺 floor_hazard 贴图） */
function GroundStrip({
  width,
  depth,
  position,
  material,
}: {
  width: number;
  depth: number;
  position: [number, number, number];
  material: MeshStandardMaterial;
}) {
  const geometry = useMemo(() => worldPlaneGeometry(width, depth, 2.0), [width, depth]);
  return <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={position} material={material} receiveShadow />;
}

/** 世界道具模型实例（克隆模板，几何体与材质共享） */
function WorldModel({
  asset,
  position,
  rotation,
}: {
  asset: WorldPropAsset;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const object = useMemo(() => asset.template.clone(true), [asset]);
  return <primitive object={object} position={position} rotation={rotation} />;
}

/** 静态箱体的贴图选择：集装箱按编号配色，钢柱用钢板，水泥块 / 木箱按掩体类型区分 */
const CONTAINER_LOOK: Record<string, "containerBlue" | "containerRed" | "containerGreen"> = {
  "container-a": "containerBlue",
  "container-b": "containerRed",
  "container-c": "containerGreen",
  "container-d": "containerBlue",
};

// 各类表面的世界米制平铺尺寸（U, V）：墙面纵向整高只铺一次避免横向接缝，
// 集装箱整高铺满一张侧板（含上下横梁 / 中梁）
const WALL_TILE: [number, number] = [2.4, 10];
const CONTAINER_TILE: [number, number] = [3.0, 2.5];
const PILLAR_TILE: [number, number] = [1.6, 1.6];
const BARRIER_TILE: [number, number] = [1.8, 1.8];
const CRATE_TILE: [number, number] = [1.2, 1.2];

function boxSurface(
  box: ArenaBox,
  materials: WorldMaterials,
): { material: MeshStandardMaterial; tile: number | [number, number] } {
  if (box.kind === "pillar") return { material: materials.pillar, tile: PILLAR_TILE };
  if (box.kind === "barrier") return { material: materials.barrierConcrete, tile: BARRIER_TILE };
  if (box.kind === "cover") {
    return box.id === "cover-c"
      ? { material: materials.crateWood, tile: CRATE_TILE }
      : { material: materials.barrierConcrete, tile: BARRIER_TILE };
  }
  return { material: materials[CONTAINER_LOOK[box.id] ?? "containerBlue"], tile: CONTAINER_TILE };
}

/** 厂房窗洞：10 扇窗是同一片宁静夜空的写实窗景，仅星点、薄云、玻璃污渍与构图略有差异
 *  （variant 为 WORLD_WINDOW_KEYS 的 1 起始序号） */
const WINDOW_SITES: Array<{
  position: [number, number, number];
  rotation: [number, number, number];
  variant: number;
}> = [
  { position: [-17.96, 6.9, -8], rotation: [0, Math.PI / 2, 0], variant: 1 },
  { position: [-17.96, 6.9, 0], rotation: [0, Math.PI / 2, 0], variant: 2 },
  { position: [-17.96, 6.9, 8], rotation: [0, Math.PI / 2, 0], variant: 3 },
  { position: [17.96, 6.9, -8], rotation: [0, -Math.PI / 2, 0], variant: 4 },
  { position: [17.96, 6.9, 0], rotation: [0, -Math.PI / 2, 0], variant: 5 },
  { position: [17.96, 6.9, 8], rotation: [0, -Math.PI / 2, 0], variant: 6 },
  { position: [-6.9, 6.6, -13.96], rotation: [0, 0, 0], variant: 7 },
  { position: [6.9, 6.6, -13.96], rotation: [0, 0, 0], variant: 8 },
  { position: [-6.9, 6.6, 13.96], rotation: [0, Math.PI, 0], variant: 9 },
  { position: [6.9, 6.6, 13.96], rotation: [0, Math.PI, 0], variant: 10 },
];
const WINDOW_SIZE = [4.0, 3.28] as const;

const LAMP_SITES: Array<[number, number, number]> = [
  [-8, 9.8, -4],
  [8, 9.8, 4],
  [0, 9.8, -9],
  [0, 9.8, 8],
];

function SpawnMarker({ x, z, boss = false }: { x: number; z: number; boss?: boolean }) {
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const pulse = 0.72 + Math.sin(clock.elapsedTime * 3 + x) * 0.18;
    ring.current.scale.setScalar(boss ? pulse * 1.6 : pulse);
  });
  return (
    <mesh
      ref={ring}
      position={[x, 0.025, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow={false}
    >
      <ringGeometry args={[0.78, 1.05, 36]} />
      <meshBasicMaterial
        color={boss ? 0xff4b1a : 0xff3020}
        transparent
        opacity={0.5}
        blending={AdditiveBlending}
        depthWrite={false}
        side={DoubleSide}
      />
    </mesh>
  );
}

function HangingLamp({ position, model }: { position: [number, number, number]; model?: WorldPropAsset }) {
  const object = useMemo(() => (model ? model.template.clone(true) : null), [model]);
  return (
    <group position={position}>
      {object ? (
        <primitive object={object} />
      ) : (
        <>
          <mesh position={[0, 0.6, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 1.2, 6]} />
            <meshStandardMaterial color="#1c2024" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[0.48, 0.7, 0.28, 20, 1, true]} />
            <meshStandardMaterial color="#2e3439" roughness={0.6} metalness={0.5} side={DoubleSide} />
          </mesh>
        </>
      )}
      {/* 灯泡亮芯（模型内已有灯具本体，半径收小避免穿出灯罩） */}
      <mesh position={[0, model ? -1.0 : -0.11, 0]}>
        <sphereGeometry args={[model ? 0.1 : 0.22, 16, 10]} />
        <meshBasicMaterial color="#ffbe6a" toneMapped={false} />
      </mesh>
      <pointLight position={[0, model ? -1.02 : -0.25, 0]} color="#ffb35c" intensity={65} distance={20} decay={2} />
    </group>
  );
}

function FallbackForklift() {
  return (
    <group position={FORKLIFT_MODEL.position}>
      <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 1.5, 1]} />
        <meshStandardMaterial color="#6b542d" roughness={0.8} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.7, 0]} castShadow>
        <boxGeometry args={[1.4, 0.4, 0.8]} />
        <meshStandardMaterial color="#2d3338" roughness={0.5} metalness={0.5} />
      </mesh>
      {[-0.85, 0.85].map((x) => (
        <mesh key={x} position={[x, 0.4, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 0.7, 12]} />
          <meshStandardMaterial color="#16191c" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function StaticArena() {
  const materials = useArenaMaterials();
  const library = useModelLibrary();
  const lampAsset = library.world.lamp;
  const barrierAsset = library.world.barrier;
  const forkliftAsset = library.world.forklift;

  const floorGeometry = useMemo(() => worldPlaneGeometry(ARENA_FLOOR.width, ARENA_FLOOR.depth, 5.0), []);
  const ceilingGeometry = useMemo(() => worldBoxGeometry([37.4, 0.4, 29.2], 2.6), []);
  const dockPlateGeometry = useMemo(() => worldPlaneGeometry(6.2, 1.5, 1.4), []);
  const windowGeometry = useMemo(() => new PlaneGeometry(WINDOW_SIZE[0], WINDOW_SIZE[1]), []);

  return (
    <group>
      <ambientLight intensity={1.05} color="#9aa8b1" />
      <hemisphereLight args={["#93a7b3", "#342117", 1.9]} />
      <directionalLight
        position={[14, 20, 8]}
        intensity={3.4}
        color="#dee8ee"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-12, 10, -8]} intensity={1.15} color="#ffb16d" />

      <mesh geometry={floorGeometry} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={materials.floor} />

      <GroundStrip width={8} depth={1.1} position={[0, 0.014, 10.2]} material={materials.hazard} />
      <GroundStrip width={12} depth={0.28} position={[0, 0.014, -1.5]} material={materials.hazard} />
      <GroundStrip width={1.1} depth={4.5} position={[-11, 0.014, -3.2]} material={materials.hazard} />
      <GroundStrip width={1.1} depth={4.5} position={[11, 0.014, -3.2]} material={materials.hazard} />

      {/* 顶棚（波纹钢板）与横向钢梁 */}
      <mesh geometry={ceilingGeometry} position={[0, ARENA_FLOOR.height, 0]} material={materials.ceiling} receiveShadow />
      {[-8, 0, 8].map((x) => (
        <WorldBox key={x} size={[0.32, 0.32, 27]} tile={1.6} position={[x, 9.6, 0]} material={materials.pillar} />
      ))}

      {ARENA_WALLS.map((wall, index) => (
        <WorldBox
          key={`wall-${index}`}
          size={wall.size}
          tile={WALL_TILE}
          position={wall.position}
          material={materials.wall}
          castShadow
          receiveShadow
        />
      ))}

      {STATIC_BOXES.map((box) => {
        if (box.kind === "barrier" && barrierAsset) {
          return (
            <WorldModel
              key={box.id}
              asset={barrierAsset}
              position={[box.position[0], box.position[1] - box.size[1] / 2, box.position[2]]}
            />
          );
        }
        const { material, tile } = boxSurface(box, materials);
        return (
          <WorldBox
            key={box.id}
            size={box.size}
            tile={tile}
            position={box.position}
            material={material}
            castShadow
            receiveShadow
          />
        );
      })}

      {WINDOW_SITES.map((site, index) => (
        <mesh
          key={`window-${index}`}
          geometry={windowGeometry}
          position={site.position}
          rotation={site.rotation}
          material={materials.windows[(site.variant - 1) % materials.windows.length]}
        />
      ))}

      {/* Boss 出生点背景：装卸区卷帘门与门前花纹钢板坡道 */}
      <mesh position={[0, 3.7, -13.97]} material={materials.doorShutter} receiveShadow>
        <planeGeometry args={[6.2, 7.4]} />
      </mesh>
      <mesh
        geometry={dockPlateGeometry}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.013, -13.2]}
        material={materials.metalPlate}
        receiveShadow
      />

      {forkliftAsset ? (
        <WorldModel asset={forkliftAsset} position={FORKLIFT_MODEL.position} rotation={[0, FORKLIFT_MODEL.rotationY, 0]} />
      ) : (
        <FallbackForklift />
      )}

      {LAMP_SITES.map((position) => (
        <HangingLamp key={position.join(",")} position={position} model={lampAsset} />
      ))}

      {ENEMY_SPAWNS.map((spawn) => (
        <SpawnMarker key={`${spawn.x}-${spawn.z}`} x={spawn.x} z={spawn.z} />
      ))}
      <SpawnMarker x={BOSS_SPAWN.x} z={BOSS_SPAWN.z} boss />

      <Sparkles
        count={90}
        scale={[33, 8, 25]}
        position={[0, 4.2, 0]}
        size={1.25}
        speed={0.22}
        opacity={0.32}
        color="#c8d8dc"
        noise={[0.8, 1.2, 0.7]}
      />
    </group>
  );
}

function StaticColliders() {
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider
        args={[ARENA_FLOOR.width / 2, 0.25, ARENA_FLOOR.depth / 2]}
        position={[0, -0.25, 0]}
        collisionGroups={COLLISION_GROUPS.world}
        friction={0.9}
      />
      {ARENA_WALLS.map((wall, index) => (
        <CuboidCollider
          key={`wall-collider-${index}`}
          args={[wall.size[0] / 2, wall.size[1] / 2, wall.size[2] / 2]}
          position={wall.position}
          collisionGroups={COLLISION_GROUPS.world}
        />
      ))}
      {STATIC_BOXES.map((box) => (
        <CuboidCollider
          key={`box-collider-${box.id}`}
          args={[box.size[0] / 2, box.size[1] / 2, box.size[2] / 2]}
          position={box.position}
          collisionGroups={COLLISION_GROUPS.world}
        />
      ))}
      <CuboidCollider
        args={[
          (FORKLIFT_BLOCKER.maxX - FORKLIFT_BLOCKER.minX) / 2,
          FORKLIFT_MODEL.height / 2,
          (FORKLIFT_BLOCKER.maxZ - FORKLIFT_BLOCKER.minZ) / 2,
        ]}
        position={[
          (FORKLIFT_BLOCKER.minX + FORKLIFT_BLOCKER.maxX) / 2,
          FORKLIFT_MODEL.height / 2,
          (FORKLIFT_BLOCKER.minZ + FORKLIFT_BLOCKER.maxZ) / 2,
        ]}
        collisionGroups={COLLISION_GROUPS.world}
      />
    </RigidBody>
  );
}

function Props() {
  const materials = useArenaMaterials();
  return (
    <>
      {DYNAMIC_CRATES.map((crate) => (
        <RigidBody
          key={crate.id}
          type="dynamic"
          colliders="cuboid"
          position={crate.position}
          collisionGroups={COLLISION_GROUPS.prop}
          friction={0.75}
          restitution={0.05}
          linearDamping={0.4}
          angularDamping={0.7}
        >
          <RoundedBox args={crate.size} radius={0.055} smoothness={2} castShadow receiveShadow material={materials.crateWood} />
        </RigidBody>
      ))}
    </>
  );
}

export function Arena() {
  return (
    <>
      <StaticArena />
      <StaticColliders />
      <Props />
    </>
  );
}
