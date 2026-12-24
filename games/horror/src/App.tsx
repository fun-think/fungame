import { Suspense } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { useGameStore } from "./game/store";
import HUD from "./components/HUD";
import Scene from "./components/Scene";

export default function App() {
  const runId = useGameStore((state) => state.runId);

  return (
    <div className="game">
      <Canvas
        shadows
        dpr={[1, 1.6]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 72, near: 0.05, far: 60 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        <Suspense fallback={null}>
          <Scene key={runId} />
        </Suspense>
      </Canvas>
      <HUD />
    </div>
  );
}
