import { useEffect } from "react";
import { GameScene } from "./components/GameScene";
import { Hud } from "./components/Hud";
import { sfx, type AudioScene } from "./game/sfx";
import { useGame } from "./game/store";

function sceneFor(phase: string): AudioScene {
  return phase === "failed" || phase === "finished" ? "over" : "playing";
}

export default function App() {
  // 背景音乐随关卡阶段切换；首次触摸 / 按键解锁音频
  useEffect(() => {
    sfx.setScene(sceneFor(useGame.getState().phase));
    sfx.startBgm();
    const unsubscribe = useGame.subscribe((state, prev) => {
      if (state.phase !== prev.phase) sfx.setScene(sceneFor(state.phase));
    });
    const unlock = () => sfx.unlock();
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
      <GameScene />
      <Hud />
    </div>
  );
}
