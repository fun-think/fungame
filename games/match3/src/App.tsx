import { useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { Scene } from "./components/Scene";
import { Hud } from "./components/Hud";
import { useGameStore } from "./game/store";
import * as sound from "./game/sound";

export default function App() {
  const roomId = useGameStore((state) => state.game.level.roomId);
  const muted = useGameStore((state) => state.muted);

  useEffect(() => {
    sound.setAudioMuted(muted);
  }, [muted]);

  useEffect(() => {
    sound.startBgm();
  }, []);

  return (
    <div className="app" data-room={roomId} onPointerDownCapture={() => sound.unlockAudio()}>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        camera={{ fov: 33, near: 0.1, far: 80, position: [0, 9.0, 12.2] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.0;
        }}
      >
        <Scene />
      </Canvas>
      <Hud />
    </div>
  );
}
