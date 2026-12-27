import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getPickups, subscribePickups, type PickupData } from "./pickups";

export function PickupRenderer() {
  const [, setTick] = useState(0);

  useEffect(() => subscribePickups(() => setTick((tick) => tick + 1)), []);

  return (
    <group userData={{ camExcludeCollision: true }}>
      {getPickups().map((pickup) => (
        <PickupMesh key={pickup.id} pickup={pickup} />
      ))}
    </group>
  );
}

function PickupMesh({ pickup }: { pickup: PickupData }) {
  const group = useRef<THREE.Group>(null);
  const color = pickup.kind === "health" ? "#5dff9e" : "#38e8ff";

  useFrame((state, delta) => {
    if (!group.current) return;
    group.current.rotation.y += delta * 1.8;
    group.current.position.y = pickup.pos.y + Math.sin(state.clock.elapsedTime * 2.6) * 0.08;
  });

  return (
    <group ref={group} position={pickup.pos}>
      <mesh castShadow>
        <boxGeometry args={[0.26, 0.26, 0.26]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={1.6}
          metalness={0.3}
          roughness={0.35}
        />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <ringGeometry args={[0.3, 0.36, 20]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
