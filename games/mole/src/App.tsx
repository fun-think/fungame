import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { audio } from "./game/audio";
import { holeX, holeZ } from "./game/constants";
import { hover, moveHover, setHover } from "./game/hover";
import { i18n, useT } from "./game/i18n";
import { getEngine, input, retryRun, setMuted, startRun, togglePause, toMenu } from "./game/session";
import { useGameStore } from "./game/store";
import { debugCam } from "./scene/debugCam";
import { BED_Y } from "./scene/layout";
import { GameScene } from "./scene/Scene";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";

const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

/** 键盘直选九宫格：Q W E / A S D / Z X C 与数字键 1–9（左上为 1） */
const HOLE_KEYS: Record<string, number> = {
  KeyQ: 0,
  KeyW: 1,
  KeyE: 2,
  KeyA: 3,
  KeyS: 4,
  KeyD: 5,
  KeyZ: 6,
  KeyX: 7,
  KeyC: 8,
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Digit6: 5,
  Digit7: 6,
  Digit8: 7,
  Digit9: 8,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
  Numpad4: 3,
  Numpad5: 4,
  Numpad6: 5,
  Numpad7: 6,
  Numpad8: 7,
  Numpad9: 8,
};

/** 触发星锤狂热的快捷键（HUD 按钮 / 右键 / 手柄 X 也可以） */
const FRENZY_KEYS = new Set(["KeyF", "ShiftLeft", "ShiftRight"]);

