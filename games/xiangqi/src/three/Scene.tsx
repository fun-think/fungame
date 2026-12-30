/** 3D 场景总装：灯光、受限轨道相机、陈设 / 棋盘 / 棋子 / 提示 / 特效，以及色调映射与轻量 Bloom。 */
import { Preload } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Suspense } from "react";
import type { QualityTier } from "../game/quality.ts";
import Board from "./Board.tsx";
import CameraRig from "./CameraRig.tsx";
import Effects from "./Effects.tsx";
import Lights from "./Lights.tsx";
import Markers from "./Markers.tsx";
import Pieces from "./PieceLayer.tsx";
import { QualityContext } from "./QualityContext.tsx";
import Room from "./Room.tsx";

export default function Scene({ tier }: { tier: QualityTier }) {
  return (
    <QualityContext.Provider value={tier}>
      <color attach="background" args={["#06060a"]} />
      <fog attach="fog" args={["#06060a", 24, 58]} />

      <CameraRig />
      <Lights shadowMapSize={tier.shadowMapSize} />

      <Suspense fallback={null}>
        <Room />
        <Board />
        <Pieces />
        <Markers />
        <Effects />
        <Preload all />
      </Suspense>

      {tier.post ? (
        <EffectComposer multisampling={tier.multisampling}>
          <Bloom
            intensity={0.5}
            luminanceThreshold={0.9}
            luminanceSmoothing={0.3}
            mipmapBlur
            radius={0.72}
          />
          <Vignette eskil={false} offset={0.22} darkness={0.74} />
        </EffectComposer>
      ) : null}
    </QualityContext.Provider>
  );
}
