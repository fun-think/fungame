// 一杆的驱动器：落袋判定（按袋口圆扫掠）+ 停球检测 + 触发规则结算。
// 用 useAfterPhysicsStep 而不是 useFrame：判定必须按物理步计数，且暂停时不应推进。

import { useAfterPhysicsStep } from "@react-three/rapier";
import { useEffect } from "react";
import { BALL_R, POCKETS, POCKET_R } from "../game/config.ts";
import { useGame } from "../game/store.ts";
import { getBall, isInPocket, markInPocket } from "./registry.ts";
import { runtime } from "./ShotRuntime.ts";

interface PrevPose {
  x: number;
  z: number;
}

/** 上一物理步的球心平面位置，用于扫掠判袋，避免高速球一步跨过袋口 */
const prev = new Map<number, PrevPose>();

/** 点到线段的平面距离 */
function segmentDistance(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-12) return Math.hypot(px - ax, pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/**
 * 球心进入袋口圆即落袋：把刚体碰撞层切成「球 + 袋井」，球会直接穿过实体台床
 * 掉进井里。保留刚体与显示，井壁井底让它一直待在洞里。
 */
function capturePockets(): void {
  for (let id = 0; id <= 15; id++) {
    const body = getBall(id);
    if (!body || !body.isEnabled() || isInPocket(id)) continue;
    const t = body.translation();
    const p = prev.get(id);
    prev.set(id, { x: t.x, z: t.z });
    // 跳起/飞在空中的球不算落袋，只判贴近台呢的球
    if (t.y > BALL_R * 2.2) continue;
    for (const pocket of POCKETS) {
      const d = p
        ? segmentDistance(pocket.x, pocket.z, p.x, p.z, t.x, t.z)
        : Math.hypot(t.x - pocket.x, t.z - pocket.z);
      if (d <= POCKET_R) {
        markInPocket(id);
        // 入袋瞬间吃掉水平速度：球是「掉进洞里」，不能被原来的水平速度带着飞出方井
        const v = body.linvel();
        body.setLinvel({ x: 0, y: Math.min(v.y, 0), z: 0 }, true);
        runtime.markPotted(id);
        break;
      }
    }
  }
}

export default function ShotDriver() {
  const phase = useGame((s) => s.phase);

  useEffect(() => {
    if (phase === "shooting") {
      prev.clear();
      runtime.begin();
    }
  }, [phase]);

  useAfterPhysicsStep(() => {
    // 只在出杆期间判袋：摆放自由球时母球可能被拖动横扫过袋口，不能误判
    if (!runtime.active) return;
    capturePockets();
    if (!runtime.step()) return;
    runtime.freeze();
    const facts = runtime.facts();
    runtime.end();
    useGame.getState().endShot(facts);
  });

  return null;
}
