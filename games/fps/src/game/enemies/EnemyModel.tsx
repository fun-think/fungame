import type { Material } from "three";
import type { Group } from "three";
import type { EnemyKind } from "../types";

export interface EnemyPoseRefs {
  leftArm: { current: Group | null };
  rightArm: { current: Group | null };
  leftLeg: { current: Group | null };
  rightLeg: { current: Group | null };
  gun: { current: Group | null };
}

interface EnemyModelProps {
  kind: EnemyKind;
  bodyMaterial: Material;
  darkMaterial: Material;
  accentMaterial: Material;
  pose: EnemyPoseRefs;
}

function Leg({
  pivot,
  material,
  width,
  length,
  refTarget,
}: {
  pivot: [number, number, number];
  material: Material;
  width: number;
  length: number;
  refTarget: { current: Group | null };
}) {
  return (
    <group ref={refTarget} position={pivot}>
      <mesh position={[0, -length / 2, 0]} material={material} castShadow receiveShadow>
        <boxGeometry args={[width, length, width]} />
      </mesh>
    </group>
  );
}

function Arm({
  pivot,
  material,
  width,
  length,
  refTarget,
}: {
  pivot: [number, number, number];
  material: Material;
  width: number;
  length: number;
  refTarget: { current: Group | null };
}) {
  return (
    <group ref={refTarget} position={pivot}>
      <mesh position={[0, -length / 2, 0]} material={material} castShadow>
        <boxGeometry args={[width, length, width]} />
      </mesh>
    </group>
  );
}

export function EnemyModel({ kind, bodyMaterial, darkMaterial, accentMaterial, pose }: EnemyModelProps) {
  if (kind === "runner") {
    return (
      <group rotation={[0.12, 0, 0]}>
        <Leg pivot={[-0.14, 0.72, 0]} material={bodyMaterial} width={0.16} length={0.72} refTarget={pose.leftLeg} />
        <Leg pivot={[0.14, 0.72, 0]} material={bodyMaterial} width={0.16} length={0.72} refTarget={pose.rightLeg} />
        <mesh position={[0, 1.02, 0]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.42, 0.62, 0.3]} />
        </mesh>
        <mesh position={[0, 1.04, 0.17]} material={darkMaterial} castShadow>
          <boxGeometry args={[0.3, 0.32, 0.08]} />
        </mesh>
        <mesh position={[0, 1.42, 0.03]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.3, 0.28, 0.28]} />
        </mesh>
        <mesh position={[0, 1.43, 0.19]} material={accentMaterial}>
          <boxGeometry args={[0.22, 0.06, 0.03]} />
        </mesh>
        <Arm pivot={[-0.3, 1.25, 0.03]} material={bodyMaterial} width={0.13} length={0.72} refTarget={pose.leftArm} />
        <Arm pivot={[0.3, 1.25, 0.03]} material={bodyMaterial} width={0.13} length={0.72} refTarget={pose.rightArm} />
        <mesh position={[-0.31, 0.7, 0.05]} rotation={[0, 0, 0.12]} material={darkMaterial}>
          <boxGeometry args={[0.08, 0.5, 0.06]} />
        </mesh>
        <mesh position={[0.31, 0.7, 0.05]} rotation={[0, 0, -0.12]} material={darkMaterial}>
          <boxGeometry args={[0.08, 0.5, 0.06]} />
        </mesh>
      </group>
    );
  }

  if (kind === "marksman") {
    return (
      <group>
        <Leg pivot={[-0.2, 0.9, 0]} material={bodyMaterial} width={0.22} length={0.9} refTarget={pose.leftLeg} />
        <Leg pivot={[0.2, 0.9, 0]} material={bodyMaterial} width={0.22} length={0.9} refTarget={pose.rightLeg} />
        <mesh position={[0, 1.3, 0]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.58, 0.72, 0.38]} />
        </mesh>
        <mesh position={[0, 1.32, 0.21]} material={darkMaterial}>
          <boxGeometry args={[0.4, 0.42, 0.08]} />
        </mesh>
        <mesh position={[0, 1.74, 0.02]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.34, 0.32, 0.32]} />
        </mesh>
        <mesh position={[0, 1.75, 0.18]} material={accentMaterial}>
          <boxGeometry args={[0.24, 0.055, 0.025]} />
        </mesh>
        <mesh position={[-0.34, 1.6, -0.12]} material={darkMaterial}>
          <boxGeometry args={[0.18, 0.5, 0.2]} />
        </mesh>
        <Arm pivot={[-0.38, 1.52, 0.02]} material={bodyMaterial} width={0.16} length={0.65} refTarget={pose.leftArm} />
        <Arm pivot={[0.36, 1.5, 0.02]} material={bodyMaterial} width={0.16} length={0.62} refTarget={pose.rightArm} />
        <group ref={pose.gun} position={[0.2, 1.28, 0.48]} rotation={[-0.02, 0.04, 0]}>
          <mesh material={darkMaterial} castShadow>
            <boxGeometry args={[0.13, 0.18, 0.9]} />
          </mesh>
          <mesh position={[0, 0.02, 0.62]} rotation={[Math.PI / 2, 0, 0]} material={darkMaterial}>
            <cylinderGeometry args={[0.035, 0.045, 0.55, 8]} />
          </mesh>
          <mesh position={[0, 0.13, 0.16]} material={accentMaterial}>
            <boxGeometry args={[0.035, 0.05, 0.035]} />
          </mesh>
        </group>
      </group>
    );
  }

  return (
    <group>
      <Leg pivot={[-0.2, 0.86, 0]} material={bodyMaterial} width={0.27} length={0.86} refTarget={pose.leftLeg} />
      <Leg pivot={[0.2, 0.86, 0]} material={bodyMaterial} width={0.27} length={0.86} refTarget={pose.rightLeg} />
      <mesh position={[0, 1.22, 0]} material={bodyMaterial} castShadow receiveShadow>
        <boxGeometry args={[0.78, 0.72, 0.46]} />
      </mesh>
      <mesh position={[0, 1.23, 0.25]} material={darkMaterial} castShadow>
        <boxGeometry args={[0.56, 0.44, 0.08]} />
      </mesh>
      <mesh position={[-0.43, 1.46, 0]} material={darkMaterial} castShadow>
        <boxGeometry args={[0.22, 0.26, 0.34]} />
      </mesh>
      <mesh position={[0.43, 1.46, 0]} material={darkMaterial} castShadow>
        <boxGeometry args={[0.22, 0.26, 0.34]} />
      </mesh>
      <mesh position={[0, 1.66, 0.03]} material={bodyMaterial} castShadow>
        <boxGeometry args={[0.38, 0.32, 0.34]} />
      </mesh>
      <mesh position={[0, 1.67, 0.21]} material={accentMaterial}>
        <boxGeometry args={[0.26, 0.075, 0.03]} />
      </mesh>
      <Arm pivot={[-0.5, 1.46, 0]} material={bodyMaterial} width={0.22} length={0.7} refTarget={pose.leftArm} />
      <Arm pivot={[0.5, 1.46, 0]} material={bodyMaterial} width={0.22} length={0.7} refTarget={pose.rightArm} />
      <mesh position={[-0.5, 1.1, 0.2]} material={darkMaterial}>
        <boxGeometry args={[0.14, 0.14, 0.42]} />
      </mesh>
      <mesh position={[0.5, 1.1, 0.2]} material={darkMaterial}>
        <boxGeometry args={[0.14, 0.14, 0.42]} />
      </mesh>
    </group>
  );
}
