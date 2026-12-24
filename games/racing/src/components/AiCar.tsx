import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import CarModel from "./CarModel";
import { live } from "../game/live";
import { progress } from "../game/race";
import { GAP_LENGTH, TRACK_LENGTH, gapBehind, nearestU, nextGapMeters, sampleAt } from "../game/track";
import { TOTAL_LAPS, useGame } from "../game/store";

interface AiCarProps {
  index: number;
  startU: number;
  lane: number;
  color: string;
}

/** 圈速按赛道长度派生，保持约 23 米/秒的平均节奏 */
const LAP_SECONDS = TRACK_LENGTH / 23;
/** 车身中心到前方参考路径点的预瞄距离（米） */
const LOOKAHEAD = 6;
const GRAVITY = 30;
/** 缺口前这么近距离内起跳（米），落在跳板斜面上、唇口之前 */
const LAUNCH_LEAD = GAP_LENGTH / 2 + 4;
/** 跳板楔形会把车身抬到斜面上方，起跳判定要容纳这段高度 */
const LAUNCH_MAX_Y = 4;
const DROWN_Y = -3;
const RESPAWN_DELAY = 900;
/** 落水后放回缺口对面，避免低速反复起跳失败而卡死 */
const RESPAWN_AHEAD = (GAP_LENGTH / 2 + 12) / TRACK_LENGTH;

const upAxis = new THREE.Vector3(0, 1, 0);
const quaternion = new THREE.Quaternion();

export default function AiCar({ index, startU, lane, color }: AiCarProps) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const start = useMemo(() => sampleAt(startU, lane), [startU, lane]);
  const state = useRef({
    u: startU,
    laps: 0,
    speed: TRACK_LENGTH / LAP_SECONDS,
    angle: start.angle,
  });
  const steerRef = useRef(0);
  const speedRef = useRef(0);
  const respawnAtRef = useRef(0);
  const respawnURef = useRef(0);
  /** 每次接近缺口只允许起跳一次，避免逐帧判定漏触发导致随机坠河 */
  const armedRef = useRef(false);

  useFrame((_, rawDelta) => {
    const body = bodyRef.current;
    if (!body) return;

    const delta = Math.min(rawDelta, 0.05);
    const phase = useGame.getState().phase;
    const car = state.current;

    if (respawnAtRef.current > 0 && performance.now() >= respawnAtRef.current) {
      const respawnU = respawnURef.current;
      const point = sampleAt(respawnU, lane);
      body.setTranslation({ x: point.x, y: 0.9, z: point.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      quaternion.setFromAxisAngle(upAxis, point.angle);
      body.setRotation(quaternion, true);
      respawnAtRef.current = 0;
      car.angle = point.angle;
      if (car.u < respawnU) car.u = respawnU;
    }

    const translation = body.translation();
    const velocity = body.linvel();

    if (phase === "racing") {
      const pace = TRACK_LENGTH / LAP_SECONDS + Math.sin(car.u * Math.PI * 8 + index * 2.1) * 1.6;
      car.speed = THREE.MathUtils.lerp(car.speed, pace, 1 - Math.exp(-delta * 1.2));
      if (respawnAtRef.current === 0) {
        car.u += (car.speed * delta) / TRACK_LENGTH;
        if (car.u >= 1) {
          car.u -= 1;
          car.laps += 1;
        }
      }
    } else {
      car.speed = 0;
    }

    if (phase === "racing" && respawnAtRef.current === 0 && translation.y < DROWN_Y) {
      respawnURef.current = gapBehind(nearestU(translation.x, translation.z)).u + RESPAWN_AHEAD;
      respawnAtRef.current = performance.now() + RESPAWN_DELAY;
    }

    /** 落水等待期间完全不干预刚体，让它受重力真实下沉 */
    if (respawnAtRef.current === 0) {
      const physU = nearestU(translation.x, translation.z);
      const followU = physU + LOOKAHEAD / TRACK_LENGTH;
      const wiggle = Math.sin(followU * Math.PI * 12 + index * 1.7) * 0.9;
      const target = sampleAt(followU, lane + wiggle);

      let dirX = target.x - translation.x;
      let dirZ = target.z - translation.z;
      const length = Math.hypot(dirX, dirZ) || 1;
      dirX /= length;
      dirZ /= length;

      let vertical = velocity.y;
      const gapAhead = nextGapMeters(physU);
      if (gapAhead > LAUNCH_LEAD && gapAhead < 60) armedRef.current = true;
      if (armedRef.current && gapAhead <= LAUNCH_LEAD && translation.y < LAUNCH_MAX_Y) {
        const horiz = Math.max(12, car.speed);
        vertical = (GRAVITY * ((GAP_LENGTH + 8) / horiz)) / 2;
        armedRef.current = false;
      }

      body.setLinvel({ x: dirX * car.speed, y: vertical, z: dirZ * car.speed }, true);

      const yaw = Math.atan2(dirX, dirZ);
      const turn =
        THREE.MathUtils.euclideanModulo(yaw - car.angle + Math.PI, Math.PI * 2) - Math.PI;
      if (Math.abs(turn) > 0.005) {
        quaternion.setFromAxisAngle(upAxis, yaw);
        body.setRotation(quaternion, true);
      }
      steerRef.current = THREE.MathUtils.clamp(turn * 14, -0.5, 0.5);
      car.angle = yaw;
      speedRef.current = car.speed;
    } else {
      speedRef.current = 0;
    }

    progress.ai[index] = car.laps >= TOTAL_LAPS ? 100 + car.u : car.laps + car.u;
    live.aiPos[index].set(translation.x, translation.y, translation.z);
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="dynamic"
      colliders={false}
      position={[start.x, 0.5, start.z]}
      rotation={[0, start.angle, 0]}
      enabledRotations={[false, true, false]}
      canSleep={false}
      ccd
      linearDamping={0}
      angularDamping={8}
    >
      <CuboidCollider args={[0.95, 0.5, 2.1]} mass={700} friction={0} restitution={0.1} />
      <CarModel color={color} steerRef={steerRef} speedRef={speedRef} />
    </RigidBody>
  );
}
