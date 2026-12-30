/** 3D 场景总装：会话推进、灯光阴影、回廊房间、敌人、玩家相机/武器、特效与后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { tickSession } from "../game/session";
import { Arena } from "./Arena";
import { Effects } from "./Effects";
import { EnemyRig } from "./EnemyRig";
import { DEBUG, LOW_QUALITY, POST_ENABLED } from "./layout";
import { PlayerRig } from "./PlayerRig";

function SessionTicker() {
  useFrame((_, delta) => {
    tickSession(delta);
  });
  return null;
}

function FrameStats() {
  const gl = useThree((s) => s.gl);
  const acc = useRef({ t: 0, frames: 0 });
  useFrame((_, delta) => {
    const a = acc.current;
    a.t += delta;
    a.frames += 1;
    if (a.t >= 0.5) {
      const w = window as unknown as { __riftFrame?: Record<string, number> };
      w.__riftFrame = {
        fps: +(a.frames / a.t).toFixed(1),
        calls: gl.info.render.calls,
        tris: gl.info.render.triangles,
        geo: gl.info.memory.geometries,
        tex: gl.info.memory.textures,
      };
      a.t = 0;
      a.frames = 0;
    }
  });
  return null;
}

function Lights() {
  return (
    <>
      <hemisphereLight args={["#8fc8ff", "#1a1026", 0.5]} />
      <directionalLight
        castShadow
        position={[9, 16, 7]}
        intensity={1.9}
        color="#cfe4ff"
        shadow-mapSize-width={LOW_QUALITY ? 1024 : 2048}
        shadow-mapSize-height={LOW_QUALITY ? 1024 : 2048}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-8, 6, -9]} intensity={0.35} color="#6f8cff" />
    </>
  );
}

export function GameScene() {
  return (
    <>
      <color attach="background" args={["#04060d"]} />
      <fog attach="fog" args={["#060a14", 18, 52]} />
      <SessionTicker />
      {DEBUG ? <FrameStats /> : null}
      <Lights />
      <Arena />
      <EnemyRig />
      <PlayerRig />
      <Effects />
      {POST_ENABLED ? (
        <EffectComposer multisampling={LOW_QUALITY ? 0 : 4}>
          <Bloom intensity={0.85} luminanceThreshold={1.0} luminanceSmoothing={0.22} mipmapBlur radius={0.62} />
          <Vignette eskil={false} offset={0.26} darkness={0.55} />
        </EffectComposer>
      ) : null}
    </>
  );
}
