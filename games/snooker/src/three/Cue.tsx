// 球杆与瞄准辅助：透明平面接收指针输入，瞄准线 / ghost ball / 分离角按预测绘制，
// 出杆冲量在 phase 变为 shooting 的当帧立即施加。

import { Line } from "@react-three/drei";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { powerToSpeed } from "../game/ai.ts";
import { BALL_R, type Group, TABLE, type Vec2 } from "../game/config.ts";
import {
  add,
  type BallPose,
  dot,
  norm,
  predictShot,
  scale,
  sub,
} from "../game/geometry.ts";
import { ballPoses, cuePose, getBall } from "../physics/registry.ts";
import { PLAY_BOUNDS } from "../physics/TableColliders.tsx";
import { groupOf } from "../game/rules.ts";
import { useGame } from "../game/store.ts";

/** 蓄力拉杆 0.35 m 对应满力 */
const DRAG_RANGE = 0.35;

/** 输入平面比台面大一圈，方便在库边外继续拖拽 */
const PLANE_W = TABLE.halfLength * 2 + 0.5;
const PLANE_H = TABLE.halfWidth * 2 + 0.5;

const v3 = (p: Vec2): [number, number, number] => [p.x, 0.004, p.z];


const clampToTable = (p: Vec2): Vec2 => ({
  x: Math.min(PLAY_BOUNDS.x, Math.max(-PLAY_BOUNDS.x, p.x)),
  z: Math.min(PLAY_BOUNDS.z, Math.max(-PLAY_BOUNDS.z, p.z)),
});

/** 首撞球是否合法：开放台不能碰 8，本方清完后必须先碰 8 */
function firstContactLegal(
  id: number | null,
  group: Group | null,
  open: boolean,
  poses: BallPose[],
): boolean | null {
  if (id === null) return null;
  if (open) return id !== 8;
  if (!group) return true;
  const remaining = poses.filter((b) => b.alive && groupOf(b.id) === group).length;
  return remaining === 0 ? id === 8 : groupOf(id) === group;
}

