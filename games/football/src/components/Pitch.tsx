import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PITCH } from "../game/config";
import { createPitchTexture } from "../game/textures";

export function Pitch() {
  const texture = useMemo(() => createPitchTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group>
      {/* dark asphalt / concourse surround */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.035, 0]} receiveShadow>
        <planeGeometry args={[74, 60]} />
        <meshStandardMaterial color="#070a11" roughness={0.92} metalness={0.15} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.018, 0]}>
        <ringGeometry args={[16.7, 18.9, 64]} />
        <meshBasicMaterial color="#0b1524" transparent opacity={0.8} />
      </mesh>

      {/* turf */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, 0]} receiveShadow>
        <planeGeometry args={[PITCH.halfLength * 2, PITCH.halfWidth * 2]} />
        <meshStandardMaterial
          map={texture}
          roughness={0.82}
          metalness={0.02}
          color="#ffffff"
        />
      </mesh>

      {/* glowing touchline rails */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.011, 0]}>
        <ringGeometry args={[15.6, 15.66, 96]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.06} />
      </mesh>

      {/* center circle pulse */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]}>
        <ringGeometry args={[PITCH.centerCircle - 0.035, PITCH.centerCircle + 0.035, 64]} />
        <meshBasicMaterial
          color="#6ff7ff"
          transparent
          opacity={0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.013, 0]}>
        <circleGeometry args={[0.18, 24]} />
        <meshBasicMaterial color="#d9fff2" transparent opacity={0.45} />
      </mesh>
    </group>
  );
}
