/** 场景总装：会话步进、格斗相机（动态取景 / 震屏 / 必杀特写 / KO 慢镜）、灯光、两位斗士、特效与后处理 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { cameraFx, getEngine, tickSession } from "../game/session";
import { useGameStore } from "../game/store";
import { Character } from "./Character";
import { Effects } from "./Effects";
import { LOW } from "./Stage";
import { Stage, StageLights } from "./Stage";

export const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");
const POST_ENABLED = typeof window !== "undefined" && !new URLSearchParams(window.location.search).has("post=0");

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
      const w = window as unknown as { __fighterFrame?: Record<string, number> };
      w.__fighterFrame = {
        fps: +(a.frames / a.t).toFixed(1),
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      };
      a.t = 0;
      a.frames = 0;
    }
  });
  return null;
}

function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const lookX = useRef(0);
  const dist = useRef(6.6);
  const lookY = useRef(1.05);
  const camY = useRef(1.55);
  const fov = useRef(36);
  const tmp = useMemo(() => ({ x: 0, d: 6.6, y: 1.05, cy: 1.55, fov: 36 }), []);

  useFrame((state, delta) => {
    const e = getEngine();
    const phase = useGameStore.getState().phase;
    const t = state.clock.elapsedTime;
    const dt = Math.min(0.05, delta);
    const aspect = Math.max(0.6, size.width / Math.max(1, size.height));
    const tanV = Math.tan(THREE.MathUtils.degToRad(36) / 2);
    const halfWTan = tanV * aspect;

    if (!e || phase === "menu") {
      tmp.x = Math.sin(t * 0.18) * 1.4;
      tmp.y = 1.25;
      tmp.cy = 1.7 + Math.sin(t * 0.23) * 0.1;
      tmp.d = 8.8;
      tmp.fov = 36;
    } else {
      const [a, b] = e.fighters;
      const sep = Math.abs(a.x - b.x);
      const midX = (a.x + b.x) / 2;
      const jumpY = Math.max(a.y, b.y);
      // 取景宽度：近身特写、远距离自动拉远
      const wantW = Math.max(6.2, sep + 3.9 + (aspect < 1.3 ? 1.6 : 0));
      tmp.d = wantW / (2 * halfWTan);
      tmp.x = THREE.MathUtils.clamp(midX * 0.9, -3.4, 3.4);
      tmp.y = 1.02 + jumpY * 0.22;
      tmp.cy = 1.5 + jumpY * 0.12;
      tmp.fov = 36;

      // 超必杀：镜头推近出招者 / 连击特写
      if (e.superFreeze > 0) {
        const s = e.fighters[e.superSide];
        const k = 1 - e.superFreeze / 54;
        tmp.x = THREE.MathUtils.lerp(tmp.x, s.x * 0.8 + s.facing * 0.2, 0.55 * Math.min(1, k * 2.4));
        tmp.d *= 0.78;
        tmp.cy = 1.32;
        tmp.y = 1.12;
        tmp.fov = 33;
      } else {
        const sf = a.state === "super" ? a : b.state === "super" ? b : null;
        if (sf) {
          const opp = e.fighters[1 - sf.side];
          const k = sf.superStep === "flurry" || sf.superStep === "finish" ? 1 : sf.superStep === "rush" ? 0.5 : 0;
          tmp.x = THREE.MathUtils.lerp(tmp.x, (sf.x + opp.x) / 2, k * 0.9);
          tmp.d *= 1 - 0.28 * k;
          tmp.cy = 1.3;
          tmp.y = THREE.MathUtils.lerp(1.02, 0.98, k);
          tmp.fov = 32;
        }
      }

      // KO 特写
      if (e.phase === "ko") {
        const w = e.roundWinner;
        const focus = e.roundReason === "time" ? (w !== null ? e.fighters[w] : a) : (w !== null ? e.fighters[1 - w] : a);
        tmp.x = THREE.MathUtils.lerp(tmp.x, THREE.MathUtils.clamp(focus.x * 0.85, -3.4, 3.4), 0.5);
        tmp.d *= e.roundReason === "time" ? 0.95 : 0.9;
        tmp.cy = 1.36;
        tmp.y = 0.95;
        tmp.fov = 34;
      }
      // 胜利姿势特写
      if (e.phase === "matchOver") {
        const w = e.matchWinner ?? 0;
        const win = e.fighters[w];
        tmp.x = THREE.MathUtils.clamp(win.x * 0.85, -3.4, 3.4) + win.facing * 0.2;
        tmp.d = Math.min(tmp.d, 5.8);
        tmp.cy = 1.42;
        tmp.y = 1.12;
        tmp.fov = 34;
      }
    }

    const k = 1 - Math.exp(-(phase === "playing" ? 4.2 : 2.4) * dt);
    lookX.current += (tmp.x - lookX.current) * k;
    dist.current += (tmp.d - dist.current) * (1 - Math.exp(-3.0 * dt));
    lookY.current += (tmp.y - lookY.current) * k;
    camY.current += (tmp.cy - camY.current) * k;
    fov.current += (tmp.fov - fov.current) * (1 - Math.exp(-5 * dt));

    // 震屏（trauma 平方衰减）
    cameraFx.trauma = Math.max(0, cameraFx.trauma - dt * 2.1);
    const tr = cameraFx.trauma;
    const sh = tr * tr;
    const sx = Math.sin(t * 57.3 + 1.1) * 0.24 * sh;
    const sy = Math.sin(t * 49.7 + 0.4) * 0.18 * sh;
    const roll = Math.sin(t * 43.1 + 0.8) * 0.014 * sh;

    camera.position.set(lookX.current + sx, camY.current + sy, dist.current);
    camera.lookAt(lookX.current + sx * 0.4, lookY.current + sy * 0.3, 0);
    camera.rotation.z += roll;
    if (Math.abs(camera.fov - fov.current) > 0.02) {
      camera.fov = fov.current;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

export function GameScene() {
  return (
    <>
      <SessionTicker />
      <CameraRig />
      <color attach="background" args={["#1a0a22"]} />
      <fog attach="fog" args={["#3a1830", 17, 42]} />
      {DEBUG ? <FrameStats /> : null}
      <StageLights />
      <Stage />
      <Character side={0} />
      <Character side={1} />
      <Effects />
      {POST_ENABLED ? (
        <EffectComposer multisampling={LOW ? 0 : 4}>
          <Bloom intensity={0.5} luminanceThreshold={1.05} luminanceSmoothing={0.22} mipmapBlur radius={0.62} />
          <Vignette eskil={false} offset={0.26} darkness={0.52} />
        </EffectComposer>
      ) : null}
    </>
  );
}
