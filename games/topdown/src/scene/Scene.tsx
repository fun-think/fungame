/** 3D 场景总装：会话步进、俯视 2.5D 跟随相机（震屏 / 爆冲变焦）、灯光阴影、战场实体、特效与后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { getEngine, tickSession } from "../game/session";
import { useGameStore } from "../game/store";
import { Arena } from "./Arena";
import { debugCam } from "./debugCam";
import { Effects } from "./Effects";
import { EnemyField } from "./EnemyField";
import { Hero, OrbitBlades } from "./Hero";
import { CAMERA, DEBUG, LOW_QUALITY, POST_ENABLED } from "./layout";
import { Pickups } from "./Pickups";
import { Projectiles } from "./Projectiles";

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
    const glNow = gl;
    glNow.info.autoReset = false;
    const a = acc.current;
    a.t += delta;
    a.frames += 1;
    if (a.t >= 0.5) {
      const w = window as unknown as { __clFrame?: Record<string, number> };
      w.__clFrame = {
        fps: +(a.frames / a.t).toFixed(1),
        calls: glNow.info.render.calls,
        triangles: glNow.info.render.triangles,
        geometries: glNow.info.memory.geometries,
        textures: glNow.info.memory.textures,
      };
      a.t = 0;
      a.frames = 0;
    }
    glNow.info.reset();
  });
  return null;
}

function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  debugCam.camera = camera;
  const cur = useRef(new THREE.Vector3());
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const fov = useRef(CAMERA.fov);
  const bossPull = useRef(1);

  useFrame((state, delta) => {
    const e = getEngine();
    const phase = useGameStore.getState().phase;
    const t = state.clock.elapsedTime;
    const dt = Math.min(0.05, delta);
    const aspect = size.width / Math.max(1, size.height);
    let pullTarget = aspect > 1.95 ? 1.035 : 1;

    if (!e || phase === "menu") {
      // slow drifting orbit behind the title key art
      tmp.set(Math.sin(t * 0.07) * 3.2, 0, Math.cos(t * 0.05) * 2.2 - 1);
      cur.current.lerp(tmp, 1 - Math.exp(-1.6 * dt));
    } else {
      const p = e.player;
      const boss = e.activeBoss;
      const speed = Math.hypot(p.vx, p.vz);
      const la = Math.min(1, speed / 6.4) * CAMERA.lookAhead;
      let lx = p.x + (speed > 0.2 ? (p.vx / speed) * la : 0);
      let lz = p.z + (speed > 0.2 ? (p.vz / speed) * la : 0);
      if (boss) {
        // frame both the hero and the boss, and pull back for readability
        lx = p.x * 0.6 + boss.x * 0.4;
        lz = p.z * 0.6 + boss.z * 0.4;
        pullTarget *= boss.isFinalBoss ? 1.3 : 1.18;
      }
      const lr = Math.hypot(lx, lz);
      if (lr > CAMERA.arenaClamp) {
        lx *= CAMERA.arenaClamp / lr;
        lz *= CAMERA.arenaClamp / lr;
      }
      tmp.set(lx, 0, lz);
      cur.current.lerp(tmp, 1 - Math.exp(-CAMERA.follow * dt));
    }
    bossPull.current += (pullTarget - bossPull.current) * (1 - Math.exp(-3.2 * dt));
    const pull = bossPull.current;

    const trauma = e ? e.trauma : 0;
    const k = trauma * trauma;
    const sx = Math.sin(t * 53.1 + 1.3) * 0.55 * k;
    const sy = Math.sin(t * 47.3 + 0.7) * 0.26 * k;
    const sz = Math.sin(t * 61.7 + 2.1) * 0.46 * k;
    camera.position.set(cur.current.x + sx, CAMERA.height * pull + sy, cur.current.z + CAMERA.back * pull + sz);
    camera.lookAt(cur.current.x + sx * 0.55, 0.35, cur.current.z + sz * 0.55);
    camera.rotation.z += Math.sin(t * 39.1 + 0.4) * 0.012 * k;

    const desired = CAMERA.fov + k * 2.8 + (e ? Math.min(1, e.ultFlash / 0.7) * 2.4 : 0);
    fov.current += (desired - fov.current) * (1 - Math.exp(-8 * dt));
    if (Math.abs(camera.fov - fov.current) > 0.01) {
      camera.fov = fov.current;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

function Lights() {
  const target = useMemo(() => new THREE.Object3D(), []);
  return (
    <>
      <hemisphereLight args={["#b4c0ff", "#321854", 1.08]} />
      <directionalLight
        position={[11, 19, 9]}
        target={target}
        intensity={2.35}
        color="#ffe7c6"
        castShadow
        shadow-mapSize-width={LOW_QUALITY ? 1024 : 2048}
        shadow-mapSize-height={LOW_QUALITY ? 1024 : 2048}
        shadow-camera-left={-21}
        shadow-camera-right={21}
        shadow-camera-top={21}
        shadow-camera-bottom={-21}
        shadow-camera-near={2}
        shadow-camera-far={55}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
      <directionalLight position={[-13, 9, -11]} intensity={0.9} color="#8f6bff" />
      <directionalLight position={[2, 7, 15]} intensity={0.42} color="#5eead4" />
      <primitive object={target} position={[0, 0, 0]} />
    </>
  );
}

export function GameScene() {
  return (
    <>
      <SessionTicker />
      <CameraRig />
      <color attach="background" args={["#100826"]} />
      <fog attach="fog" args={["#150b30", 27, 62]} />
      {DEBUG ? <FrameStats /> : null}
      <Lights />
      <Arena />
      <Pickups />
      <Projectiles />
      <EnemyField />
      <Hero />
      <OrbitBlades />
      <Effects />
      {POST_ENABLED ? (
        <EffectComposer multisampling={LOW_QUALITY ? 0 : 4}>
          <Bloom intensity={0.42} luminanceThreshold={1.12} luminanceSmoothing={0.2} mipmapBlur radius={0.5} />
          <Vignette eskil={false} offset={0.28} darkness={0.5} />
        </EffectComposer>
      ) : null}
    </>
  );
}
