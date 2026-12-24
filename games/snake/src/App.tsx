import { Canvas } from "@react-three/fiber";
import { useKeyboard } from "./game/useKeyboard";
import { GameScene } from "./scene/GameScene";
import { Hud } from "./ui/Hud";

export default function App() {
  useKeyboard();

  return (
    <div className="app">
      <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 17, 19], fov: 45 }}>
        <GameScene />
      </Canvas>
      <Hud />
    </div>
  );
}
