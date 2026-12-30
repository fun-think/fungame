/** 场景总装：镜头（节拍呼吸 / FEVER 推近 / 星拍脉冲）、灯光、舞台、乐队、轨道、音符、特效与后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { HIGHWAY_Y, LANE_COLORS, RECEPTOR_Z } from "../game/constants";
import { getEngine, getSongTime, starPulse, tickSession } from "../game/session";
import { useGameStore } from "../game/store";
import { Backdrop } from "./Backdrop";
import { Band } from "./Band";
import { Effects } from "./Effects";
import { Highway } from "./Highway";
import { debugCam } from "./debugCam";
import { CAM, HIGHWAY_HALF } from "./layout";
import { Notes } from "./Notes";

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

const tmpV = new THREE.Vector3();

function CameraRig() {
  const { camera, size } = useThree();
  const look = useMemo(() => new THREE.Vector3(CAM.lookX, CAM.lookY, CAM.lookZ), []);
  const lastCss = useRef({ w: 0, h: 0 });
  useFrame((state) => {
    const cam = camera as THREE.PerspectiveCamera;
    debugCam.camera = cam;
    const t = state.clock.elapsedTime;
    const e = getEngine();
    const phase = useGameStore.getState().phase;
    const menu = phase === "menu" || !e;
    const fever = !!e && e.feverActive;
    const songT = getSongTime();
    const beat = e ? (songT * e.chart.bpm) / 60 : t * 1.6;
    const bounce = Math.abs(Math.sin(Math.PI * beat));

    // 星拍脉冲
    const starK = performance.now() / 1000 - starPulse.at;
    const star = starK >= 0 && starK < 0.6 ? Math.sin((starK / 0.6) * Math.PI) : 0;

    const baseY = menu ? CAM.y + 0.45 : CAM.y;
    const baseZ = menu ? CAM.z + 0.65 : CAM.z;
    const push = fever ? -0.35 : 0;
    const y = baseY + Math.sin(t * 0.45) * 0.05 + bounce * (menu ? 0.02 : 0.035) + star * 0.22;
    const x = (menu ? Math.sin(t * 0.22) * 0.4 : Math.sin(t * 0.3) * 0.08) + star * Math.sin(t * 40) * 0.05;
    const z = baseZ + push + Math.cos(t * 0.36) * 0.05 - star * 0.25;
    cam.position.set(x, y, z);
    cam.lookAt(look.x, look.y + (fever ? 0.12 : 0) + star * 0.1, look.z);
    const targetFov = CAM.fov + (fever ? 2.2 : 0) + star * 3.2 + (menu ? -1.0 : 0);
    cam.fov += (targetFov - cam.fov) * 0.12;
    cam.updateProjectionMatrix();

    // 触摸区对齐：把轨道底部两个边缘投影到屏幕像素，写到 CSS 变量
    if (lastCss.current.w !== size.width || lastCss.current.h !== size.height) {
      lastCss.current = { w: size.width, h: size.height };
      const root = document.documentElement;
      tmpV.set(-HIGHWAY_HALF - 0.12, HIGHWAY_Y + 0.1, RECEPTOR_Z).project(cam);
      const lx = (tmpV.x * 0.5 + 0.5) * size.width;
      tmpV.set(HIGHWAY_HALF + 0.12, HIGHWAY_Y + 0.1, RECEPTOR_Z).project(cam);
      const rx = (tmpV.x * 0.5 + 0.5) * size.width;
      tmpV.set(0, HIGHWAY_Y + 0.1, RECEPTOR_Z).project(cam);
      const cy = (-tmpV.y * 0.5 + 0.5) * size.height;
      root.style.setProperty("--lane-l", `${Math.round(lx)}px`);
      root.style.setProperty("--lane-w", `${Math.round(rx - lx)}px`);
      root.style.setProperty("--lane-top", `${Math.round(Math.max(0, cy - 120))}px`);
    }
  });
  return null;
}

function Lights() {
  return (
    <>
      <hemisphereLight args={["#8f7dff", "#1b103c", 0.72]} />
      <ambientLight intensity={0.18} color="#7a6ae0" />
      <directionalLight
        position={[4.5, 11, 8.5]}
        intensity={1.8}
        color="#f0e6ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
      <directionalLight position={[-6, 6.5, -9]} intensity={0.85} color="#ff6ad5" />
      <directionalLight position={[7, 4, -7]} intensity={0.62} color="#35e0ff" />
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

export function GameScene() {
  const debug = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");
  void LANE_COLORS;
  return (
    <>
      <SessionTicker />
      <CameraRig />
      <color attach="background" args={["#0a0620"]} />
      <fogExp2 attach="fog" args={["#0b0726", 0.012]} />
      <Lights />
      <Backdrop />
      <Band />
      <Highway />
      <Notes />
      <Effects />
      {debug ? <QaProbe /> : null}
      {POST_ENABLED ? (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.62} luminanceThreshold={0.86} luminanceSmoothing={0.32} mipmapBlur radius={0.72} />
          <Vignette eskil={false} offset={0.22} darkness={0.48} />
        </EffectComposer>
      ) : null}
    </>
  );
}
