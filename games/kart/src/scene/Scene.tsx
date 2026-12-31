/** 3D 场景总装：Canvas、逐帧会话推进、跟随光照与阴影、天空 / 赛道 / 布景 / 道具 / 车手 / 特效与后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { THEMES } from "../game/data";
import type { QualityTier } from "../game/quality";
import { getLiveEngine, tickSession } from "../game/session";
import { useGame } from "../game/store";
import { makeFrame, sampleFrame, type TrackRuntime } from "../game/spline";
import { CameraRig } from "./CameraRig";
import { Effects } from "./Effects";
import { ItemField } from "./ItemField";
import { Racers } from "./Racers";
import { Scenery } from "./Scenery";
import { Sky } from "./Sky";
import { TerrainView } from "./TerrainView";
import { Trackside } from "./Trackside";
import { TrackView } from "./TrackView";

const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

/** 轻量环境反射：让车漆、金属轮毂、水面与反光路面拥有高光层次 */
function EnvMap() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    let env: THREE.Texture | null = null;
    try {
      env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = env;
      scene.environmentIntensity = 0.42;
    } catch {
      // 忽略环境贴图失败
    }
    return () => {
      scene.environment = null;
      env?.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function SessionTicker() {
  useFrame((_, delta) => {
    tickSession(delta);
  });
  return null;
}

function Lights({ tr, tier, night }: { tr: TrackRuntime; tier: QualityTier; night: boolean }) {
  const theme = THEMES[tr.def.theme];
  const dir = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const fs = useMemo(() => makeFrame(), []);
  const sunDir = useMemo(() => new THREE.Vector3(theme.sunDir[0], theme.sunDir[1], theme.sunDir[2]).normalize(), [theme]);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (dir.current) dir.current.target = target;
    target.updateMatrixWorld();
  }, [target]);

  useFrame(() => {
    const d = dir.current;
    const engine = getLiveEngine();
    if (!d || !engine) return;
    const p = engine.racers[0];
    sampleFrame(tr, p.dist - 4, fs);
    tmp.set(fs.x, fs.y, fs.z);
    d.position.set(tmp.x + sunDir.x * 78, tmp.y + sunDir.y * 78, tmp.z + sunDir.z * 78);
    target.position.copy(tmp);
    target.updateMatrixWorld();
  });

  return (
    <>
      <ambientLight intensity={night ? 0.62 : 0.48} color={theme.ambient} />
      <hemisphereLight args={[theme.hemisphereSky, theme.hemisphereGround, night ? 0.85 : 0.72]} />
      <directionalLight
        ref={dir}
        position={[40, 70, 30]}
        intensity={night ? 1.85 : 2.35}
        color={theme.sun}
        castShadow={tier.shadows}
        shadow-mapSize-width={tier.shadowMapSize}
        shadow-mapSize-height={tier.shadowMapSize}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={190}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
      />
      <primitive object={target} />
      <directionalLight position={[-26, 20, -18]} intensity={night ? 0.65 : 0.5} color={theme.accent2} />
    </>
  );
}

function QaProbe() {
  const acc = useRef({ frames: 0, t0: 0, fps: 0 });
  useFrame((state) => {
    const gl = state.gl;
    gl.info.autoReset = false;
    const a = acc.current;
    a.frames += 1;
    const now = state.clock.elapsedTime;
    if (!a.t0) a.t0 = now;
    if (now - a.t0 >= 1) {
      a.fps = a.frames / (now - a.t0);
      a.frames = 0;
      a.t0 = now;
    }
    (window as unknown as { __kartFrame?: unknown }).__kartFrame = {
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

function GameWorld({ tier }: { tier: QualityTier }) {
  const engine = getLiveEngine();
  if (!engine) return null;
  const tr = engine.tr;
  const theme = THEMES[tr.def.theme];
  return (
    <>
      <SessionTicker />
      <CameraRig tr={tr} />
      <color attach="background" args={[theme.skyMid]} />
      <fog attach="fog" args={[theme.fog, 95, 470]} />
      <EnvMap />
      <Lights tr={tr} tier={tier} night={theme.night} />
      <Sky theme={theme} tr={tr} />
      <TerrainView tr={tr} theme={theme} />
      <TrackView tr={tr} theme={theme} />
      <Scenery tr={tr} theme={theme} />
      <Trackside tr={tr} theme={theme} tier={tier} />
      <ItemField tr={tr} engine={engine} />
      <Racers tr={tr} engine={engine} />
      <Effects theme={theme} tr={tr} />
      {DEBUG ? <QaProbe /> : null}
      {tier.post ? (
        <EffectComposer multisampling={tier.multisampling} enableNormalPass={false}>
          <Bloom intensity={0.36} luminanceThreshold={1.0} luminanceSmoothing={0.28} mipmapBlur radius={0.6} />
          <Vignette eskil={false} offset={0.28} darkness={0.32} />
        </EffectComposer>
      ) : null}
    </>
  );
}

/** 场景根：仅在非菜单阶段挂载；每场比赛通过 raceNonce 重新挂载 GameWorld。 */
export function Scene({ tier }: { tier: QualityTier }) {
  const nonce = useGame((s) => s.raceNonce);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(0, 12, 20);
  }, [camera]);
  return <GameWorld key={nonce} tier={tier} />;
}

export function SceneCanvas({ tier }: { tier: QualityTier }) {
  return (
    <Canvas
      shadows={tier.shadows}
      dpr={tier.dpr}
      camera={{ fov: 66, near: 0.3, far: 1600, position: [0, 10, 16] }}
      gl={{ antialias: tier.kind !== "software", powerPreference: "high-performance", alpha: false, stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.04;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
      }}
    >
      <Scene tier={tier} />
    </Canvas>
  );
}

export default SceneCanvas;
