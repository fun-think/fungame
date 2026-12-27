// 场景装配：灯光与环境反射、物理世界、固定俯视相机、后处理。
// 环境反射只用本地 Lightformer，不拉远端 HDR。

import { Environment, Lightformer } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Suspense, useEffect } from "react";
import { PHYS } from "../game/config.ts";
import { useGame } from "../game/store.ts";
import Balls from "./Balls.tsx";
import Cue from "./Cue.tsx";
import ShotDriver from "../physics/ShotDriver.tsx";
import TableColliders from "../physics/TableColliders.tsx";
import TableVisual from "./TableVisual.tsx";

/**
 * 俯视机位高度：台桌与球按同一比例累计放大 44%，等价于把固定相机拉近 1/1.44，
 * 这样物理尺寸（config 里的真实米制）与导出的台桌 GLB 都无需改动。
 * 再拉近会在窗口比例较窄时裁掉台面长边，2.6 / 1.44 是 16:9 下的下限。
 */
export const CAMERA_Y = 2.6 / 1.44;

/** 固定正俯视相机：up 取 -Z（横屏）或 +X（竖屏），否则视线与默认 up 平行会让 lookAt 退化 */
function TopCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const portrait = aspect < 0.85;
    // 竖屏时把球桌长边竖过来，并按屏幕比例拉远相机，保证整张球桌（2.6 × 1.44）完整可见
    camera.up.set(portrait ? 1 : 0, 0, portrait ? 0 : -1);
    const tanHalf = Math.tan((50 * Math.PI) / 360);
    const visibleHeight = portrait
      ? Math.max(2.86, 1.72 / aspect)
      : Math.max(1.72, 2.86 / aspect);
    const distance = visibleHeight / (2 * tanHalf);
    camera.position.set(0, distance, 0);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

export default function Scene() {
  const phase = useGame((s) => s.phase);
  // 暂停只用于菜单与结束：暂停期 rapier 不同步 mesh，摆球会看不到位移
  const paused = phase === "menu" || phase === "over";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useGame.getState().cancelCharge();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <color attach="background" args={["#0b0d11"]} />
      <fog attach="fog" args={["#0b0d11", 4.5, 9]} />
      <ambientLight intensity={0.4} />
      <directionalLight
        position={[1.6, 2.6, 1.2]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-2.4}
        shadow-camera-right={2.4}
        shadow-camera-top={1.8}
        shadow-camera-bottom={-1.8}
        shadow-camera-near={0.1}
        shadow-camera-far={8}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
      />
      <Environment frames={1} resolution={128}>
        <Lightformer intensity={3} position={[0, 2.2, 0]} rotation-x={Math.PI / 2} scale={[3, 1.6, 1]} />
        <Lightformer intensity={1.2} position={[-2, 1, 1.5]} rotation-y={Math.PI / 3} scale={[2, 1, 1]} />
        <Lightformer intensity={1.2} position={[2, 1, -1.5]} rotation-y={-Math.PI / 3} scale={[2, 1, 1]} />
      </Environment>

      <Suspense fallback={null}>
        <Physics paused={paused} timeStep={PHYS.timeStep}>
          <TableVisual />
          <TableColliders />
          <Balls />
          <Cue />
          <ShotDriver />
        </Physics>
      </Suspense>

      <TopCamera />

      <EffectComposer>
        <Bloom intensity={0.3} luminanceThreshold={0.85} luminanceSmoothing={0.2} />
        <Vignette offset={0.28} darkness={0.72} />
      </EffectComposer>
    </>
  );
}
