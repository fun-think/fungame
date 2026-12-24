// 台面碰撞体：整块实体台床 + 带斜切袋角的库边 + 袋口方井。
// 台床不做开孔（避免 cuboid 拼接出的缝隙与隧穿）：球进入袋口圆后由 ShotDriver
// 切换碰撞层，直接穿过台床落进井里；井壁与井底把球留住并让落袋球互相碰撞。

import { ConvexHullCollider, CuboidCollider, RigidBody } from "@react-three/rapier";
import {
  BALL_R,
  longCushionPlan,
  PHYS,
  POCKETS,
  POCKET_CUP,
  shortCushionPlan,
  TABLE,
  type Vec2,
} from "../game/config.ts";
import { BED_GROUPS, CUP_GROUPS, CUSHION_GROUPS } from "./collisionGroups.ts";
import { runtime } from "./ShotRuntime.ts";

/** 台床厚度，顶面 y = 0（台呢面） */
const BED_HALF_H = 0.03;
const BED_CENTER_Y = -BED_HALF_H;
/** 库边碰撞体上下加高，既挡住贴地球也当防飞出台面的隐形围栏 */
const CUSHION_TOP = 0.09;
const CUSHION_BOTTOM = -0.06;

/** 台床覆盖到木框外沿，球永远不会从台面边缘漏下去 */
const BED_HX = TABLE.halfLength + TABLE.cushionWidth + TABLE.railWidth;
const BED_HZ = TABLE.halfWidth + TABLE.cushionWidth + TABLE.railWidth;

/** 把平面轮廓拉成一块竖直棱柱，用凸包碰撞体精确贴合视觉库边 */
function prismPoints(plan: Vec2[]): Float32Array {
  const out = new Float32Array(plan.length * 6);
  plan.forEach((p, i) => {
    out[i * 6] = p.x;
    out[i * 6 + 1] = CUSHION_BOTTOM;
    out[i * 6 + 2] = p.z;
    out[i * 6 + 3] = p.x;
    out[i * 6 + 4] = CUSHION_TOP;
    out[i * 6 + 5] = p.z;
  });
  return out;
}

interface Cushion {
  key: string;
  plan: Vec2[];
}

function cushionPlans(): Cushion[] {
  const out: Cushion[] = [];
  for (const zs of [1, -1] as const) {
    for (const xs of [1, -1] as const) {
      out.push({ key: `long-${zs}-${xs}`, plan: longCushionPlan(zs, xs) });
    }
  }
  for (const xs of [1, -1] as const) {
    out.push({ key: `short-${xs}`, plan: shortCushionPlan(xs) });
  }
  return out;
}

/** 袋口方井：五面封闭，落袋球停在里面并与同袋的球互相碰撞 */
function CupColliders({ x, z }: { x: number; z: number }) {
  const half = POCKET_CUP.half;
  const wall = POCKET_CUP.wall;
  const height = 0 - POCKET_CUP.floorY;
  const halfH = height / 2;
  const centerY = -halfH;
  return (
    <>
      <CuboidCollider
        args={[half + wall, 0.01, half + wall]}
        position={[x, POCKET_CUP.floorY - 0.01, z]}
        collisionGroups={CUP_GROUPS}
        friction={0.8}
        restitution={0.05}
      />
      {[1, -1].map((s) => (
        <CuboidCollider
          key={`z-${s}`}
          args={[half + wall, halfH, wall / 2]}
          position={[x, centerY, z + s * (half + wall / 2)]}
          collisionGroups={CUP_GROUPS}
          friction={0.5}
          restitution={0.05}
        />
      ))}
      {[1, -1].map((s) => (
        <CuboidCollider
          key={`x-${s}`}
          args={[wall / 2, halfH, half]}
          position={[x + s * (half + wall / 2), centerY, z]}
          collisionGroups={CUP_GROUPS}
          friction={0.5}
          restitution={0.05}
        />
      ))}
    </>
  );
}

export default function TableColliders() {
  return (
    <>
      <RigidBody type="fixed" colliders={false} includeInvisible={false}>
        {/* 整块台床：看不见的开孔，球靠碰撞层切换落袋 */}
        <CuboidCollider
          args={[BED_HX, BED_HALF_H, BED_HZ]}
          position={[0, BED_CENTER_Y, 0]}
          collisionGroups={BED_GROUPS}
          friction={PHYS.clothFriction}
          restitution={PHYS.clothRestitution}
        />
        {POCKETS.map((p, i) => (
          <CupColliders key={`cup-${i}`} x={p.x} z={p.z} />
        ))}
      </RigidBody>
      <RigidBody
        type="fixed"
        colliders={false}
        onCollisionEnter={() => runtime.markRail()}
      >
        {cushionPlans().map((c) => (
          <ConvexHullCollider
            key={c.key}
            args={[prismPoints(c.plan)]}
            collisionGroups={CUSHION_GROUPS}
            friction={PHYS.cushionFriction}
            restitution={PHYS.cushionRestitution}
          />
        ))}
      </RigidBody>
    </>
  );
}

/** 球心可达的台面边界，供摆放与瞄准约束使用 */
export const PLAY_BOUNDS = {
  x: TABLE.halfLength - BALL_R,
  z: TABLE.halfWidth - BALL_R,
};
