import { installTouchControls, isTouchDevice } from "@fungame/game-sdk";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { audio } from "./game/audio";
import { useT } from "./game/i18n";
import {
  chooseCard,
  debugSkip,
  getEngine,
  input,
  retryRun,
  setMuted,
  startRun,
  toMenu,
  togglePause,
  triggerDash,
  triggerUlt,
} from "./game/session";
import { useGameStore } from "./game/store";
import { GameScene } from "./scene/Scene";
import { LOW_QUALITY } from "./scene/layout";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";

const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export default function App() {
  const { locale, t } = useT();
  const phase = useGameStore((s) => s.phase);
  const flash = useGameStore((s) => s.flash);
  const levelUpOpen = useGameStore((s) => s.levelUpOpen);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);

  useEffect(() => {
    const keys = new Set<string>();
    const touchAxis = { x: 0, y: 0 };
    let raf = 0;

    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    const padPrev = { a: false, b: false, start: false };
    let padAxisX = 0;
    let padAxisY = 0;

    const poll = () => {
      raf = requestAnimationFrame(poll);
      // gamepad
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (const p of pads) if (p && p.connected) { gp = p; break; }
      if (gp) {
        const ax = gp.axes[0] ?? 0;
        const ay = gp.axes[1] ?? 0;
        const dz = Math.hypot(ax, ay) > 0.22 ? 1 : 0;
        padAxisX = dz ? ax : 0;
        padAxisY = dz ? ay : 0;
        if (gp.buttons[14]?.pressed) padAxisX = -1;
        if (gp.buttons[15]?.pressed) padAxisX = 1;
        if (gp.buttons[12]?.pressed) padAxisY = -1;
        if (gp.buttons[13]?.pressed) padAxisY = 1;
        const a = !!gp.buttons[0]?.pressed;
        const b = !!gp.buttons[1]?.pressed;
        const start = !!gp.buttons[9]?.pressed;
        const st = useGameStore.getState();
        if (a && !padPrev.a) {
          if (st.phase === "menu") startRun();
          else if (st.phase === "playing" && st.levelUpOpen) chooseCard(1);
          else if (st.phase === "over") retryRun();
          else if (st.phase === "paused") togglePause();
          else if (st.phase === "playing") triggerUlt();
        }
        if (b && !padPrev.b) {
          if (st.phase === "over") toMenu();
          else if (st.phase === "playing" && !st.levelUpOpen) triggerDash();
        }
        if (start && !padPrev.start) {
          if (st.phase === "menu") startRun();
          else if (st.phase === "over") retryRun();
          else if (st.phase === "playing" || st.phase === "paused") togglePause();
        }
        padPrev.a = a;
        padPrev.b = b;
        padPrev.start = start;
      }

      // combine keyboard + touch stick + gamepad
      let kx = 0;
      let ky = 0;
      for (const k of keys) {
        const v = MOVE_KEYS[k];
        if (v) {
          kx += v[0];
          ky += v[1];
        }
      }
      if (Math.hypot(kx, ky) < 0.1) {
        kx = touchAxis.x;
        ky = touchAxis.y;
      }
      if (Math.hypot(kx, ky) < 0.1) {
        kx = padAxisX;
        ky = padAxisY;
      }
      const l = Math.hypot(kx, ky);
      if (l > 1) {
        kx /= l;
        ky /= l;
      }
      input.moveX = kx;
      input.moveZ = ky;
    };
    raf = requestAnimationFrame(poll);

    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)) e.preventDefault();
      if (MOVE_KEYS[code]) keys.add(code);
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
      if (ph === "menu") {
        if (code === "Enter" || code === "Space") startRun();
        return;
      }
      if (ph === "over") {
        if (code === "Enter" || code === "Space" || code === "KeyR") retryRun();
        else if (code === "Escape") toMenu();
        return;
      }
      if (ph === "paused") {
        if (code === "Enter" || code === "Space") togglePause();
        else if (code === "KeyR") retryRun();
        return;
      }
      // playing
      if (st.levelUpOpen) {
        if (code === "Digit1" || code === "Numpad1") chooseCard(0);
        else if (code === "Digit2" || code === "Numpad2") chooseCard(1);
        else if (code === "Digit3" || code === "Numpad3") chooseCard(2);
        return;
      }
      if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
        triggerDash();
      } else if (code === "KeyE" || code === "KeyQ" || code === "KeyF") {
        triggerUlt();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const blur = () => {
      keys.clear();
      touchAxis.x = 0;
      touchAxis.y = 0;
    };
    const ctx = (e: MouseEvent) => e.preventDefault();
    const pointerDown = (e: PointerEvent) => {
      if (e.button === 2) {
        const st = useGameStore.getState();
        if (st.phase === "playing" && !st.levelUpOpen) triggerDash();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("contextmenu", ctx);
    window.addEventListener("pointerdown", pointerDown);

    // touch controls (only installed on touch devices or ?touch=1)
    let touch: ReturnType<typeof installTouchControls> = null;
    if (isTouchDevice()) {
      touch = installTouchControls({
        joystick: {
          onAxis: (x, y) => {
            touchAxis.x = x;
            touchAxis.y = y;
          },
          size: 132,
        },
        buttons: [
          { label: t("touch.dash"), key: "Space", size: "md", primary: true },
          { label: t("touch.ult"), key: "KeyE", size: "lg", primary: true },
          { label: t("touch.pause"), key: "Escape", size: "sm" },
        ],
        hint: t("touch.hint"),
      });
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("contextmenu", ctx);
      window.removeEventListener("pointerdown", pointerDown);
      touch?.destroy();
    };
  }, [locale, t]);

  // show/hide touch overlay with game state
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".fg-touch-layer");
    if (el) el.dataset.hidden = phase === "playing" && !levelUpOpen ? "0" : "1";
  }, [phase, levelUpOpen]);

  // debug / QA hooks (?debug=1)
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __topdown?: unknown };
    w.__topdown = {
      store: useGameStore,
      engine: () => getEngine(),
      info: () => getEngine()?.info() ?? null,
      start: (seed?: number) => startRun(seed),
      retry: (seed?: number) => retryRun(seed),
      menu: toMenu,
      pause: togglePause,
      skip: (seconds: number, autoPick = true) => debugSkip(seconds, autoPick),
      choose: (i: number) => chooseCard(i),
      dash: triggerDash,
      ult: triggerUlt,
      chargeUlt: (n = 100) => {
        const e = getEngine();
        if (e) e.ultCharge = Math.min(100, e.ultCharge + n);
      },
      hurt: (n = 20) => {
        getEngine()?.debugHurt(n);
      },
      killPlayer: () => {
        getEngine()?.debugHurt(99999);
      },
      setPos: (x: number, z: number) => {
        const e = getEngine();
        if (e) {
          e.player.x = x;
          e.player.z = z;
        }
      },
    };
  }, []);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={LOW_QUALITY ? [1, 1.25] : [1, 1.6]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 37, near: 0.5, far: 110, position: [0, 15.0, 10.2] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.16;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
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
      {phase === "playing" && !levelUpOpen && hp > 0 && hp / Math.max(1, maxHp) <= 0.32 ? <div className="low-hp" aria-hidden="true" /> : null}
      {phase === "playing" && !levelUpOpen ? (
        <div className="aim-hint" aria-hidden="true">
          <span>{t("hud.aimHint")}</span>
        </div>
      ) : null}
    </div>
  );
}
