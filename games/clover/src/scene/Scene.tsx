/** 3D 场景总装：背景视差、关卡方块、机关、主角 / 敌人 / 金币 / 道具、特效、侧视跟随相机、灯光与后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { LevelDef } from "../game/levels";
import { getEngine, tickSession } from "../game/session";
import { Backdrop } from "./Backdrop";
import { Effects } from "./Effects";
import { CoinViews, EnemyViews, ItemViews, PlayerView } from "./GameEntities";
import { LevelView } from "./LevelView";
import { Checkpoints, Flagpole, Movers, Spikes, Springs } from "./StageDecor";

export const POST_ENABLED =
  typeof window !== "undefined" &&
  !(window.matchMedia?.("(pointer: coarse)").matches ?? false) &&
  new URLSearchParams(window.location.search).get("post") !== "0";

function SessionTicker() {
  useFrame((_, delta) => {
    tickSession(delta);
  });
  return null;
}

function CameraRig() {
  const { camera } = useThree();
  const smooth = useRef({ x: -1, y: -1, init: false });
  useFrame((_, rawDt) => {
    const e = getEngine();
    if (!e) return;
    const dt = Math.min(rawDt, 0.05);
    const p = e.player;
    const s = smooth.current;
    const halfView = 10.2;
    const targetX = THREE.MathUtils.clamp(p.x + p.facing * 1.1 + p.vx * 0.1, halfView, Math.max(halfView, e.level.width - halfView));
    const targetY = THREE.MathUtils.clamp(p.y + 2.7, 6.1, 14.6);
    if (!s.init || Math.abs(s.x - targetX) > 14 || Math.abs(s.y - targetY) > 12) {
      s.x = targetX;
      s.y = targetY;
      s.init = true;
    } else {
      s.x += (targetX - s.x) * (1 - Math.exp(-5.2 * dt));
      s.y += (targetY - s.y) * (1 - Math.exp(-3.6 * dt));
    }
    camera.position.set(s.x, s.y + 2.2, 17.0);
    camera.lookAt(s.x, s.y - 0.35, 0);
  });
  return null;
}

function Lights() {
  const dir = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const e = getEngine();
    if (!e || !dir.current) return;
    const cx = e.player.x;
    dir.current.position.set(cx + 7, 18, 13);
    target.position.set(cx, 3.5, 0);
    target.updateMatrixWorld();
  });
  return (
    <>
      <ambientLight intensity={0.42} color="#eaf3ff" />
      <hemisphereLight args={["#cfe6ff", "#7fa36e", 0.62]} />
      <directionalLight
        ref={dir}
        target={target}
        intensity={2.35}
        color="#fff2d6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={15}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={55}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <primitive object={target} />
    </>
  );
}

/** QA / 调试：?debug=1 时每帧写入 window.__clFrame 渲染统计 */
function QaProbe() {
  const acc = useRef({ frames: 0, t0: 0, fps: 0 });
  useFrame((state) => {
    const gl = state.gl;
    gl.info.autoReset = false;
    const a = acc.current;
    a.frames++;
    const now = state.clock.elapsedTime;
    if (!a.t0) a.t0 = now;
    if (now - a.t0 >= 1) {
      a.fps = a.frames / (now - a.t0);
      a.frames = 0;
      a.t0 = now;
    }
    (window as unknown as { __clFrame?: unknown }).__clFrame = {
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      fps: Math.round(a.fps * 10) / 10,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
    };
    gl.info.reset();
  });
  return null;
}

export function GameScene({ level }: { level: LevelDef }) {
  const debug = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");
  return (
    <>
      <SessionTicker />
      <CameraRig />
      <color attach="background" args={["#9fd4f5"]} />
      <Lights />
      <Backdrop theme={level.theme} level={level} />
      <LevelView level={level} />
      <Movers level={level} />
      <Springs level={level} />
      <Spikes level={level} />
      <Checkpoints level={level} />
      <Flagpole level={level} />
      <CoinViews />
      <ItemViews />
      <EnemyViews level={level} />
      <PlayerView />
      <Effects />
      {debug ? <QaProbe /> : null}
      {POST_ENABLED ? (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.3} luminanceThreshold={0.98} luminanceSmoothing={0.3} mipmapBlur radius={0.6} />
          <Vignette eskil={false} offset={0.24} darkness={0.38} />
        </EffectComposer>
      ) : null}
    </>
  );
}
