import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { HIGHWAY_Y, RECEPTOR_Z } from "./game/constants";
import {
  getChart,
  getEngine,
  getSongTime,
  pressLane,
  pressStar,
  releaseLane,
  retry,
  selectDifficulty,
  selectSong,
  setBot,
  setMuted,
  setOffset,
  snapshot,
  startSelected,
  stepDifficulty,
  stepSong,
  toMenu,
  togglePause,
  cancelCountdown,
  unlockAudio,
} from "./game/session";
import { useGameStore } from "./game/store";
import { debugCam } from "./scene/debugCam";
import { CAM, LANE_X } from "./scene/layout";
import { GameScene } from "./scene/Scene";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";
import { TouchControls } from "./ui/TouchControls";

const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

const LANE_CODES: Record<string, number> = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const flash = useGameStore((s) => s.flash);

  // 键盘 + 首次交互解锁音频
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(code)) e.preventDefault();
      if (e.repeat) return;
      const st = useGameStore.getState();
      const ph = st.phase;

      if (code === "KeyM") {
        setMuted(!st.muted);
        return;
      }
      if (code === "Escape" || code === "KeyP") {
        if (ph === "playing" || ph === "paused") togglePause();
        else if (ph === "countdown") cancelCountdown();
        else if (ph === "over") toMenu();
        return;
      }
      if (ph === "menu") {
        if (code === "Enter" || code === "Space") void startSelected();
        else if (code === "ArrowLeft" || code === "KeyA") stepSong(-1);
        else if (code === "ArrowRight" || code === "KeyD") stepSong(1);
        else if (code === "ArrowUp" || code === "KeyW") stepDifficulty(-1);
        else if (code === "ArrowDown" || code === "KeyS") stepDifficulty(1);
        else if (code === "Digit1" || code === "Digit2" || code === "Digit3") {
          const s = st.songs[Number(code.slice(-1)) - 1];
          if (s) selectSong(s.id);
        }
        return;
      }
      if (ph === "countdown") return;
      if (ph === "over") {
        if (code === "Enter" || code === "Space") retry();
        return;
      }
      if (ph === "paused") return;
      // playing
      if (code === "Space") {
        pressStar();
        return;
      }
      if (code in LANE_CODES) pressLane(LANE_CODES[code]);
    };
    const up = (e: KeyboardEvent) => {
      const code = e.code;
      if (code in LANE_CODES) releaseLane(LANE_CODES[code]);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    const blur = () => {
      const st = useGameStore.getState();
      for (let l = 0; l < 4; l++) releaseLane(l);
      if (st.phase === "playing") togglePause();
    };
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) blur();
    });
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // 手柄：A B X Y 四轨，LB / RB 星拍，Start 开始 / 暂停 / 重来
  useEffect(() => {
    let prevStart = false;
    const prevBtn = [false, false, false, false];
    let prevStar = false;
    const timer = window.setInterval(() => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (const p of pads) if (p && p.connected) { gp = p; break; }
      if (!gp) return;
      const ph = useGameStore.getState().phase;
      const playing = ph === "playing";
      for (let i = 0; i < 4; i++) {
        const pressed = !!gp.buttons[i]?.pressed;
        if (playing) {
          if (pressed && !prevBtn[i]) pressLane(i);
          else if (!pressed && prevBtn[i]) releaseLane(i);
        }
        prevBtn[i] = pressed;
      }
      const star = !!gp.buttons[4]?.pressed || !!gp.buttons[5]?.pressed;
      if (playing && star && !prevStar) pressStar();
      prevStar = star;
      const start = !!gp.buttons[9]?.pressed;
      if (start && !prevStart) {
        if (ph === "menu") void startSelected();
        else if (ph === "playing" || ph === "paused") togglePause();
        else if (ph === "over") retry();
      }
      prevStart = start;
    }, 16);
    return () => window.clearInterval(timer);
  }, []);

  // 调试 / QA 钩子（仅 ?debug=1）
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __rhythm?: unknown; __clFrame?: Record<string, number> };
    w.__rhythm = {
      store: useGameStore,
      engine: getEngine,
      chart: getChart,
      selectSong,
      selectDifficulty,
      start: async (songId?: string, difficulty?: "easy" | "hard") => {
        if (songId) selectSong(songId);
        if (difficulty) selectDifficulty(difficulty);
        await startSelected();
      },
      startSelected,
      retry,
      menu: toMenu,
      pause: togglePause,
      press: pressLane,
      release: releaseLane,
      star: pressStar,
      bot: setBot,
      time: () => getSongTime(),
      next: () => snapshot().nextMeta,
      setOffset,
      setMuted,
      snapshot,
      screenOf: (lane: number) => {
        const cam = debugCam.camera;
        if (!cam) return null;
        const v = new THREE.Vector3(LANE_X[Math.max(0, Math.min(3, lane))], HIGHWAY_Y + 0.16, RECEPTOR_Z).project(cam);
        return { x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight) };
      },
      info: () => ({ ...snapshot(), ...(w.__clFrame ?? {}) }),
    };
    return () => {
      delete w.__rhythm;
    };
  }, []);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: CAM.fov, near: 0.1, far: 140, position: [CAM.x, CAM.y + 0.45, CAM.z + 0.65] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          const el = gl.domElement;
          el.addEventListener("contextmenu", (ev) => ev.preventDefault());
        }}
      >
        <Suspense fallback={null}>
          <GameScene />
        </Suspense>
      </Canvas>

      {phase === "menu" ? <StartMenu /> : null}
      <Hud />
      <TouchControls />
      <Overlays />
      {flash ? <div key={flash.id} className={`screen-flash ${flash.kind}`} aria-hidden="true" /> : null}
    </div>
  );
}
