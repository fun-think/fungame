import { useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import {
  RIVER_DEPTH,
  RIVER_HALF,
  RIVER_X,
  START,
  TRACK_WIDTH,
  WATER_HALF,
  WATER_Y,
  WALL_BLOCKS,
  createAsphaltTexture,
  createCheckerTexture,
  createRoadGeometry,
  createStripeTexture,
  createWallGeometry,
} from "../game/track";

/** 隐形地面板在河道处的切口（比河槽略窄，两侧各留 0.4m 重叠防止卡车） */
const GROUND_INNER = RIVER_HALF - 0.4;
const GROUND_HALF = (600 - GROUND_INNER) / 2;
const GROUND_OFFSET = GROUND_INNER + GROUND_HALF;

export default function Track() {
  const roadGeometry = useMemo(() => createRoadGeometry(), []);
  const wallLeft = useMemo(() => createWallGeometry(1), []);
  const wallRight = useMemo(() => createWallGeometry(-1), []);
  const asphalt = useMemo(() => createAsphaltTexture(), []);
  const stripe = useMemo(() => createStripeTexture(), []);
  const checker = useMemo(() => createCheckerTexture(), []);

  return (
    <group>
      <mesh geometry={roadGeometry} receiveShadow>
        <meshStandardMaterial map={asphalt} roughness={0.92} metalness={0.04} />
      </mesh>

      <mesh geometry={wallLeft} castShadow receiveShadow>
        <meshStandardMaterial map={stripe} side={THREE.DoubleSide} roughness={0.55} metalness={0.08} />
      </mesh>
      <mesh geometry={wallRight} castShadow receiveShadow>
        <meshStandardMaterial map={stripe} side={THREE.DoubleSide} roughness={0.55} metalness={0.08} />
      </mesh>

      <group position={[START.p.x, 0.04, START.p.z]} rotation={[0, START.angle, 0]}>
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[TRACK_WIDTH, 3.4]} />
          <meshStandardMaterial map={checker} roughness={0.7} />
        </mesh>
      </group>

      <mesh rotation-x={-Math.PI / 2} position={[RIVER_X, WATER_Y, 0]}>
        <planeGeometry args={[WATER_HALF * 2, 2400]} />
        <meshStandardMaterial
          color="#2f6f8f"
          transparent
          opacity={0.82}
          roughness={0.12}
          metalness={0.3}
        />
      </mesh>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[GROUND_HALF, 1, 600]} position={[-GROUND_OFFSET, -1, 0]} friction={0} />
        <CuboidCollider args={[GROUND_HALF, 1, 600]} position={[GROUND_OFFSET, -1, 0]} friction={0} />
        <CuboidCollider args={[RIVER_HALF - 0.4, 1, 1200]} position={[0, -RIVER_DEPTH - 1, 0]} friction={0} />
        {WALL_BLOCKS.map((block, index) => (
          <CuboidCollider
            key={index}
            args={block.half}
            position={block.pos}
            rotation={[0, block.rotY, 0]}
            restitution={0.1}
            friction={0.1}
          />
        ))}
      </RigidBody>
    </group>
  );
}
