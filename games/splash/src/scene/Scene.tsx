/** 3D 场景总装：逐帧会话推进、沿弯道滑行的追尾相机（速度 FOV / 竖屏拉远 / 弯道压弯侧倾 / 创伤震屏）、跟随玩家的灯光阴影、滑道世界、主角、障碍、收集物、特效与后处理。 */
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { MAX_SPEED, MIN_SPEED } from "../game/constants";
import { engine } from "../game/engine";
import { feel, MAX_TRAUMA_OFFSET, MAX_TRAUMA_ROLL, prefersReducedMotion, pseudoNoise } from "../game/feel";
import { tickSession } from "../game/session";
import { useGameStore } from "../game/store";
import { debugCam } from "./debugCam";
import { Effects } from "./Effects";
import { Flume } from "./Flume";
import { CAM, DEBUG, LOW_QUALITY, POST_ENABLED } from "./layout";
import { ObstacleField } from "./ObstacleField";
import { PickupField } from "./PickupField";
import { Player } from "./Player";
import { Sky } from "./Sky";
import { World } from "./World";
import { createFrame, frameAt, framePoint } from "./trackFrame";

/** 菜单机位：起点后方约 4.3 m，看向前方 2.4 m 处的企鹅 */
const MENU_CAM_BACK = 4.3;
const MENU_CAM_HEIGHT = 2.0;
const MENU_LOOK_AHEAD = 2.4;
const MENU_LOOK_HEIGHT = 0.92;

function SessionTicker() {
  useFrame((_, delta) => {
    tickSession(delta);
  });
  return null;
}

