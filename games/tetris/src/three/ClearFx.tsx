import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BOARD_H, BOARD_W } from "../game/pieces";
import type { ClearEffect } from "../game/engine";

const HALF_H = (BOARD_H - 1) / 2;
const LIFE = 1.05;
const SPARK_COUNT = 120;

function Sparks() {
  const points = useRef<THREE.Points>(null);
  const age = useRef(0);

  const { positions, colors, velocities } = useMemo(() => {
    const positions = new Float32Array(SPARK_COUNT * 3);
    const colors = new Float32Array(SPARK_COUNT * 3);
    const velocities = new Float32Array(SPARK_COUNT * 3);
    const color = new THREE.Color();
    for (let i = 0; i < SPARK_COUNT; i++) {
      const i3 = i * 3;
      const x = (Math.random() - 0.5) * BOARD_W;
      positions[i3] = x;
      positions[i3 + 1] = (Math.random() - 0.5) * 0.6;
      positions[i3 + 2] = (Math.random() - 0.5) * 0.9;
      const dir = x >= 0 ? 1 : -1;
      velocities[i3] = dir * (0.8 + Math.random() * 6.5);
      velocities[i3 + 1] = 0.5 + Math.random() * 6;
      velocities[i3 + 2] = (Math.random() - 0.5) * 4;
      color.setHSL(0.48 + Math.random() * 0.22, 1, 0.62);
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
    }
    return { positions, colors, velocities };
  }, []);

  useFrame((_, dt) => {
    const mesh = points.current;
    if (!mesh) return;
    age.current += dt;
    const attribute = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    for (let i = 0; i < array.length; i += 3) {
      velocities[i + 1] -= 12 * dt;
      array[i] += velocities[i] * dt;
      array[i + 1] += velocities[i + 1] * dt;
      array[i + 2] += velocities[i + 2] * dt;
    }
    attribute.needsUpdate = true;
    const material = mesh.material as THREE.PointsMaterial;
    material.opacity = Math.max(0, 1 - age.current / LIFE);
    material.size = 0.24 * Math.max(0.2, 1 - age.current * 0.7);
  });

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.24}
        vertexColors
        transparent
        opacity={1}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
        toneMapped={false}
      />
    </points>
  );
}

function RowBurst({ row, born }: { row: number; born: number }) {
  const bar = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const progress = Math.min(1, (Date.now() - born) / (LIFE * 1000));
    if (bar.current) {
      const material = bar.current.material as THREE.MeshBasicMaterial;
      material.opacity = Math.max(0, 1 - progress * 3);
      bar.current.scale.x = 1 + progress * 0.4;
      bar.current.scale.y = 1 + progress * 0.7;
    }
  });

  return (
    <group position={[0, HALF_H - row, 0.2]}>
      <Sparks />
      <mesh ref={bar}>
        <planeGeometry args={[BOARD_W, 0.95]} />
        <meshBasicMaterial
          color="#eaffff"
          transparent
          opacity={1}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export default function ClearFx({ rows, born }: ClearEffect) {
  return (
    <group>
      {rows.map((row) => (
        <RowBurst key={row} row={row} born={born} />
      ))}
    </group>
  );
}
