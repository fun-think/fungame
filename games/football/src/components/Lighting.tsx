import { useRef } from "react";
import * as THREE from "three";

export function Lighting() {
  const key = useRef<THREE.DirectionalLight>(null);

  return (
    <>
      <hemisphereLight args={["#8adfff", "#04060b", 0.55]} />
      <ambientLight intensity={0.18} color="#b9e8ff" />
      <directionalLight
        ref={key}
        position={[9, 24, 7]}
        intensity={2.15}
        color="#eafff9"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-14, 10, -12]} intensity={0.5} color="#4fa8ff" />
      <pointLight position={[-12, 6, 9]} intensity={18} distance={24} decay={2} color="#22d3ee" />
      <pointLight position={[12, 6, -9]} intensity={18} distance={24} decay={2} color="#fb3b64" />
      <spotLight
        position={[0, 15, 14]}
        angle={0.7}
        penumbra={0.8}
        intensity={45}
        distance={40}
        decay={2}
        color="#cfefff"
      />
    </>
  );
}
