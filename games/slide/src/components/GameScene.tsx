import { Suspense, useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { WORLD } from "../game/constants";
import type { GameRuntime } from "../game/runtime";
import { Clouds } from "./Clouds";
import { Course } from "./Course";
import { LandingBurst, LandingPreview, TargetHalo, WindStreaks } from "./Effects";
import { GameLoop } from "./GameLoop";
import { Rider } from "./Rider";
import { Lights, SkyEnvironment } from "./Sky";
import { Mountains } from "./Mountains";

export function GameScene({ runtime }: { runtime: GameRuntime }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __scene?: unknown }).__scene = scene;
  }, [scene]);

  return (
    <>
      <fogExp2 attach="fog" args={[WORLD.fogColor, WORLD.fogDensity]} />
      <Lights />
      <Suspense fallback={null}>
        <SkyEnvironment />
        <Mountains course={runtime.course} />
        <Clouds course={runtime.course} />
        <Course course={runtime.course} />
        <TargetHalo runtime={runtime} />
        <LandingPreview runtime={runtime} />
        <LandingBurst runtime={runtime} />
        <Rider runtime={runtime} />
        <WindStreaks />
      </Suspense>
      <GameLoop runtime={runtime} />
    </>
  );
}
