/** 3D 场景总装：灯光、牌桌、牌友、手牌 / 底牌 / 出牌区、氛围特效与可选后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Suspense } from "react";
import type { QualityTier } from "../game/quality.ts";
import { useGame } from "../game/store.ts";
import CameraRig from "./CameraRig.tsx";
import { BombBurst, GoldDust, TurnRing } from "./Effects.tsx";
import { BottomCards, HumanHand, OpponentHand } from "./Hands.tsx";
import Nameplates from "./Nameplates.tsx";
import SeatAvatar from "./SeatAvatar.tsx";
import Table from "./Table.tsx";
import TrickArea from "./TrickArea.tsx";

export default function Scene({ tier }: { tier: QualityTier }) {
  const phase = useGame((s) => s.phase);
  const round = useGame((s) => s.round);
  const dealSeq = useGame((s) => s.dealSeq);
  const inGame = phase !== "menu";

  return (
    <>
      <color attach="background" args={["#110705"]} />
      <fog attach="fog" args={["#150906", 32, 72]} />

      <ambientLight intensity={0.62} color="#fff0dd" />
      <hemisphereLight args={["#ffe1b8", "#2a0d08", 0.5]} />
      <directionalLight
        position={[5.5, 16, 8.5]}
        intensity={2.45}
        color="#fff4e2"
        castShadow={tier.shadows}
        shadow-mapSize={[tier.shadowMapSize, tier.shadowMapSize]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={1}
        shadow-camera-far={42}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <pointLight position={[-8.5, 7.5, 3.5]} intensity={26} distance={30} decay={2} color="#ffb45e" />
      <pointLight position={[8.5, 6.5, -3]} intensity={18} distance={28} decay={2} color="#ff6b52" />
      <pointLight position={[0, 9.5, 4]} intensity={10} distance={24} decay={2} color="#ffe1b0" />

      <Suspense fallback={null}>
        <Table />
      </Suspense>
      <CameraRig />
      <GoldDust />

      {inGame ? (
        <>
          <SeatAvatar seat={1} />
          <SeatAvatar seat={2} />
          <Nameplates />
          <HumanHand />
          <OpponentHand seat={1} round={round} dealSeq={dealSeq} />
          <OpponentHand seat={2} round={round} dealSeq={dealSeq} />
          <BottomCards />
          <TrickArea />
          <TurnRing />
          <BombBurst />
        </>
      ) : null}

      {tier.post ? (
        <EffectComposer multisampling={tier.multisampling}>
          <Bloom intensity={0.3} luminanceThreshold={0.88} luminanceSmoothing={0.22} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.55} />
        </EffectComposer>
      ) : null}
    </>
  );
}
