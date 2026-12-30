import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { audio } from "./game/audio";
import { LANE_XS } from "./game/constants";
import { engine } from "./game/engine";
import { retryRun, revealOverNow, setBot, setMuted, startRun, toMenu, togglePause } from "./game/session";
import { useGameStore } from "./game/store";
import { useControls } from "./game/useControls";
import { debugCam } from "./scene/debugCam";
import { DEBUG, LOW_QUALITY } from "./scene/layout";
import { GameScene } from "./scene/Scene";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const flash = useGameStore((s) => s.flash);
  useControls();

  // 调试 / QA 钩子（仅 ?debug=1）
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __splash?: unknown; __spFrame?: Record<string, number> };
    w.__splash = {
      store: useGameStore,
      engine,
      start: (seed?: number, bot = false) => {
        startRun(seed);
        if (bot) setBot(true);
      },
      retry: retryRun,
      menu: toMenu,
      pause: togglePause,
      setBot,
      setMuted,
      audio,
      reveal: revealOverNow,
      snapshot: () => engine.snapshot(),
      screenOf: (lane: number, z = -6, y = 0.8) => {
        const cam = debugCam.camera;
        if (!cam) return null;
        const v = new THREE.Vector3(LANE_XS[Math.max(0, Math.min(2, lane))], y, z).project(cam);
        return { x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight) };
      },
      info: () => {
        const s = useGameStore.getState();
        const e = engine;
        const f = w.__spFrame ?? {};
        return {
          phase: s.phase,
          overReady: s.overReady,
          score: s.score,
          distance: s.distance,
          starfish: s.starfish,
          hearts: s.hearts,
          combo: s.combo,
          mult: s.mult,
          speedTier: s.speedTier,
          speedTierName: s.speedTierName,
          best: s.best,
          result: s.result,
          callout: s.callout,
          player: {
            lane: e.player.lane,
            x: +e.player.x.toFixed(2),
            y: +e.player.y.toFixed(2),
            vy: +e.player.vy.toFixed(2),
            grounded: e.player.grounded,
            invuln: +e.player.invuln.toFixed(2),
          },
          engine: {
            status: e.status,
            time: +e.time.toFixed(2),
            speed: +e.speed.toFixed(2),
            travel: +e.travel.toFixed(1),
            score: e.score,
            pickupScore: e.pickupScore,
            maxCombo: e.maxCombo,
            ducks: e.ducks,
            obstacles: e.obstacles.filter((o) => !o.hit && o.z > -40).map((o) => ({ kind: o.kind, lane: o.lane, z: +o.z.toFixed(2) })),
            pickups: e.pickups.filter((p) => !p.taken && p.z > -16).slice(0, 12).map((p) => ({ kind: p.kind, lane: p.lane, z: +p.z.toFixed(2), y: +p.y.toFixed(2) })),
          },
          ...f,
          audio: audio.audioInfo(),
        };
      },
    };
    return () => {
      delete w.__splash;
    };
  }, []);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 62, near: 0.1, far: 460, position: [0, 2.0, 4.3] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.06;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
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
      <Overlays />
      {flash ? <div key={flash.id} className={`screen-flash screen-flash--${flash.kind}`} aria-hidden="true" /> : null}
      <div className={`vignette-edge${LOW_QUALITY ? " vignette-edge--off" : ""}`} aria-hidden="true" />
    </div>
  );
}
