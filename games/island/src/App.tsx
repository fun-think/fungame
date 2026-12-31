import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { choosePerk, debugSetLook, debugTeleport, getEngine, retryRun, setCanvas, setDifficulty, startRun, toMenu } from "./game/session";
import { useGameStore } from "./game/store";
import { input } from "./game/input";
import { useControls } from "./game/useControls";
import { useGamepad } from "./game/useGamepad";
import { DEBUG, LOW_QUALITY } from "./scene/layout";
import { GameScene } from "./scene/Scene";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";

export default function App() {
  useControls();
  useGamepad();

  // 调试 / QA 钩子（?debug=1）
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __island?: unknown };
    w.__island = {
      store: useGameStore,
      input,
      engine: () => getEngine(),
      start: (d?: "easy" | "veteran" | "maniac") => startRun(d),
      retry: () => retryRun(),
      menu: toMenu,
      look: debugSetLook,
      tp: debugTeleport,
      perk: (i: number) => {
        const o = useGameStore.getState().perkOptions;
        if (o?.[i]) choosePerk(o[i]);
      },
      difficulty: (d: "easy" | "veteran" | "maniac") => setDifficulty(d),
    };
  }, []);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={LOW_QUALITY ? [1, 1.25] : [1, 1.6]}
        gl={{ antialias: true, powerPreference: "high-performance", stencil: false, alpha: false }}
        camera={{ fov: 76, near: 0.08, far: 2400, position: [80, 34, 86] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.06;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          gl.domElement.style.touchAction = "none";
          setCanvas(gl.domElement);
        }}
      >
        <Suspense fallback={null}>
          <GameScene />
        </Suspense>
      </Canvas>
      <StartMenu />
      <Hud />
      <Overlays />
    </div>
  );
}
