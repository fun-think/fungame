/** 3D 场景总装：会话步进、时间推进与光照、天空 / 海洋 / 岛屿 / 植被 / 据点 / 敌人 / 玩家 / 特效 / 后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { OUTPOST_ORDER } from "../game/config";
import { getEngine, tickSession } from "../game/session";
import { useGameStore } from "../game/store";
import { Effects } from "./Effects";
import { Enemies } from "./Enemies";
import { applyEnv, ENV } from "./env";
import { Foliage } from "./Foliage";
import { Island } from "./Island";
import { DEBUG, LOW_QUALITY, POST_ENABLED } from "./layout";
import { Ocean } from "./Ocean";
import { Outposts } from "./Outposts";
import { PlayerRig } from "./PlayerRig";
import { Sky } from "./Sky";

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
    gl.info.autoReset = false;
    const a = acc.current;
    a.t += delta;
    a.frames += 1;
    if (a.t >= 0.5) {
      const w = window as unknown as { __islandFrame?: Record<string, number> };
      w.__islandFrame = {
        fps: +(a.frames / a.t).toFixed(1),
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      };
      a.t = 0;
      a.frames = 0;
    }
    gl.info.reset();
  });
  return null;
}

function EnvMap() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.34;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function EnvController() {
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const lightTarget = useMemo(() => new THREE.Object3D(), []);
  const tod = useRef(0.12);

  useMemo(() => {
    scene.fog = new THREE.Fog("#c4e6f1", 85, 620);
  }, [scene]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    ENV.uTime.value += dt;
    const st = useGameStore.getState();
    const e = getEngine();
    let target = 0.12;
    if (e && st.phase !== "menu") {
      let lib = 0;
      for (const id of OUTPOST_ORDER) if (e.outposts[id].liberated) lib++;
      target = 0.12 + 0.88 * (lib / 4);
    }
    tod.current += (target - tod.current) * (1 - Math.exp(-0.35 * dt));
    applyEnv(tod.current);

    const sun = sunRef.current;
    const hemi = hemiRef.current;
    const menu = !e || st.phase === "menu";
    const fx = menu ? 6 : e!.player.x;
    const fz = menu ? 6 : e!.player.z;
    if (sun) {
      sun.position.set(fx + ENV.uSunDir.value.x * 90, ENV.uSunDir.value.y * 90, fz + ENV.uSunDir.value.z * 90);
      sun.color.copy(ENV.uSunColor.value);
      sun.intensity = ENV.sunI;
      sun.target = lightTarget;
      lightTarget.position.set(fx, 0, fz);
      lightTarget.updateMatrixWorld();
    }
    if (hemi) {
      hemi.color.copy(ENV.hemiSky);
      hemi.groundColor.copy(ENV.hemiGround);
      hemi.intensity = ENV.hemiI;
    }
    if (scene.fog) {
      (scene.fog as THREE.Fog).color.copy(ENV.uFog.value);
    }
  });

  return (
    <>
      <primitive object={lightTarget} />
      <hemisphereLight ref={hemiRef} args={["#bfe6ff", "#5d7a4a", 0.9]} />
      <directionalLight
        ref={sunRef}
        castShadow
        position={[36, 84, 40]}
        intensity={2.4}
        color="#fff4dc"
        shadow-mapSize-width={LOW_QUALITY ? 1024 : 2048}
        shadow-mapSize-height={LOW_QUALITY ? 1024 : 2048}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={58}
        shadow-camera-bottom={-58}
        shadow-camera-near={5}
        shadow-camera-far={260}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
    </>
  );
}

export function GameScene() {
  return (
    <>
      <color attach="background" args={["#c4e6f1"]} />
      <SessionTicker />
      {DEBUG ? <FrameStats /> : null}
      <EnvController />
      <EnvMap />
      <Sky />
      <Ocean />
      <Island />
      <Foliage />
      <Outposts />
      <Enemies />
      <Effects />
      <PlayerRig />
      {POST_ENABLED ? (
        <EffectComposer multisampling={LOW_QUALITY ? 0 : 4}>
          <Bloom intensity={0.55} luminanceThreshold={0.86} luminanceSmoothing={0.24} mipmapBlur radius={0.55} />
          <Vignette eskil={false} offset={0.28} darkness={0.5} />
        </EffectComposer>
      ) : null}
    </>
  );
}
