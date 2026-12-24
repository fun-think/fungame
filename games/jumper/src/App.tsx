import { Canvas } from "@react-three/fiber";
import { ACESFilmicToneMapping } from "three";
import { GameScene } from "./components/GameScene";
import { InputController } from "./components/InputController";
import { Hud } from "./ui/Hud";
import { GameOverScreen, PerfectToast, StartScreen } from "./ui/Screens";

export default function App() {
  return (
    <main className="app">
      <div className="backdrop" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
      </div>

      <div className="canvas-wrap">
        <Canvas
          shadows="percentage"
          dpr={[1, 2]}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: "high-performance",
          }}
          camera={{
            position: [9.2, 10, 9.2],
            fov: 38,
            near: 0.1,
            far: 120,
          }}
          onCreated={({ gl, scene }) => {
            gl.toneMapping = ACESFilmicToneMapping;
            gl.toneMappingExposure = 0.98;
            gl.setClearColor(0x000000, 0);
            if (import.meta.env.DEV) {
              (
                window as Window & { __jumperScene?: unknown }
              ).__jumperScene = scene;
              (window as Window & { __jumperGl?: unknown }).__jumperGl = gl;
            }
          }}
        >
          <GameScene />
        </Canvas>
      </div>

      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <InputController />
      <Hud />
      <StartScreen />
      <GameOverScreen />
      <PerfectToast />
    </main>
  );
}
