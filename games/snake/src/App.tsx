import { useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { audio, type AudioScene } from "./game/audio";
import { useGame, type Status } from "./game/store";
import { useKeyboard } from "./game/useKeyboard";
import { GameScene } from "./scene/GameScene";
import { Hud } from "./ui/Hud";

function sceneFor(status: Status): AudioScene {
  if (status === "running") return "playing";
  if (status === "paused") return "paused";
  if (status === "over") return "over";
  return "menu";
}

export default function App() {
  useKeyboard();

  // 背景音乐随状态切换；首次触摸 / 按键解锁音频
  useEffect(() => {
    audio.setScene(sceneFor(useGame.getState().status));
    audio.startBgm();
    const unsubscribe = useGame.subscribe((state, prev) => {
      if (state.status !== prev.status) audio.setScene(sceneFor(state.status));
    });
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      unsubscribe();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  return (
    <div className="app">
      <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 17, 19], fov: 45 }}>
        <GameScene />
      </Canvas>
      <Hud />
    </div>
  );
}
