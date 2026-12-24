import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { PICKUPS, type InteractableDef } from "../game/level";
import { useGameStore } from "../game/store";

function Pickup({ def, phase }: { def: InteractableDef; phase: number }) {
  const group = useRef<THREE.Group>(null);
  const isFuse = def.kind === "fuse";

  useFrame((state, delta) => {
    if (!group.current) return;
    const t = state.clock.elapsedTime;
    group.current.position.y = def.pos[1] + Math.sin(t * 1.7 + phase) * 0.05;
    group.current.rotation.y += delta * 0.9;
  });

  return (
    <group ref={group} position={def.pos}>
      {isFuse ? (
        <>
          <mesh castShadow>
            <cylinderGeometry args={[0.055, 0.055, 0.22, 12]} />
            <meshStandardMaterial
              color="#6b4a16"
              emissive="#ff9f2e"
              emissiveIntensity={1.6}
              metalness={0.6}
              roughness={0.45}
              toneMapped={false}
            />
          </mesh>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.09, 0.012, 8, 20]} />
            <meshStandardMaterial
              color="#3a2c14"
              emissive="#ffb347"
              emissiveIntensity={2.2}
              metalness={0.8}
              roughness={0.3}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0.16, 0]} scale={[0.07, 0.02, 0.07]}>
            <sphereGeometry args={[1, 8, 8]} />
            <meshStandardMaterial
              color="#ffd08a"
              emissive="#ffb347"
              emissiveIntensity={2.4}
              toneMapped={false}
            />
          </mesh>
          <pointLight color="#ffb347" intensity={1.6} distance={2.6} decay={2} />
        </>
      ) : (
        <>
          <mesh castShadow>
            <cylinderGeometry args={[0.045, 0.045, 0.17, 12]} />
            <meshStandardMaterial color="#1c2a22" metalness={0.7} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.088, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.02, 8]} />
            <meshStandardMaterial color="#b9c4bd" metalness={0.9} roughness={0.3} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.048, 0.048, 0.035, 12]} />
            <meshStandardMaterial
              color="#3dff9a"
              emissive="#2bff86"
              emissiveIntensity={2}
              toneMapped={false}
            />
          </mesh>
          <pointLight color="#4dffa2" intensity={1.1} distance={2.2} decay={2} />
        </>
      )}
    </group>
  );
}

export default function Pickups() {
  const taken = useGameStore((state) => state.taken);

  return (
    <group>
      {PICKUPS.map((def, index) => {
        if (taken.includes(def.id)) return null;
        return <Pickup key={def.id} def={def} phase={index * 1.7} />;
      })}
    </group>
  );
}
