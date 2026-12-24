import { Suspense } from "react";
import { AimIndicator } from "./AimIndicator";
import { Ball } from "./Ball";
import { CameraRig } from "./CameraRig";
import { Effects } from "./Effects";
import { Goals } from "./Goals";
import { Lighting } from "./Lighting";
import { Pitch } from "./Pitch";
import { Players } from "./Players";
import { Simulation } from "./Simulation";
import { Surroundings } from "./Surroundings";

export function Scene() {
  return (
    <>
      <color attach="background" args={["#05070f"]} />
      <fog attach="fog" args={["#05070f", 42, 105]} />
      <Simulation />
      <CameraRig />
      <Lighting />
      <Suspense fallback={null}>
        <Pitch />
        <Surroundings />
        <Goals />
        <Players />
        <Ball />
      </Suspense>
      <AimIndicator />
      <Effects />
    </>
  );
}
