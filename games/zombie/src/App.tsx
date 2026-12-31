import { useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import * as THREE from "three";
import { audio } from "./game/audio";
import { Game } from "./game/Game";
import { i18n, useT } from "./game/i18n";
import { CARD_ORDER, LEVELS } from "./game/config";
import { useGameStore } from "./game/store";
import { Hud } from "./ui/Hud";

export default function App() {
  const loading = useProgress((state) => state.active);
  const progress = useProgress((state) => state.progress);
  useT();

  // 浏览器音频解锁：首次指针 / 键盘操作时恢复 AudioContext 并预加载音频
  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // 背景音乐随游戏状态切换：菜单曲 / 战斗曲 / 最后一波首领曲
  useEffect(() => {
    const apply = () => {
      const state = useGameStore.getState();
      const waves = LEVELS[state.level]?.waves.length ?? 1;
      if (state.status === "menu") {
        audio.setScene("menu");
        audio.setBgm("bgm_menu");
      } else if (state.status === "playing") {
        audio.setScene("playing");
        audio.setBgm(state.wave >= waves && waves > 1 ? "bgm_boss" : "bgm_battle");
      } else if (state.status === "paused") {
        audio.setScene("paused");
      } else {
        audio.setScene("over");
      }
    };
    apply();
    return useGameStore.subscribe(apply);
  }, []);

  // 调试面板用：?debug=1 时暴露音频状态（不影响正常游戏）
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("debug")) return;
    (window as unknown as { __zombieAudio?: () => unknown }).__zombieAudio = () =>
      audio.audioInfo();
  }, []);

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
      {loading && (
        <div className="loading">{i18n.t("load.models", { progress: Math.round(progress) })}</div>
      )}
    </div>
  );
}