export default function App() {
  const { locale } = useT();
  const phase = useGameStore((s) => s.phase);
  const flash = useGameStore((s) => s.flash);

  // 键盘 + 首次交互解锁音频
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.startBgm();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)) e.preventDefault();
      if (e.repeat) return;
      const st = useGameStore.getState();
      const ph = st.phase;

      if (code === "KeyM") {
        setMuted(!st.muted);
        return;
      }
      if (code === "Escape" || code === "KeyP") {
        if (ph === "playing" || ph === "paused") togglePause();
        return;
      }
      if (code === "Enter" || code === "Space") {
        if (ph === "menu") startRun();
        else if (ph === "over") retryRun();
        else if (ph === "paused") togglePause();
        else if (ph === "playing" && code === "Space") {
          const slot = hover.slot >= 0 ? hover.slot : 4;
          input.swingSlot = slot;
        }
        return;
      }
      if (ph === "paused") return;

      if (code === "ArrowLeft") moveHover(-1, 0);
      else if (code === "ArrowRight") moveHover(1, 0);
      else if (code === "ArrowUp") moveHover(0, -1);
      else if (code === "ArrowDown") moveHover(0, 1);
      else if (FRENZY_KEYS.has(code)) {
        if (ph === "playing") input.frenzy = true;
      } else if (code in HOLE_KEYS) {
        const slot = HOLE_KEYS[code];
        setHover(slot, false);
        if (ph === "playing") input.swingSlot = slot;
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  // 手柄：左摇杆 / 十字键移动光标，A 敲锤，X 星锤狂热，Start 暂停 / 开始 / 重来
  useEffect(() => {
    let prevStart = false;
    let prevA = false;
    let prevX = false;
    let moveCd = 0;
    const timer = window.setInterval(() => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (const p of pads) if (p && p.connected) { gp = p; break; }
      if (!gp) return;
      const ph = useGameStore.getState().phase;
      const ax = gp.axes[0] ?? 0;
      const ay = gp.axes[1] ?? 0;
      const left = ax < -0.55 || !!gp.buttons[14]?.pressed;
      const right = ax > 0.55 || !!gp.buttons[15]?.pressed;
      const up = ay < -0.55 || !!gp.buttons[12]?.pressed;
      const down = ay > 0.55 || !!gp.buttons[13]?.pressed;
      if (ph === "playing" && Date.now() >= moveCd) {
        if (left) { moveHover(-1, 0); moveCd = Date.now() + 170; }
        else if (right) { moveHover(1, 0); moveCd = Date.now() + 170; }
        else if (up) { moveHover(0, -1); moveCd = Date.now() + 170; }
        else if (down) { moveHover(0, 1); moveCd = Date.now() + 170; }
      }
      const a = !!gp.buttons[0]?.pressed;
      const x = !!gp.buttons[2]?.pressed || !!gp.buttons[1]?.pressed;
      if (ph === "playing") {
        if (a && !prevA && Date.now() >= moveCd) {
          input.swingSlot = hover.slot >= 0 ? hover.slot : 4;
        }
        if (x && !prevX) input.frenzy = true;
      }
      const start = !!gp.buttons[9]?.pressed;
      if (start && !prevStart) {
        if (ph === "menu") startRun();
        else if (ph === "playing" || ph === "paused") togglePause();
        else if (ph === "over") retryRun();
      }
      prevStart = start;
      prevA = a;
      prevX = x;
    }, 16);
    return () => window.clearInterval(timer);
  }, []);

  // 调试 / QA 钩子（仅 ?debug=1）
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __mole?: unknown; __clFrame?: Record<string, number> };
    w.__mole = {
      store: useGameStore,
      engine: getEngine,
      start: (seed?: number) => startRun(seed),
      retry: retryRun,
      menu: toMenu,
      pause: togglePause,
      swing: (slot: number) => {
        input.swingSlot = slot;
      },
      frenzy: () => {
        input.frenzy = true;
      },
      spawn: (slot: number, kind: string, upDur = 3) => getEngine()?.debugSpawn(slot, kind as never, upDur) ?? false,
      skipTo: (t: number) => getEngine()?.debugSkipTo(t),
      addStar: (n: number) => getEngine()?.debugAddStar(n),
      clear: () => getEngine()?.debugClear(),
      slotScreen: (slot: number) => {
        const cam = debugCam.camera;
        if (!cam) return null;
        const v = new THREE.Vector3(holeX(slot), BED_Y + 0.24, holeZ(slot)).project(cam);
        return { x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight) };
      },
      info: () => {
        const e = getEngine();
        const s = useGameStore.getState();
        const f = w.__clFrame ?? {};
        return {
          phase: s.phase,
          score: s.score,
          best: s.best,
          combo: s.combo,
          mult: s.mult,
          hearts: s.hearts,
          time: s.time,
          star: s.star,
          starReady: s.starReady,
          frenzy: s.frenzy,
          phaseIndex: s.phaseIndex,
          phaseName: i18n.t(`phase.${s.phaseIndex + 1}.name`),
          hover: hover.slot,
          moles: e ? e.moles.map((m) => ({ slot: m.slot, kind: m.kind, state: m.state, helmet: m.helmet, t: +m.t.toFixed(2), upDur: m.upDur })) : [],
          engine: e
            ? {
                elapsed: +e.elapsed.toFixed(2),
                timeLeft: +e.timeLeft.toFixed(2),
                swings: e.swings,
                hitSwings: e.hitSwings,
                bonks: e.bonks,
                autoBonks: e.autoBonks,
                goldens: e.goldens,
                helmetCracks: e.helmetCracks,
                bombsHit: e.bombsHit,
                defused: e.defused,
                escaped: e.escaped,
                maxCombo: e.maxCombo,
                frenzyUses: e.frenzyUses,
                accuracy: +e.accuracy.toFixed(3),
                status: e.status,
                overReason: e.overReason,
                swing: e.swing ? { slot: e.swing.slot, t: +e.swing.t.toFixed(2), result: e.swing.result } : null,
              }
            : null,
          ...f,
          audio: audio.audioInfo(),
        };
      },
    };
    return () => {
      delete w.__mole;
    };
  }, []);

  return (
    <div className={`app locale-${locale}`}>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 42, near: 0.1, far: 160, position: [0, 6.15, 9.55] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.06;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.localClippingEnabled = true;
          const el = gl.domElement;
          el.addEventListener("contextmenu", (ev) => ev.preventDefault());
          el.addEventListener("pointerdown", (ev) => {
            if (ev.button === 2 && useGameStore.getState().phase === "playing") input.frenzy = true;
            audio.unlock();
            audio.startBgm();
          });
        }}
      >
        <Suspense fallback={null}>
          <GameScene />
        </Suspense>
      </Canvas>

      {phase === "menu" ? <StartMenu /> : null}
      <Hud />
      <Overlays />
      {flash ? <div key={flash.id} className={`screen-flash ${flash.kind}`} aria-hidden="true" /> : null}
    </div>
  );
}
