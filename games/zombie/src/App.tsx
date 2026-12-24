import { useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import * as THREE from "three";
import { Game } from "./game/Game";
import { CARD_ORDER, LEVELS } from "./game/config";
import { useGameStore } from "./game/store";
import { Hud } from "./ui/Hud";

export default function App() {
  const loading = useProgress((state) => state.active);
  const progress = useProgress((state) => state.progress);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const store = useGameStore.getState();
      if (event.code === "Space") {
        event.preventDefault();
        if (store.status === "playing") store.pause();
        else if (store.status === "paused") store.resume();
        return;
      }
      if (event.key === "Escape") {
        store.select(null);
        return;
      }
      if (store.status !== "playing" && store.status !== "paused") return;
      // 数字键只对「本关已解锁的卡」生效，顺序与卡槽一致
      const owned = new Set(LEVELS[store.level]?.cards ?? []);
      const cards = CARD_ORDER.filter((id) => owned.has(id));
      const index = Number(event.key) - 1;
      if (index >= 0 && index < cards.length) {
        const id = cards[index];
        store.select(store.selected === id ? null : id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 17, 21], fov: 40, near: 0.1, far: 200 }}
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <Game />
      </Canvas>
      <Hud />
      {loading && <div className="loading">正在载入模型 {Math.round(progress)}%</div>}
    </div>
  );
}
