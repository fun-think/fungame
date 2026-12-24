import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { engine } from "../game/engine.ts";
import { makeAsphaltTexture } from "../game/textures.ts";

const TRACK_LENGTH = 420;
const TRACK_CENTER_Z = -170;
const SLEEPER_COUNT = 90;
const SLEEPER_SPACING = 4;

export default function Track() {
  const asphalt = useMemo(() => makeAsphaltTexture(), []);

  const sleeperGeometry = useMemo(() => new THREE.BoxGeometry(8.6, 0.06, 0.42), []);
  const sleeperMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#1b2438", roughness: 0.8, metalness: 0.3 }),
    [],
  );
  const sleeperRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const mesh = sleeperRef.current;
    if (!mesh) return;
    const offset = engine.travel % SLEEPER_SPACING;
    for (let i = 0; i < SLEEPER_COUNT; i += 1) {
      dummy.position.set(0, 0.03, 14 - i * SLEEPER_SPACING + offset);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, TRACK_CENTER_Z]}>
        <planeGeometry args={[70, TRACK_LENGTH]} />
        <meshStandardMaterial map={asphalt} roughness={0.9} metalness={0.15} />
      </mesh>

      {[-1.2, 1.2].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.02, TRACK_CENTER_Z]}>
          <planeGeometry args={[0.07, TRACK_LENGTH]} />
          <meshBasicMaterial color="#1de6ff" toneMapped={false} />
        </mesh>
      ))}

      {[-4.15, 4.15].map((x) => (
        <mesh key={x} position={[x, 0.1, TRACK_CENTER_Z]}>
          <boxGeometry args={[0.16, 0.16, TRACK_LENGTH]} />
          <meshStandardMaterial
            color="#8492ad"
            metalness={0.95}
            roughness={0.25}
            emissive="#16324a"
            emissiveIntensity={0.7}
          />
        </mesh>
      ))}

      <instancedMesh
        ref={sleeperRef}
        args={[sleeperGeometry, sleeperMaterial, SLEEPER_COUNT]}
        frustumCulled={false}
      />

      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 8, 0.25, TRACK_CENTER_Z]}>
            <boxGeometry args={[7, 0.5, TRACK_LENGTH]} />
            <meshStandardMaterial color="#131a29" roughness={0.75} metalness={0.35} />
          </mesh>
          <mesh position={[side * 4.58, 0.52, TRACK_CENTER_Z]}>
            <boxGeometry args={[0.12, 0.06, TRACK_LENGTH]} />
            <meshBasicMaterial color={side > 0 ? "#ff3ea5" : "#22e6ff"} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
