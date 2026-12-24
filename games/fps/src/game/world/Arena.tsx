import { RoundedBox, Sparkles } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, DoubleSide, Mesh, MeshStandardMaterial } from "three";
import { COLLISION_GROUPS } from "../physics/collisionGroups";
import {
  ARENA_FLOOR,
  ARENA_WALLS,
  BOSS_SPAWN,
  DYNAMIC_CRATES,
  ENEMY_SPAWNS,
  FORKLIFT_BLOCKER,
  STATIC_BOXES,
} from "./arenaLayout";
import { createConcreteTexture, createHazardTexture, createMetalTexture } from "./textures";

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

function HangingLamp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 1.2, 6]} />
        <meshStandardMaterial color="#1c2024" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <cylinderGeometry args={[0.48, 0.7, 0.28, 20, 1, true]} />
        <meshStandardMaterial color="#2e3439" roughness={0.6} metalness={0.5} side={DoubleSide} />
      </mesh>
      <mesh position={[0, -0.11, 0]}>
        <sphereGeometry args={[0.22, 16, 10]} />
        <meshBasicMaterial color="#ffbe6a" />
      </mesh>
      <pointLight position={[0, -0.25, 0]} color="#ffb35c" intensity={65} distance={20} decay={2} />
    </group>
  );
}

function StaticArena() {
  const concrete = useMemo(() => createConcreteTexture(), []);
  const metal = useMemo(() => createMetalTexture(), []);
  const hazard = useMemo(() => createHazardTexture(), []);
  const containerMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        map: metal,
        color: "#aab5bd",
        roughness: 0.72,
        metalness: 0.3,
      }),
    [metal],
  );
  const containerWarmMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        map: metal,
        color: "#b79a72",
        roughness: 0.78,
        metalness: 0.24,
      }),
    [metal],
  );
  const pillarMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#31373d",
        roughness: 0.5,
        metalness: 0.55,
      }),
    [],
  );
  const hazardMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        map: hazard,
        color: "#a98a3a",
        roughness: 0.85,
        metalness: 0.1,
      }),
    [hazard],
  );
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

      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[ARENA_FLOOR.width, ARENA_FLOOR.depth]} />
        <meshStandardMaterial map={concrete} color="#c2c4c1" roughness={0.97} metalness={0.02} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 10.2]}>
        <planeGeometry args={[8, 1.1]} />
        <primitive object={hazardMaterial} attach="material" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -1.5]}>
        <planeGeometry args={[12, 0.28]} />
        <primitive object={hazardMaterial} attach="material" />
      </mesh>

      <mesh receiveShadow position={[0, ARENA_FLOOR.height, 0]}>
        <boxGeometry args={[37.4, 0.4, 29.2]} />
        <meshStandardMaterial color="#1c2125" roughness={0.9} metalness={0.2} />
      </mesh>

      {[ -8, 0, 8 ].map((x) => (
        <mesh key={x} position={[x, 9.6, 0]}>
          <boxGeometry args={[0.32, 0.32, 27]} />
          <meshStandardMaterial color="#262c31" roughness={0.55} metalness={0.6} />
        </mesh>
      ))}

      {ARENA_WALLS.map((wall, index) => (
        <mesh key={`wall-${index}`} position={wall.position} receiveShadow castShadow>
          <boxGeometry args={wall.size} />
          <meshStandardMaterial map={metal} color="#78838b" roughness={0.82} metalness={0.24} />
        </mesh>
      ))}

      {STATIC_BOXES.map((box, index) => (
        <mesh key={box.id} position={box.position} castShadow receiveShadow>
          <boxGeometry args={box.size} />
          <primitive
            object={
              box.kind === "pillar"
                ? pillarMaterial
                : box.kind === "container" && index % 2 === 1
                  ? containerWarmMaterial
                  : containerMaterial
            }
            attach="material"
          />
        </mesh>
      ))}

      {[0, 1].map((lane) => (
        <group key={lane} position={[lane === 0 ? -11 : 11, 0, 0]}>
          <mesh position={[0, 0.012, -3.2]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.1, 4.5]} />
            <primitive object={hazardMaterial} attach="material" />
          </mesh>
        </group>
      ))}

      <group>
        <mesh position={[-3.3, 0.75, 6.8]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 1.5, 1]} />
          <meshStandardMaterial color="#6b542d" roughness={0.8} metalness={0.2} />
        </mesh>
        <mesh position={[-3.3, 1.7, 6.8]} castShadow>
          <boxGeometry args={[1.4, 0.4, 0.8]} />
          <meshStandardMaterial color="#2d3338" roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh position={[-4.15, 0.4, 6.8]}>
          <cylinderGeometry args={[0.32, 0.32, 0.7, 12]} />
          <meshStandardMaterial color="#16191c" roughness={0.9} />
        </mesh>
        <mesh position={[-2.45, 0.4, 6.8]}>
          <cylinderGeometry args={[0.32, 0.32, 0.7, 12]} />
          <meshStandardMaterial color="#16191c" roughness={0.9} />
        </mesh>
      </group>

      {ENEMY_SPAWNS.map((spawn) => (
        <SpawnMarker key={`${spawn.x}-${spawn.z}`} x={spawn.x} z={spawn.z} />
      ))}
      <SpawnMarker x={BOSS_SPAWN.x} z={BOSS_SPAWN.z} boss />

      <mesh position={[0, 5.2, -13.95]}>
        <planeGeometry args={[5.6, 4.4]} />
        <meshBasicMaterial color="#2b1f19" />
      </mesh>
      <mesh position={[0, 5.2, -13.93]}>
        <boxGeometry args={[4.4, 0.16, 0.08]} />
        <meshBasicMaterial color="#ff4b1a" />
      </mesh>
      {[-1.8, 1.8].map((x) => (
        <mesh key={x} position={[x, 3.3, -13.9]}>
          <boxGeometry args={[0.12, 3.2, 0.12]} />
          <meshBasicMaterial color="#ff4b1a" />
        </mesh>
      ))}

      <HangingLamp position={[-9, 7.8, -4]} />
      <HangingLamp position={[9, 7.8, 4]} />
      <HangingLamp position={[0, 8.1, -9]} />
      <HangingLamp position={[0, 8.1, 8]} />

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
          0.85,
          (FORKLIFT_BLOCKER.maxZ - FORKLIFT_BLOCKER.minZ) / 2,
        ]}
        position={[
          (FORKLIFT_BLOCKER.minX + FORKLIFT_BLOCKER.maxX) / 2,
          0.85,
          (FORKLIFT_BLOCKER.minZ + FORKLIFT_BLOCKER.maxZ) / 2,
        ]}
        collisionGroups={COLLISION_GROUPS.world}
      />
    </RigidBody>
  );
}

function Props() {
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
          <RoundedBox args={crate.size} radius={0.055} smoothness={2} castShadow receiveShadow>
            <meshStandardMaterial color={crate.color} roughness={0.86} metalness={0.08} />
          </RoundedBox>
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
