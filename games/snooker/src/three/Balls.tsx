// 程序化球体：16 个 RigidBody + BallCollider，贴图用 Canvas 现画，不依赖任何外部资源。
// 刚体一律登记进 registry，物理驱动与瞄准线都从那里读实时球位。

import { BallCollider, type CollisionEnterPayload, RigidBody } from "@react-three/rapier";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  BALL_COLORS,
  BALL_DENSITY,
  BALL_R,
  CUE_COLOR,
  CUE_START,
  isStripe,
  PHYS,
} from "../game/config.ts";
import type { BallPlacement } from "../game/rack.ts";
import { resetCueBody, useGame } from "../game/store.ts";
import { getBall, registerBall } from "../physics/registry.ts";
import { BALL_GROUPS } from "../physics/collisionGroups.ts";
import { runtime } from "../physics/ShotRuntime.ts";

const texCache = new Map<number, THREE.CanvasTexture>();

/** 球面贴图：全色球整颗上色，花色球留白色色带，号码在相对的两面各画一个 */
function ballTexture(id: number): THREE.CanvasTexture {
  const cached = texCache.get(id);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const color = id === 0 ? CUE_COLOR : BALL_COLORS[id - 1];
  ctx.fillStyle = isStripe(id) ? "#f7f5ef" : color;
  ctx.fillRect(0, 0, 256, 128);
  if (isStripe(id)) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 30, 256, 68);
  }
  if (id > 0) {
    // 赤道四面各一个号码（u = 0.125 / 0.375 / 0.625 / 0.875）。
    // 背面两块的贴图先左右镜像，转到正面看才是正字。
    ctx.font = "bold 30px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [cx, mirrored] of [
      [32, false],
      [96, false],
      [160, true],
      [224, true],
    ] as const) {
      ctx.save();
      if (mirrored) {
        ctx.translate(cx, 0);
        ctx.scale(-1, 1);
        ctx.translate(-cx, 0);
      }
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, 64, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a1a1a";
      ctx.fillText(String(id), cx, 66);
      ctx.restore();
    }
  } else {
    // 母球上一个红点，便于观察旋转
    ctx.fillStyle = "#c8322b";
    ctx.beginPath();
    ctx.arc(64, 64, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(id, tex);
  return tex;
}

/** 母球首撞：用刚体引用比对，不靠 name 字符串 */
function onCueCollision(payload: CollisionEnterPayload): void {
  const other = payload.other.rigidBody;
  if (!other) return;
  for (let id = 1; id <= 15; id++) {
    const body = getBall(id);
    if (body === other) {
      runtime.markContact(id);
      return;
    }
  }
}

interface BallProps {
  id: number;
  x: number;
  z: number;
}

function Ball({ id, x, z }: BallProps) {
  const texture = useMemo(() => ballTexture(id), [id]);

  return (
    <RigidBody
      colliders={false}
      position={[x, BALL_R, z]}
      linearDamping={PHYS.ballLinearDamping}
      angularDamping={PHYS.ballAngularDamping}
      ccd
      softCcdPrediction={0.01}
      ref={(body) => {
        registerBall(id, body);
      }}
      onCollisionEnter={id === 0 ? onCueCollision : undefined}
    >
      <BallCollider
        args={[BALL_R]}
        density={BALL_DENSITY}
        friction={PHYS.ballFriction}
        restitution={PHYS.ballRestitution}
        collisionGroups={BALL_GROUPS}
      />
      <mesh castShadow>
        <sphereGeometry args={[BALL_R, 32, 24]} />
        <meshPhysicalMaterial
          map={texture}
          roughness={0.16}
          clearcoat={0.7}
          clearcoatRoughness={0.12}
        />
      </mesh>
    </RigidBody>
  );
}

export default function Balls() {
  const placement = useGame((s) => s.placement);
  const rackVersion = useGame((s) => s.rackVersion);
  const cueNeedsReset = useGame((s) => s.cueNeedsReset);

  // 母球洗袋后回到开球点；放在父组件 effect 里，此时子刚体的 ref 已登记
  useEffect(() => {
    if (!cueNeedsReset) return;
    resetCueBody();
    useGame.getState().clearCueReset();
  }, [cueNeedsReset]);

  const spots: BallPlacement[] = placement;

  return (
    // 重摆球局靠换 key 重挂载：position prop 在刚体创建后是 no-op
    <group key={rackVersion}>
      <Ball id={0} x={CUE_START.x} z={CUE_START.z} />
      {spots.map((s) => (
        <Ball key={s.id} id={s.id} x={s.x} z={s.z} />
      ))}
    </group>
  );
}
