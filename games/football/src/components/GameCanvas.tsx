import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { CAMERA } from "../game/config";
import { Scene } from "./Scene";

export function GameCanvas() {
  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={[1, 1.75]}
      camera={{
        position: [0, CAMERA.height, CAMERA.back],
        fov: CAMERA.fov,
        near: 0.1,
        far: 220,
      }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      }}
      onCreated={({ gl }) => {
        gl.shadowMap.type = THREE.PCFShadowMap;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.04;
      }}
    >
      <Scene />
    </Canvas>
  );
}
