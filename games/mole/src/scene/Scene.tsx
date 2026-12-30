/** 3D 场景总装：花圃、背景、九宫格地鼠、大木槌、特效、镜头（含震屏）与后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { BED_HALF } from "./layout";
import { BED_Y } from "./layout";
import { SPACING } from "../game/constants";
import { hover, setHover } from "../game/hover";
import { input, getEngine, tickSession } from "../game/session";
import { useGameStore } from "../game/store";
import { Backdrop } from "./Backdrop";
import { debugCam } from "./debugCam";
import { Effects } from "./Effects";
import { GardenBed } from "./GardenBed";
import { Hammer } from "./Hammer";
import { MoleViews } from "./MoleViews";

export const POST_ENABLED =
  typeof window !== "undefined" &&
  !(window.matchMedia?.("(pointer: coarse)").matches ?? false) &&
  new URLSearchParams(window.location.search).get("post") !== "0";

const CAM = { x: 0, y: 6.15, z: 9.55, lookX: 0, lookY: 1.25, lookZ: -0.9 };

function nearestSlot(x: number, z: number): number {
  const col = Math.max(0, Math.min(2, Math.round(x / SPACING + 1)));
  const row = Math.max(0, Math.min(2, Math.round(z / SPACING + 1)));
  return row * 3 + col;
}

function SessionTicker() {
  useFrame((_, delta) => {
    tickSession(delta);
  });
  return null;
}

function CameraRig() {
  const { camera } = useThree();
  const look = useMemo(() => new THREE.Vector3(), []);
  debugCam.camera = camera as THREE.PerspectiveCamera;
  useFrame((state) => {
    const e = getEngine();
    const t = state.clock.elapsedTime;
    const phase = useGameStore.getState().phase;
    const menu = phase === "menu" || !e;
    // 待机时镜头缓慢起伏，开局时更贴近花圃
    const baseX = menu ? Math.sin(t * 0.22) * 0.35 : 0;
    const baseY = (menu ? CAM.y + 0.55 : CAM.y) + Math.sin(t * 0.5) * 0.04;
    const baseZ = (menu ? CAM.z + 0.7 : CAM.z) + Math.cos(t * 0.37) * 0.06;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    if (e && e.shake > 0) {
      const k = e.shake * e.shake;
      sx = Math.sin(t * 57 + 1.3) * 0.16 * k;
      sy = Math.sin(t * 71 + 0.4) * 0.12 * k;
      sz = Math.sin(t * 63 + 2.1) * 0.1 * k;
    }
    camera.position.set(baseX + sx, baseY + sy, baseZ + sz);
    look.set(CAM.lookX + sx * 0.6, CAM.lookY + sy * 0.6, CAM.lookZ);
    camera.lookAt(look);
  });
  return null;
}

function Lights() {
  const dir = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  return (
    <>
      <ambientLight intensity={0.34} color="#fff0dc" />
      <hemisphereLight args={["#cfe6ff", "#74763f", 0.62]} />
      <directionalLight
        ref={dir}
        position={[6.5, 13, 8.5]}
        target={target}
        intensity={2.5}
        color="#ffedc6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7.5}
        shadow-camera-right={7.5}
        shadow-camera-top={7.5}
        shadow-camera-bottom={-7.5}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0004}
        shadow-normalBias={0.035}
      />
      <directionalLight position={[-7, 6, 6]} intensity={0.45} color="#b9d6ff" />
      <primitive object={target} position={[0, 0.3, 0.2]} />
    </>
  );
}

/** 花圃上方的透明拾取平面：鼠标移动 → 高亮最近的地洞，点击 / 触屏 → 敲锤；右键 → 星锤狂热 */
function PointerPlane() {
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    setHover(nearestSlot(e.point.x, e.point.z), true);
  };
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const phase = useGameStore.getState().phase;
    if (e.button === 2 || (e.nativeEvent as PointerEvent).pointerType === "mouse" && e.button === 2) {
      if (phase === "playing") input.frenzy = true;
      return;
    }
    const slot = nearestSlot(e.point.x, e.point.z);
    setHover(slot, true);
    if (phase === "playing") input.swingSlot = slot;
  };
  const onLeave = () => {
    if (hover.pointer) setHover(-1, true);
  };
  return (
    <mesh position={[0, BED_Y + 0.06, 0]} rotation-x={-Math.PI / 2} onPointerMove={onMove} onPointerDown={onDown} onPointerLeave={onLeave}>
      <planeGeometry args={[BED_HALF * 2, BED_HALF * 2]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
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
  return (
    <>
      <SessionTicker />
      <CameraRig />
      <color attach="background" args={["#a9d6f2"]} />
      <Lights />
      <Backdrop />
      <GardenBed />
      <PointerPlane />
      <MoleViews />
      <Hammer />
      <Effects />
      {debug ? <QaProbe /> : null}
      {POST_ENABLED ? (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.32} luminanceThreshold={1.0} luminanceSmoothing={0.3} mipmapBlur radius={0.62} />
          <Vignette eskil={false} offset={0.26} darkness={0.36} />
        </EffectComposer>
      ) : null}
    </>
  );
}
