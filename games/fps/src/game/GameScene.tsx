import { AdaptiveDpr, PerformanceMonitor } from "@react-three/drei";
import { Physics } from "@react-three/rapier";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  EffectComposer,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useRef } from "react";
import { gameClock } from "./clock";
import { Effects } from "./effects/Effects";
import { useDebugUi } from "./debugStore";
import { GamepadDriver } from "./GamepadDriver";
import { inputState } from "./input";
import { Player } from "./player/Player";
import { useGameStore } from "./store";
import { WaveDirector } from "./waves/WaveDirector";
import { WeaponSystem } from "./weapons/WeaponSystem";
import { Arena } from "./world/Arena";

function GameClockDriver() {
  useFrame((_, delta) => {
    const phase = useGameStore.getState().phase;
    gameClock.setPaused(phase !== "playing");
    gameClock.advance(delta);
  });
  return null;
}

function CountdownDriver() {
  const runId = useGameStore((state) => state.runId);
  const remaining = useRef(3);
  const lastWhole = useRef(3);

  useEffect(() => {
    remaining.current = 3;
    lastWhole.current = 3;
  }, [runId]);

  useFrame((_, delta) => {
    const store = useGameStore.getState();
    if (store.phase !== "countdown") return;
    remaining.current = Math.max(0, remaining.current - Math.min(delta, 0.1));
    const whole = Math.max(1, Math.ceil(remaining.current));
    if (whole !== lastWhole.current) {
      lastWhole.current = whole;
      store.setCountdownValue(whole);
    }
    if (remaining.current <= 0) {
      inputState.clear();
      store.beginPlaying();
    }
  });

  return null;
}

function AdaptiveQuality() {
  const performance = useThree((state) => state.performance);
  return (
    <>
      <AdaptiveDpr pixelated={false} />
      <PerformanceMonitor
        flipflops={Infinity}
        onDecline={() => performance.regress()}
        bounds={() => [40, 58]}
      />
    </>
  );
}

function PostProcessing() {
  return (
    <EffectComposer multisampling={0} resolutionScale={1}>
      <Bloom
        mipmapBlur
        intensity={0.28}
        luminanceThreshold={0.8}
        luminanceSmoothing={0.12}
        radius={0.56}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette eskil={false} offset={0.24} darkness={0.6} />
      <SMAA />
    </EffectComposer>
  );
}

export function GameScene() {
  const phase = useGameStore((state) => state.phase);
  const showColliders = useDebugUi((state) => state.showColliders);
  return (
    <>
      <color attach="background" args={["#080a0c"]} />
      <fog attach="fog" args={["#080a0c", 30, 72]} />
      <AdaptiveQuality />
      <GameClockDriver />
      <CountdownDriver />
      <GamepadDriver />
      <Physics
        paused={phase !== "playing"}
        timeStep={1 / 60}
        interpolate
        gravity={[0, -20, 0]}
        debug={import.meta.env.DEV && showColliders}
      >
        <Arena />
        <Player />
        <WeaponSystem />
        <WaveDirector />
      </Physics>
      <Effects />
      <PostProcessing />
    </>
  );
}
