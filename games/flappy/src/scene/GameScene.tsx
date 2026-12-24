import { useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CFG } from "../game/constants";
import { clamp } from "../game/logic";
import type { World } from "../game/world";
import { useGame } from "../game/store";
import { Bird } from "./Bird";
import { Particles } from "./Particles";
import { Pipes } from "./Pipes";
import { FxSystem } from "./fx";
import { advanceParallax, createSceneRefs } from "./refs";
import { scrollBackdrop } from "./backdropScroll";
import { Environment3D, FOG_COLOR, GROUND_TILE } from "./Environment3D";

const PIPE_TOP = CFG.ceilingY + 5;

/**
 * 相机机位（用 tools/camsearch.py 解出来的）：
 * 机位基本固定，让整个 0..ceilingY 的游戏平面始终在画面里 ——
 * 如果相机紧跟小鸟，天花板与地面会轮流被切掉，玩家看不到全场。
 * 只保留很小的随动量做视差，斜视约 20° 提供纵深。
 */
const CAM = {
  eye: [-2.0, 5.6, 15.5],
  target: [3.0, 6.4, 0],
  /** 小鸟高度对机位的跟随比例 */
  eyeFollow: 0.08,
  /** 小鸟高度对注视点的跟随比例（比机位更小，画面更稳） */
  lookFollow: 0.04,
  /** 以世界中线为跟随基准 */
  mid: (CFG.ceilingY + CFG.groundY) / 2,
} as const;

/** 死亡瞬间镜头轻微推近，强化冲击。 */
const SHAKE_FREQ = [47, 53, 61];

export function GameScene({ world, fx }: { world: World; fx: FxSystem }) {
  const refs = useMemo(() => createSceneRefs(CFG.pipeCount), []);
  const camState = useMemo(() => ({ y: CAM.eye[1], look: CAM.target[1] }), []);
  const lookAt = useMemo(() => new THREE.Vector3(), []);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  useFrame((_, delta) => {
    const paused = useGame.getState().paused;
    const dt = paused ? 0 : Math.min(delta, 1 / 30);

    if (dt > 0) {
      world.update(dt);
      fx.update(dt);
    }

    // ---- 小鸟 ----
    const bird = refs.bird;
    if (bird) {
      bird.position.set(CFG.birdX, world.birdY, 0);
      bird.rotation.set(0, 0, world.pitch);
    }
    const body = refs.birdBody;
    if (body) {
      const p = world.flapPulse;
      body.scale.set(1 + 0.09 * p, 1 - 0.07 * p, 1 + 0.03 * p);
    }
    const wingIdle =
      world.phase === "dead"
        ? 1.15 + Math.sin(world.time * 11) * 0.22
        : 0.18 + Math.sin(world.time * 3.4) * 0.12;
    const wing = wingIdle + world.flapPulse * 1.45;
    if (refs.wingL) refs.wingL.rotation.x = -wing;
    if (refs.wingR) refs.wingR.rotation.x = wing;

    // ---- 水管 ----
    for (let i = 0; i < world.pipes.length; i++) {
      const p = world.pipes[i];
      const slot = refs.pipes[i];
      if (!slot) continue;
      if (slot.group) slot.group.position.x = p.x;
      const bottomTop = p.gapY - p.gapH / 2;
      const gapTop = p.gapY + p.gapH / 2;
      const topH = Math.max(0.01, PIPE_TOP - gapTop);
      if (slot.bottomCol) {
        slot.bottomCol.scale.set(CFG.pipeR, Math.max(0.01, bottomTop), CFG.pipeR);
        slot.bottomCol.position.y = bottomTop / 2;
      }
      if (slot.bottomLip) slot.bottomLip.position.y = bottomTop - 0.16;
      if (slot.topCol) {
        slot.topCol.scale.set(CFG.pipeR, topH, CFG.pipeR);
        slot.topCol.position.y = gapTop + topH / 2;
      }
      if (slot.topLip) slot.topLip.position.y = gapTop + 0.16;
    }

    // ---- 地面滚动 + 视差 ----
    if (refs.groundTex) refs.groundTex.offset.x = world.scroll / GROUND_TILE;
    // 背景层只滚贴图 offset（几何体不动），一层一张贴图、各按自己的系数
    scrollBackdrop(refs.backdrop, world.speed, dt);
    advanceParallax(refs.bushes, world.speed, 0, dt);

    // ---- 相机：固定机位 + 微弱跟随 + 撞击震动 ----
    const lift = world.birdY - CAM.mid;
    const wantEyeY = clamp(CAM.eye[1] + lift * CAM.eyeFollow, 4.4, 7.2);
    const wantLookY = CAM.target[1] + lift * CAM.lookFollow;
    const k = Math.min(1, (paused ? 0 : 7) * dt);
    camState.y += (wantEyeY - camState.y) * k;
    camState.look += (wantLookY - camState.look) * k;
    const amp = world.shake * world.shake * 0.45;
    const sx = Math.sin(world.time * SHAKE_FREQ[0]) * amp;
    const sy = Math.cos(world.time * SHAKE_FREQ[1]) * amp;
    camera.position.set(CAM.eye[0] + sx, camState.y + sy, CAM.eye[2]);
    lookAt.set(CAM.target[0] + sx * 0.4, camState.look + sy * 0.4, CAM.target[2]);
    camera.lookAt(lookAt);
    const wantFov = 52 + world.shake * 3.5;
    if (Math.abs(wantFov - camera.fov) > 0.01) {
      camera.fov += (wantFov - camera.fov) * Math.min(1, 8 * dt);
      camera.updateProjectionMatrix();
    }
  });

  return (
    <>
      <fog attach="fog" args={[FOG_COLOR, 40, 165]} />
      <Environment3D refs={refs} />
      <Bird refs={refs} />
      <Pipes refs={refs} />
      <Particles fx={fx} />
    </>
  );
}
