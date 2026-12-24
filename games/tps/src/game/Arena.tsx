import { useEffect, useRef } from "react";
import { Edges, Grid } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { ARENA_HALF, obstacles, type Obstacle } from "./arenaData";
import { combat } from "./combat";

const WALL_HEIGHT = 3.2;
const WALL_THICKNESS = 1;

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
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[ARENA_HALF * 2 + 4, ARENA_HALF * 2 + 4]} />
          <meshStandardMaterial color="#080d15" metalness={0.65} roughness={0.55} />
        </mesh>

        <Grid
          position={[0, 0.02, 0]}
          args={[ARENA_HALF * 2, ARENA_HALF * 2]}
          cellSize={2}
          cellThickness={0.6}
          cellColor="#12354a"
          sectionSize={8}
          sectionThickness={1}
          sectionColor="#2b9bc4"
          fadeDistance={70}
          fadeStrength={1.4}
          infiniteGrid={false}
        />

        <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]}>
          <ringGeometry args={[10.4, 10.7, 96]} />
          <meshBasicMaterial color="#2fe4ff" transparent opacity={0.25} toneMapped={false} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]}>
          <ringGeometry args={[16.4, 16.55, 96]} />
          <meshBasicMaterial color="#ff3d7f" transparent opacity={0.16} toneMapped={false} />
        </mesh>

        <Wall position={[0, WALL_HEIGHT / 2, -ARENA_HALF]} size={[ARENA_HALF * 2 + WALL_THICKNESS, WALL_HEIGHT, WALL_THICKNESS]} accent="#35d6ff" />
        <Wall position={[0, WALL_HEIGHT / 2, ARENA_HALF]} size={[ARENA_HALF * 2 + WALL_THICKNESS, WALL_HEIGHT, WALL_THICKNESS]} accent="#35d6ff" />
        <Wall position={[-ARENA_HALF, WALL_HEIGHT / 2, 0]} size={[WALL_THICKNESS, WALL_HEIGHT, ARENA_HALF * 2 + WALL_THICKNESS]} accent="#ff3d7f" />
        <Wall position={[ARENA_HALF, WALL_HEIGHT / 2, 0]} size={[WALL_THICKNESS, WALL_HEIGHT, ARENA_HALF * 2 + WALL_THICKNESS]} accent="#ff3d7f" />

        {obstacles.map((obstacle) => (
          <ObstacleMesh key={obstacle.id} obstacle={obstacle} />
        ))}
      </group>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[ARENA_HALF + 2, 0.5, ARENA_HALF + 2]} position={[0, -0.5, 0]} />
        <CuboidCollider args={[ARENA_HALF + 1, WALL_HEIGHT / 2, WALL_THICKNESS / 2]} position={[0, WALL_HEIGHT / 2, -ARENA_HALF]} />
        <CuboidCollider args={[ARENA_HALF + 1, WALL_HEIGHT / 2, WALL_THICKNESS / 2]} position={[0, WALL_HEIGHT / 2, ARENA_HALF]} />
        <CuboidCollider args={[WALL_THICKNESS / 2, WALL_HEIGHT / 2, ARENA_HALF + 1]} position={[-ARENA_HALF, WALL_HEIGHT / 2, 0]} />
        <CuboidCollider args={[WALL_THICKNESS / 2, WALL_HEIGHT / 2, ARENA_HALF + 1]} position={[ARENA_HALF, WALL_HEIGHT / 2, 0]} />
        {obstacles.map((obstacle) => (
          <CuboidCollider
            key={obstacle.id}
            args={[obstacle.w / 2, obstacle.h / 2, obstacle.d / 2]}
            position={[obstacle.x, obstacle.h / 2, obstacle.z]}
          />
        ))}
      </RigidBody>
    </>
  );
}

function Wall({ position, size, accent }: { position: [number, number, number]; size: [number, number, number]; accent: string }) {
  const isAlongX = size[0] > size[2];
  return (
    <group position={position}>
      <mesh receiveShadow castShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color="#0b1420" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, size[1] / 2 - 0.18, 0]}>
        <boxGeometry args={[isAlongX ? size[0] * 0.98 : 0.14, 0.09, isAlongX ? 0.14 : size[2] * 0.98]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[isAlongX ? size[0] * 0.99 : 0.06, 0.12, isAlongX ? 0.06 : size[2] * 0.99]} />
        <meshBasicMaterial color={accent} transparent opacity={0.5} toneMapped={false} />
      </mesh>
    </group>
  );
}

function ObstacleMesh({ obstacle }: { obstacle: Obstacle }) {
  const { x, z, w, d, h, accent, kind } = obstacle;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#121b27" metalness={0.75} roughness={0.32} />
        <Edges color={accent} threshold={20} />
      </mesh>
      <mesh position={[0, h + 0.012, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w * 0.86, d * 0.86]} />
        <meshBasicMaterial color={accent} transparent opacity={0.3} toneMapped={false} />
      </mesh>
      {kind === "pillar" && (
        <mesh position={[0, h - 0.5, 0]}>
          <boxGeometry args={[w * 0.55, 0.12, d * 0.55]} />
          <meshBasicMaterial color={accent} toneMapped={false} />
        </mesh>
      )}
      <mesh position={[0, 0.04, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w + 1.1, d + 1.1]} />
        <meshBasicMaterial color={accent} transparent opacity={0.05} toneMapped={false} />
      </mesh>
    </group>
  );
}
