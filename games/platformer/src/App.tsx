import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { GameWorld } from "./scene/World";
import { HUD } from "./ui/HUD";
import { Overlays } from "./ui/Overlays";
import { useGameStore } from "./game/store";

export default function App() {
  const runId = useGameStore((s) => s.runId);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 55, near: 0.1, far: 320, position: [0, 7, 15] }}
      >
        <Suspense fallback={null}>
          <GameWorld key={runId} />
        </Suspense>
      </Canvas>
      <HUD />
      <Overlays />
    </div>
  );
}