function CameraRig() {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  debugCam.camera = camera;
  const smooth = useRef({ lat: 0, height: CAM.y, back: CAM.z, lookLat: 0, lookY: CAM.lookY, init: false });
  const look = useRef(new THREE.Vector3());
  const scratch = useMemo(
    () => ({ fCam: createFrame(), fLook: createFrame(), pos: new THREE.Vector3() }),
    [],
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const phase = useGameStore.getState().phase;
    const reduced = prefersReducedMotion();
    const portrait = THREE.MathUtils.clamp((1 - camera.aspect) / 0.55, 0, 1);
    const speedT = THREE.MathUtils.clamp((engine.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0, 1);
    const { fCam, fLook, pos } = scratch;
    let roll: number;

    if (phase === "menu") {
      // 菜单：在起点附近缓慢摇摆环绕（滑道本身就是一道带弯道的下坡）
      const t = state.clock.elapsedTime;
      frameAt(-MENU_CAM_BACK - Math.cos(t * 0.27) * 0.3, fCam);
      framePoint(fCam, Math.sin(t * 0.32) * 1.25, MENU_CAM_HEIGHT + Math.sin(t * 0.5) * 0.12, pos);
      frameAt(MENU_LOOK_AHEAD, fLook);
      framePoint(fLook, 0, MENU_LOOK_HEIGHT, look.current);
      roll = fCam.bank * 0.35;
    } else {
      const p = engine.player;
      const overT = engine.status === "over" ? Math.min(1, engine.deathTime / 0.5) : 0;
      const tx = p.x * 0.34 + (portrait > 0.5 ? Math.sin(state.clock.elapsedTime * 0.17) * 0.12 : 0);
      const ty = CAM.y + 1.35 * portrait + p.y * 0.14 - speedT * 0.2 + feel.dip * 1.15 + overT * 0.35;
      const tz = CAM.z + 4.4 * portrait - speedT * 0.55 + overT * 0.9;
      const lx = p.x * 0.26;
      const ly = CAM.lookY + p.y * 0.08 - overT * 0.12;

      const s = smooth.current;
      if (!s.init) {
        s.init = true;
        Object.assign(s, { lat: tx, height: ty, back: tz, lookLat: lx, lookY: ly });
      }
      const k = 1 - Math.exp(-6.2 * dt);
      s.lat += (tx - s.lat) * k;
      s.height += (ty - s.height) * k;
      s.back += (tz - s.back) * k;
      const kl = 1 - Math.exp(-8.5 * dt);
      s.lookLat += (lx - s.lookLat) * kl;
      s.lookY += (ly - s.lookY) * kl;

      // 相机挂在玩家身后 s.back 米的滑道帧上，看向前方 10 m 的滑道帧 → 自动跟随弯道与坡度
      frameAt(engine.travel - s.back, fCam);
      framePoint(fCam, s.lat, s.height, pos);
      frameAt(engine.travel - CAM.lookZ, fLook);
      framePoint(fLook, s.lookLat, s.lookY, look.current);
      roll = fCam.bank * 0.55;
    }

    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(look.current);
    // 弯道压弯：相机随滑道倾斜（部分跟随，避免眩晕）
    if (Math.abs(roll) > 1e-4) camera.rotateZ(roll);

    // 创伤震屏：trauma² 曲线（不累积，每帧在基础机位后叠加）
    if (!reduced && feel.trauma > 0 && phase !== "menu") {
      const shake = feel.trauma * feel.trauma;
      const freq = feel.time * 34;
      camera.position.x += MAX_TRAUMA_OFFSET * shake * pseudoNoise(freq, 1);
      camera.position.y += MAX_TRAUMA_OFFSET * 0.8 * shake * pseudoNoise(freq, 2);
      camera.rotation.z += MAX_TRAUMA_ROLL * shake * pseudoNoise(freq, 3);
    }

    const fov = CAM.fov + speedT * 7 + (reduced ? 0 : feel.fovPunch) - portrait * 4;
    if (Math.abs(camera.fov - fov) > 0.02) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}

function Lights() {
  const dir = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0, -8);
    return o;
  }, []);
  const scratch = useMemo(() => ({ f: createFrame(), fTarget: createFrame() }), []);

  // 玩家沿弯道下坡越走越远：把平行光与阴影目标一起搬到玩家所在的滑道帧上
  useFrame(() => {
    const d = dir.current;
    if (!d) return;
    frameAt(engine.travel, scratch.f);
    frameAt(engine.travel + 8, scratch.fTarget);
    d.position.set(scratch.f.x + 9, scratch.f.y + 20, scratch.f.z + 11);
    target.position.set(scratch.fTarget.x, scratch.fTarget.y, scratch.fTarget.z);
    target.updateMatrixWorld();
  });

  return (
    <>
      <ambientLight intensity={0.5} color="#fff6e6" />
      <hemisphereLight args={["#bfe8ff", "#ffd7a0", 0.78]} />
      <directionalLight
        ref={dir}
        position={[9, 20, 11]}
        target={target}
        intensity={2.5}
        color="#fff2d8"
        castShadow
        shadow-mapSize={[LOW_QUALITY ? 1024 : 2048, LOW_QUALITY ? 1024 : 2048]}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <primitive object={target} />
      <directionalLight position={[-8, 8, 5]} intensity={0.55} color="#a9dcff" />
    </>
  );
}

/** QA / 调试：?debug=1 时每帧写入 window.__spFrame 渲染统计 */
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
    (window as unknown as { __spFrame?: unknown }).__spFrame = {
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
  return (
    <>
      <SessionTicker />
      <CameraRig />
      <color attach="background" args={["#6cc4ef"]} />
      <fog attach="fog" args={["#c2e9f6", 72, 285]} />
      <Lights />
      <Sky />
      <Flume />
      <World />
      <ObstacleField />
      <PickupField />
      <Player />
      <Effects />
      {DEBUG ? <QaProbe /> : null}
      {POST_ENABLED ? (
        <EffectComposer multisampling={LOW_QUALITY ? 0 : 4}>
          <Bloom intensity={0.3} luminanceThreshold={1.0} luminanceSmoothing={0.25} mipmapBlur radius={0.58} />
          <Vignette eskil={false} offset={0.28} darkness={0.34} />
        </EffectComposer>
      ) : null}
    </>
  );
}
