import { Canvas } from "@react-three/fiber";
import Scene from "./components/Scene.tsx";
import Hud from "./components/Hud.tsx";
import Overlay from "./components/Overlay.tsx";
import { useControls } from "./game/useControls.ts";

export default function App() {
  useControls();

  return (
    <div className="app">
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ position: [0, 4.6, 8.4], fov: 62, near: 0.1, far: 240 }}
      >
        <Scene />
      </Canvas>
      <Hud />
      <Overlay />
    </div>
  );
}
