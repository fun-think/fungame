import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { audio } from "./game/audio";
import { useT } from "./game/i18n";
import { getEngine, input, nextLevel, retryRun, setMuted, skipIntro, startRun, togglePause, toMenu } from "./game/session";
import { useGameStore } from "./game/store";
import { GameScene } from "./scene/Scene";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";
import { TouchControls } from "./ui/TouchControls";

const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

function resetInput(): void {
  input.left = false;
  input.right = false;
  input.jump = false;
  input.run = false;
}

export default function App() {
  const { locale } = useT();
  const phase = useGameStore((s) => s.phase);
  const levelIndex = useGameStore((s) => s.levelIndex);
  const engine = getEngine();

  // 键盘（+ 首次交互解锁音频）
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.startBgm();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === "ArrowLeft" || code === "ArrowRight" || code === "ArrowUp" || code === "ArrowDown" || code === "Space") e.preventDefault();
      const ph = useGameStore.getState().phase;
      if (code === "ArrowLeft" || code === "KeyA") input.left = true;
      if (code === "ArrowRight" || code === "KeyD") input.right = true;
      if (code === "Space" || code === "ArrowUp" || code === "KeyW" || code === "KeyK") input.jump = true;
      if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyX" || code === "KeyJ") input.run = true;
      if (e.repeat) return;
      if (code === "Escape" || code === "KeyP") {
        if (ph === "playing" || ph === "paused") togglePause();
      } else if (code === "KeyM") {
        setMuted(!useGameStore.getState().muted);
      } else if (code === "Enter" || code === "Space") {
        if (ph === "menu") startRun(useGameStore.getState().levelIndex);
        else if (ph === "clear") nextLevel();
        else if (ph === "victory" || ph === "gameover") retryRun();
        else if (ph === "intro") skipIntro();
      }
    };
    const up = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === "ArrowLeft" || code === "KeyA") input.left = false;
      if (code === "ArrowRight" || code === "KeyD") input.right = false;
      if (code === "Space" || code === "ArrowUp" || code === "KeyW" || code === "KeyK") input.jump = false;
      if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyX" || code === "KeyJ") input.run = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", resetInput);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", resetInput);
    };
  }, []);

  // 手柄轮询（方向键 / 左摇杆移动，A 跳跃，X 奔跑，Start 暂停 / 开始）
  useEffect(() => {
    let prevStart = false;
    const timer = window.setInterval(() => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (const p of pads) if (p && p.connected) { gp = p; break; }
      if (!gp) return;
      const ph = useGameStore.getState().phase;
      const ax = gp.axes[0] ?? 0;
      if (ph === "playing" || ph === "paused") {
        input.left = ax < -0.35 || !!gp.buttons[14]?.pressed;
        input.right = ax > 0.35 || !!gp.buttons[15]?.pressed;
        input.jump = !!gp.buttons[0]?.pressed || !!gp.buttons[12]?.pressed;
        input.run = !!gp.buttons[2]?.pressed || (gp.buttons[5]?.value ?? 0) > 0.5 || !!gp.buttons[7]?.pressed;
      }
      const start = !!gp.buttons[9]?.pressed;
      if (start && !prevStart) {
        if (ph === "menu") startRun(useGameStore.getState().levelIndex);
        else if (ph === "playing" || ph === "paused") togglePause();
        else if (ph === "clear") nextLevel();
        else if (ph === "victory" || ph === "gameover") retryRun();
        else if (ph === "intro") skipIntro();
      }
      prevStart = start;
    }, 16);
    return () => window.clearInterval(timer);
  }, []);

  // 调试 / QA 钩子（仅 ?debug=1）
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __clover?: unknown; __clFrame?: Record<string, number> };
    w.__clover = {
      store: useGameStore,
      engine: getEngine,
      start: startRun,
      next: nextLevel,
      retry: retryRun,
      menu: toMenu,
      pause: togglePause,
      tp: (x: number, y: number) => {
        getEngine()?.debugTeleport(x, y);
      },
      info: () => {
        const e = getEngine();
        const s = useGameStore.getState();
        const f = w.__clFrame ?? {};
        return {
          phase: s.phase,
          level: s.levelIndex,
          score: s.score,
          coins: s.coins,
          lives: s.lives,
          time: s.time,
          big: s.big,
          star: s.star,
          player: e
            ? { x: +e.player.x.toFixed(2), y: +e.player.y.toFixed(2), vx: +e.player.vx.toFixed(1), vy: +e.player.vy.toFixed(1), grounded: e.player.onGround, status: e.status, big: e.player.big }
            : null,
          ...f,
          audio: audio.audioInfo(),
        };
      },
    };
    return () => {
      delete w.__clover;
    };
  }, []);

  return (
    <div className={`app locale-${locale}`}>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 36, near: 0.1, far: 160, position: [9, 9.5, 17] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.04;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
      >
        <Suspense fallback={null}>{engine ? <GameScene key={levelIndex} level={engine.level} /> : null}</Suspense>
      </Canvas>

      {phase === "menu" ? <StartMenu /> : null}
      <Hud />
      <Overlays />
      <TouchControls />
    </div>
  );
}
