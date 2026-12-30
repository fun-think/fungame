/** 3D 场景总装：镜头运镜（待机漂移 / 对局框景 / 指针视差 / 震屏）、灯光阴影、后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { tickSession, cameraKick } from "../game/session";
import { useGameStore } from "../game/store";
import { Backdrop } from "./Backdrop";
import { Board } from "./Board";
import { debugCam } from "./debugCam";
import { Effects } from "./Effects";
import { boardExtents, LOW_QUALITY } from "./layout";
import { PathRibbon } from "./PathRibbon";
import { MENU_COLS, MENU_ROWS, TileField } from "./TileField";

export { LOW_QUALITY };

export const POST_ENABLED =
  typeof window !== "undefined" &&
  !(window.matchMedia?.("(pointer: coarse)").matches ?? false) &&
  new URLSearchParams(window.location.search).get("post") !== "0";

const FOV = 38;
const ELEV = (51 * Math.PI) / 180;

function frameFor(cols: number, rows: number, aspect: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  const ext = boardExtents(cols, rows);
  const tanV = Math.tan((FOV * Math.PI) / 360);
  const widthNeeded = ext.padW + 0.7;
  const depthNeeded = ext.padD + 2.0;
  const safetyW = 1.055;
  const safetyD = 1.08;
  const dH = (widthNeeded * 0.5 * safetyW) / (tanV * Math.max(0.6, aspect));
  const dV = (depthNeeded * 0.5 * Math.sin(ELEV) * safetyD) / tanV + depthNeeded * 0.5 * Math.cos(ELEV) + 0.6;
  const dist = Math.max(dH, dV);
  // 视线略向后移 → 棋盘整体在画面中略偏下，给顶部 HUD 留出空间
  outLook.set(0, 0.3, -0.45);
  outPos.set(0, outLook.y + dist * Math.sin(ELEV), outLook.z + dist * Math.cos(ELEV));
}

function SessionTicker() {
  useFrame((_, delta) => {
    tickSession(delta);
  });
  return null;
}

function CameraRig() {
  const { camera, size } = useThree();
  debugCam.camera = camera as THREE.PerspectiveCamera;
  const cur = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), init: false }), []);
  const tgt = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), menuPos: new THREE.Vector3(), menuLook: new THREE.Vector3() }), []);

  useFrame((state, rawDelta) => {
    // 低帧率设备（软件渲染 / 低端机）用真实帧间隔收敛，避免镜头长时间悬在菜单环绕机位
    const dt = Math.min(rawDelta, 0.25);
    const t = state.clock.elapsedTime;
    const s = useGameStore.getState();
    const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
    const menu = s.phase === "menu";
    const cols = menu ? MENU_COLS : s.cols;
    const rows = menu ? MENU_ROWS : s.rows;

    frameFor(cols, rows, aspect, tgt.pos, tgt.look);
    if (menu) {
      // 主菜单：围绕玉案缓慢环绕（菜单淡出 / 返回时露出）
      const yaw = Math.sin(t * 0.09) * 0.36 + 0.12;
      const dx = tgt.pos.x - tgt.look.x;
      const dz = tgt.pos.z - tgt.look.z;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      tgt.menuPos.set(tgt.look.x + dx * cos - dz * sin, tgt.pos.y + 0.55 + Math.sin(t * 0.35) * 0.25, tgt.look.z + dx * sin + dz * cos);
      tgt.menuLook.set(tgt.look.x, tgt.look.y + 0.15, tgt.look.z);
    }

    const desiredPos = menu ? tgt.menuPos : tgt.pos;
    const desiredLook = menu ? tgt.menuLook : tgt.look;

    // 指针视差 + 低幅呼吸摇摆
    if (!menu) {
      const px = state.pointer.x;
      const py = state.pointer.y;
      desiredPos.x += px * 0.28 + Math.sin(t * 0.33) * 0.06;
      desiredPos.y += -py * 0.14 + Math.sin(t * 0.47) * 0.035;
      desiredLook.x += px * 0.1;
    }

    if (!cur.init) {
      cur.pos.copy(desiredPos);
      cur.look.copy(desiredLook);
      cur.init = true;
    } else {
      const k = 1 - Math.exp(-dt * (menu ? 1.8 : 2.3));
      cur.pos.lerp(desiredPos, k);
      cur.look.lerp(desiredLook, k);
    }

    camera.position.copy(cur.pos);
    camera.lookAt(cur.look);

    // 镜头震动
    const kick = cameraKick.value;
    if (kick > 0.001) {
      cameraKick.value = Math.max(0, kick - dt * 2.3);
      const amp = kick * kick;
      camera.position.x += Math.sin(t * 61 + 0.7) * 0.16 * amp;
      camera.position.y += Math.sin(t * 73 + 1.9) * 0.12 * amp;
      camera.position.z += Math.sin(t * 57 + 2.6) * 0.08 * amp;
      camera.lookAt(cur.look.x + Math.sin(t * 67) * 0.06 * amp, cur.look.y + Math.sin(t * 79) * 0.05 * amp, cur.look.z);
    }
  });
  return null;
}

function Lights() {
  const shadowSize = LOW_QUALITY ? 1024 : 2048;
  return (
    <>
      <ambientLight intensity={0.52} color="#ffe9d4" />
      <hemisphereLight args={["#9fd4ff", "#4a2a1c", 0.62]} />
      <directionalLight
        position={[8, 16, 10]}
        intensity={2.65}
        color="#ffedc9"
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-bias={-0.00035}
        shadow-normalBias={0.045}
      />
      <directionalLight position={[-8, 7, -5]} intensity={0.85} color="#7fc8e8" />
      <directionalLight position={[-2, 5, 10]} intensity={0.3} color="#ffe0b0" />
    </>
  );
}

/** QA / 调试：?debug=1 时每帧写入 window.__clFrame 渲染统计。 */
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

function SceneBody({ debug }: { debug: boolean }) {
  const phase = useGameStore((s) => s.phase);
  const scols = useGameStore((s) => s.cols);
  const srows = useGameStore((s) => s.rows);
  const menu = phase === "menu";
  const cols = menu ? MENU_COLS : scols;
  const rows = menu ? MENU_ROWS : srows;
  return (
    <>
      <Backdrop cols={cols} rows={rows} />
      <Board cols={cols} rows={rows} />
      <TileField />
      <PathRibbon />
      <Effects />
      {debug ? <QaProbe /> : null}
      {POST_ENABLED ? (
        <EffectComposer multisampling={4}>
          <Bloom intensity={0.42} luminanceThreshold={0.95} luminanceSmoothing={0.3} mipmapBlur radius={0.62} />
          <Vignette eskil={false} offset={0.26} darkness={0.4} />
        </EffectComposer>
      ) : null}
    </>
  );
}

export function GameScene() {
  const debug = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");
  return (
    <>
      <SessionTicker />
      <CameraRig />
      <color attach="background" args={["#07161d"]} />
      <Lights />
      <SceneBody debug={debug} />
    </>
  );
}