export default function Cue() {
  const phase = useGame((s) => s.phase);
  const power = useGame((s) => s.power);
  const aimTarget = useGame((s) => s.aimTarget);
  const placementValid = useGame((s) => s.placementValid);
  const group = useGame((s) => s.groups[s.turn]);
  const open = useGame((s) => s.open);

  // 只有一杆未结束、球静止时渲染瞄准线，靠球位/瞄准点变化驱动重渲染
  const [, setTick] = useState(0);
  const lastKey = useRef("");
  useFrame(() => {
    const st = useGame.getState();
    if (st.phase !== "aim" && st.phase !== "charging" && st.phase !== "ballInHand") return;
    const cue = cuePose();
    if (!cue) return;
    const key = `${cue.x.toFixed(4)}|${cue.z.toFixed(4)}|${st.aimTarget.x.toFixed(4)}|${st.aimTarget.z.toFixed(4)}`;
    if (key !== lastKey.current) {
      lastKey.current = key;
      setTick((t) => t + 1);
    }
  });

  // 出杆：冲量按当帧母球位置与力度施加，spin.x 为左右侧旋、spin.z 为高低（+ 高杆）
  useEffect(() => {
    if (phase !== "shooting") return;
    const body = getBall(0);
    if (!body) return;
    const st = useGame.getState();
    const t = body.translation();
    const dir = norm({ x: st.aimTarget.x - t.x, z: st.aimTarget.z - t.z });
    if (dir.x === 0 && dir.z === 0) return;
    const impulse = body.mass() * powerToSpeed(st.power);
    const back = st.spin.z * BALL_R * 0.7;
    const side = st.spin.x * BALL_R * 0.7;
    body.wakeUp();
    body.applyImpulseAtPoint(
      { x: dir.x * impulse, y: 0, z: dir.z * impulse },
      {
        x: t.x - dir.z * side,
        y: BALL_R + back,
        z: t.z + dir.x * side,
      },
      true,
    );
  }, [phase]);

  // 松开出杆（指针可能在台面之外抬起）
  const press = useRef<{ point: Vec2; dir: Vec2 } | null>(null);
  useEffect(() => {
    const onUp = () => {
      const st = useGame.getState();
      if (st.phase === "charging") st.fire();
      press.current = null;
    };
    window.addEventListener("pointerup", onUp);
    return () => window.removeEventListener("pointerup", onUp);
  }, []);

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const st = useGame.getState();
    const p = clampToTable({ x: e.point.x, z: e.point.z });
    if (st.phase === "aim") st.setAimTarget(p);
    else if (st.phase === "ballInHand") st.placeCueAt(p);
    else if (st.phase === "charging" && press.current) {
      const back = dot(sub(p, press.current.point), scale(press.current.dir, -1));
      st.setPower(Math.min(1, Math.max(0, back / DRAG_RANGE)));
    }
  };

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    const st = useGame.getState();
    const p = clampToTable({ x: e.point.x, z: e.point.z });
    if (st.phase === "ballInHand") {
      st.placeCueAt(p);
      st.confirmPlacement();
      return;
    }
    if (st.phase !== "aim") return;
    const cue = cuePose();
    if (!cue) return;
    press.current = { point: p, dir: norm(sub(p, cue)) };
    st.beginCharge();
  };

  const cue = cuePose();
  const aiming = phase === "aim" || phase === "charging";
  if (!cue || (!aiming && phase !== "ballInHand")) return null;

  const poses = ballPoses();
  const dir = norm(sub(aimTarget, cue));
  const aimable = aiming && dir.x !== 0 && dir.z !== 0;
  const prediction = aimable ? predictShot(cue, dir, poses) : null;
  const legal = prediction ? firstContactLegal(prediction.hitBallId, group, open, poses) : null;
  const lineColor = legal === false ? "#ff5252" : legal === null ? "#8a8f98" : "#f2f5f7";
  const target = prediction?.hitBallId != null
    ? poses.find((b) => b.id === prediction.hitBallId)
    : undefined;

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} onPointerMove={onMove} onPointerDown={onDown}>
        <planeGeometry args={[PLANE_W, PLANE_H]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {prediction ? (
        <>
          <Line points={[v3(cue), v3(prediction.contact)]} color={lineColor} lineWidth={2} transparent opacity={0.85} />
          <mesh position={[prediction.contact.x, BALL_R, prediction.contact.z]}>
            <sphereGeometry args={[BALL_R, 20, 14]} />
            <meshBasicMaterial color={lineColor} wireframe transparent opacity={0.45} />
          </mesh>
          {target && prediction.targetDir ? (
            <Line
              points={[v3({ x: target.x, z: target.z }), v3(add({ x: target.x, z: target.z }, scale(prediction.targetDir, 0.32)))]}
              color="#ffd166"
              lineWidth={2}
              transparent
              opacity={0.8}
            />
          ) : null}
          {prediction.cueDir ? (
            <Line
              points={[v3(prediction.contact), v3(add(prediction.contact, scale(prediction.cueDir, 0.22)))]}
              color={lineColor}
              lineWidth={1.5}
              dashed
              dashSize={0.02}
              gapSize={0.02}
              transparent
              opacity={0.6}
            />
          ) : null}
        </>
      ) : null}

      {phase === "ballInHand" ? (
        <mesh position={[cue.x, 0.002, cue.z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[BALL_R * 1.25, BALL_R * 1.5, 32]} />
          <meshBasicMaterial color={placementValid ? "#5be3a0" : "#ff5252"} transparent opacity={0.9} />
        </mesh>
      ) : null}

      {aimable ? (
        <group position={[cue.x, BALL_R, cue.z]} rotation-y={Math.atan2(-dir.z, dir.x)}>
          <mesh position={[-(0.035 + power * 0.16 + 0.6), 0, 0]} rotation-z={-Math.PI / 2}>
            <cylinderGeometry args={[0.0096, 0.0164, 1.2, 16]} />
            <meshStandardMaterial color="#8a5a2b" roughness={0.55} />
          </mesh>
          <mesh position={[-(0.035 + power * 0.16 + 0.02), 0, 0]} rotation-z={-Math.PI / 2}>
            <cylinderGeometry args={[0.0096, 0.0096, 0.04, 16]} />
            <meshStandardMaterial color="#e8e2d2" roughness={0.4} />
          </mesh>
        </group>
      ) : null}
    </>
  );
}
