import { useCallback, useEffect, useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { GameScene } from "./components/GameScene";
import { Hud } from "./components/Hud";
import { Screens } from "./components/Screens";
import { audio } from "./game/audio";
import { WORLD } from "./game/constants";
import { installKeyboard, installPointerLook, controls } from "./game/input";
import { GameRuntime } from "./game/runtime";
import { telemetry } from "./game/runtime";
import { useUI } from "./game/store";
import { demoMode } from "./game/demo";
import { demoInput } from "./game/autopilot";

/**
 * ANGLE's Direct3D11 backend on some AMD drivers dithers the whole framebuffer when
 * the scene samples textures, which shows up as fine speckle over every surface.
 * A sub-pixel CSS blur on the canvas erases the pattern; the UI lives in the DOM and
 * stays sharp. Other backends render cleanly and are left untouched.
 */
function applyD3D11Softening(gl: THREE.WebGLRenderer): void {
  const ctx = gl.getContext();
  const info = ctx.getExtension("WEBGL_debug_renderer_info");
  const renderer = info ? String(ctx.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  if (!/D3D11/i.test(renderer)) return;
  const canvas = gl.domElement;
  canvas.style.filter = "blur(0.4px)";
}

export default function App() {
  const runtime = useMemo(() => new GameRuntime(), []);

  const containerRef = useRef<HTMLDivElement>(null);
  const demoBooted = useRef(false);
  const muted = useUI((s) => s.muted);
  const phase = useUI((s) => s.phase);

  const start = useCallback(() => {
    audio.init();
    audio.click();
    runtime.reset();
    useUI.getState().start();
  }, [runtime]);

  useEffect(() => {
    useUI.getState().setBest(runtime.best);
    const params = new URLSearchParams(window.location.search);
    if (params.has("noboot")) {
      document.getElementById("boot")?.remove();
    } else {
      const timer = window.setTimeout(
        () => document.getElementById("boot")?.classList.add("done"),
        420,
      );
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [runtime]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("cam") === "third") useUI.getState().setCamera("third");
    if (!demoMode || demoBooted.current) return;
    demoBooted.current = true;
    start();
    // Deterministic fast-forward used by the screenshot tooling (`?seek=12`).
    const seek = Number(params.get("seek") ?? 0);
    if (Number.isFinite(seek) && seek > 0) {
      for (let i = 0; i < Math.round(seek * 60); i += 1) {
        runtime.step(1 / 60, demoInput(runtime.player, runtime.course.racks));
      }
      runtime.drainEvents();
    }
  }, [start, runtime]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __skyslide?: unknown }).__skyslide = {
      runtime,
      telemetry,
      ui: useUI,
      controls,
    };
    (window as unknown as { __THREE?: unknown }).__THREE = THREE;
  }, [runtime]);
  useEffect(
    () =>
      installKeyboard({
        onCamera: () => useUI.getState().toggleCamera(),
        onRestart: () => start(),
        onPause: () => useUI.getState().togglePause(),
        onMute: () => useUI.getState().toggleMute(),
      }),
    [start],
  );

  useEffect(() => {
    if (!containerRef.current) return undefined;
    return installPointerLook(containerRef.current);
  }, []);

  useEffect(() => {
    audio.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === "Enter" && (phase === "menu" || phase === "dead" || phase === "finished")) {
        start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, start]);

  return (
    <div className="app" ref={containerRef}>
      <Canvas
        dpr={[1, 1.75]}
        camera={{ fov: 74, near: 0.15, far: WORLD.farPlane, position: [0, 600, -40] }}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.0;
          gl.outputColorSpace = SRGBColorSpace;
          applyD3D11Softening(gl);
          if (import.meta.env.DEV) (window as unknown as { __gl?: unknown }).__gl = gl;
        }}
      >
        <GameScene runtime={runtime} />
      </Canvas>
      <Hud runtime={runtime} />
      <Screens runtime={runtime} onStart={start} />
      <div className="grain" aria-hidden />
    </div>
  );
}
