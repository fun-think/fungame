import { Canvas } from "@react-three/fiber";
import HUD from "./components/HUD.tsx";
import StartMenu from "./components/StartMenu.tsx";
import Scene, { CAMERA_Y } from "./three/Scene.tsx";

export default function App() {
  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, CAMERA_Y, 0], fov: 50, near: 0.02, far: 40 }}
        gl={{ antialias: true }}
      >
        <Scene />
      </Canvas>
      <HUD />
      <StartMenu />
    </div>
  );
}
