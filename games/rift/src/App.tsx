import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import * as THREE from "three";
import { useDebug } from "./game/debug";
import { setCanvas } from "./game/session";
import { useGameStore } from "./game/store";
import { useControls } from "./game/useControls";
import { useGamepad } from "./game/useGamepad";
import { GameScene } from "./scene/GameScene";
import { LOW_QUALITY, POST_ENABLED } from "./scene/layout";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const hurtId = useGameStore((s) => s.hurtId);
  const transitionId = useGameStore((s) => s.transitionId);
  const lowHp = useGameStore((s) => s.hp > 0 && s.hp / s.maxHp <= 0.3);
  useControls();
  useGamepad();
  useDebug();

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={LOW_QUALITY ? [1, 1.25] : [1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 74, near: 0.05, far: 120, position: [0, 1.62, 8.8] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          setCanvas(gl.domElement);
        }}
      >
        <Suspense fallback={null}>
          <GameScene />
        </Suspense>
      </Canvas>

      {phase === "menu" ? <StartMenu /> : null}
      <Hud />
      <Overlays />
      {phase !== "menu" && transitionId > 0 ? <div key={transitionId} className="room-fade" aria-hidden="true" /> : null}
      {phase === "playing" && hurtId > 0 ? <div key={hurtId} className="hurt-flash" aria-hidden="true" /> : null}
      {phase === "playing" && lowHp ? <div className="low-hp" aria-hidden="true" /> : null}
      {phase === "playing" && POST_ENABLED ? <div className="vignette-edge" aria-hidden="true" /> : null}
    </div>
  );
}
