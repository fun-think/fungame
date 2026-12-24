import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { toWorld } from "../game/constants";
import { useGame } from "../game/store";

/** 食物:悬浮自转的发光果实 */
export function Food() {
  const food = useGame((s) => s.food);
  const spin = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const g = spin.current;
    if (!g) return;
    g.rotation.y = clock.elapsedTime * 1.4;
    g.position.y = 0.62 + Math.sin(clock.elapsedTime * 3) * 0.09;
  });

  return (
    <group position={[toWorld(food.x), 0, toWorld(food.z)]}>
      <group ref={spin} position={[0, 0.62, 0]}>
        <mesh castShadow>
          <icosahedronGeometry args={[0.34, 0]} />
          <meshStandardMaterial
            color="#ff5d73"
            emissive="#ff2d55"
            emissiveIntensity={0.8}
            roughness={0.25}
            metalness={0.15}
          />
        </mesh>
        <pointLight color="#ff5d73" intensity={5} distance={5} decay={2} />
      </group>
    </group>
  );
}
