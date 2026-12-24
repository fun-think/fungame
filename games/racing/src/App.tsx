import { Suspense, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import Hud from "./components/Hud";
import Pickups from "./components/Pickups";
import PlayerCar from "./components/PlayerCar";
import AiCar from "./components/AiCar";
import RaceDirector from "./components/RaceDirector";
import Scenery from "./components/Scenery";
import Track from "./components/Track";
import { handleKey, pollGamepad, resetKeys } from "./game/input";
import { AI_SETUP } from "./game/track";
import { useGame } from "./game/store";

const PREVENT_DEFAULT = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]);

export default function App() {
  const resetKey = useGame((state) => state.resetKey);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (PREVENT_DEFAULT.has(event.code)) {
        event.preventDefault();
      }
      handleKey(event.code, true);

      const { phase, startRace } = useGame.getState();
      if (event.code === "Enter" && (phase === "menu" || phase === "finished")) {
        startRace();
      }
      if (event.code === "KeyR" && phase !== "menu") {
        startRace();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => handleKey(event.code, false);
    const onBlur = () => resetKeys();

    /** 手柄轮询：每帧同步一次输入，A 键等同 Enter、Start 键等同 R */
    let frame = 0;
    const pollPad = () => {
      const { start, restart } = pollGamepad();
      const { phase, startRace } = useGame.getState();
      if (start && (phase === "menu" || phase === "finished")) startRace();
      if (restart && phase !== "menu") startRace();
      frame = requestAnimationFrame(pollPad);
    };
    frame = requestAnimationFrame(pollPad);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <div className="app">
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 58, near: 0.5, far: 3200, position: [0, 6, 12] }}>
        <Suspense fallback={null}>
          <Physics key={resetKey} gravity={[0, -30, 0]} timeStep={1 / 60}>
            <RaceDirector />
            <Scenery />
            <Track />
            <Pickups />
            <PlayerCar />
            {AI_SETUP.map((setup, index) => (
              <AiCar
                key={index}
                index={index}
                startU={setup.startU}
                lane={setup.lane}
                color={setup.color}
              />
            ))}
          </Physics>
        </Suspense>
      </Canvas>
      <Hud />
    </div>
  );
}
