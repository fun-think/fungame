import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CuboidCollider, RigidBody, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import CarModel from "./CarModel";
import { keys } from "../game/input";
import { live } from "../game/live";
import { COINS, RAMPS, RAMP_RUN, RAMP_WIDTH, resetCoins } from "../game/pickups";
import { progress } from "../game/race";
import { SAMPLES, TRACK_LENGTH, TRACK_WIDTH, gapBehind, nearestU, sampleAt } from "../game/track";
import { useGame } from "../game/store";

const MAX_SPEED = 41;
const MAX_REVERSE = 10;
const ENGINE_ACCEL = 18;
const BRAKE_DECEL = 32;
/** 溜车的发动机制动：低速几乎不拖，高速拖得明显，避免空挡滑行飘很久 */
const COAST_DECEL = 4;
const COAST_DECEL_HIGH = 11;
const MAX_STEER = 2.1;
/** 转向速率（每秒）：低速打得快方便掉头，松手回正最快，高速略收避免方向抖 */
const STEER_RATE_LOW = 17;
const STEER_RATE_HIGH = 11.5;
const STEER_RETURN = 19;
/** 横向速度衰减速率（每秒），越小越滑：直线上抓得更紧，高速满舵才适度推头，手刹大幅放开侧滑 */
const GRIP_NORMAL = 13;
const GRIP_SLIPPING = 9;
const GRIP_HANDBRAKE = 1.6;
/** 腾空时只缓慢消耗横向速度，保住起跳的动量，同时留一点空中修正能力 */
const GRIP_AIR = 1.2;
const AIR_STEER = 0.45;
/** 氮气额外推力与限速加成 */
const NITRO_ACCEL = 9;
const NITRO_DRAIN = 0.32;
const NITRO_TOP_BONUS = 14;
/** 氮气强度爬升速率（每秒），避免一按下去推力瞬间拉满 */
const NITRO_RAMP_UP = 2.6;
const NITRO_RAMP_DOWN = 7;
/** 跳板额外速度的衰减（米/秒每秒） */
const BOOST_DECAY = 6;
const COIN_REACH = 2.2;
/** 判定压到跳板的距离（覆盖整块楔形，含斜面对角点） */
const RAMP_REACH = Math.hypot(RAMP_RUN / 2, RAMP_WIDTH / 2) + 2;
/** 车身上浮超过该高度视为腾空 */
const AIRBORNE_Y = 1.15;
/** 掉到水面以下这么深判定落水 */
const DROWN_Y = -3;
const RESPAWN_DELAY = 900;
/** 落水后放回缺口前这么远，留出能冲到起跳速度的距离 */
const RESPAWN_BACK = 80;
/** 离中心线超过路宽这么多判定飞出跑道（护栏外），算失败 */
const OFF_TRACK = 2;

const forwardVec = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const upAxis = new THREE.Vector3(0, 1, 0);
const carPos = new THREE.Vector3();
const desired = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

export default function PlayerCar() {
  const bodyRef = useRef<RapierRigidBody>(null);
  const start = useMemo(() => sampleAt(0.012), []);
  /** 捞回点：落水按所在缺口计算，飞出跑道按出界位置计算 */
  const respawnPointRef = useRef(sampleAt(0));
  const camera = useThree((state) => state.camera);
  const steerRef = useRef(0);
  const speedRef = useRef(0);
  const nitroRef = useRef(false);
  const prevU = useRef(0.012);
  const lastPlace = useRef(3);
  const cameraReady = useRef(false);
  const fovRef = useRef(58);
  const boostRef = useRef(0);
  const nitroRampRef = useRef(0);
  const rampCooldownRef = useRef(0);
  const respawnAtRef = useRef(0);

  useFrame((state, rawDelta) => {
    const body = bodyRef.current;
    if (!body) return;

    if (respawnAtRef.current > 0 && performance.now() >= respawnAtRef.current) {
      const respawnPoint = respawnPointRef.current;
      body.setTranslation({ x: respawnPoint.x, y: 0.6, z: respawnPoint.z }, true);
      quaternion.setFromAxisAngle(upAxis, respawnPoint.angle);
      body.setRotation(
        { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
        true
      );
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      respawnAtRef.current = 0;
      boostRef.current = 0;
      nitroRampRef.current = 0;
      rampCooldownRef.current = 0;
      steerRef.current = 0;
      speedRef.current = 0;
      live.playerPos.set(respawnPoint.x, 0.6, respawnPoint.z);
      cameraReady.current = false;
      return;
    }

    const delta = Math.min(rawDelta, 0.05);
    const phase = useGame.getState().phase;

    const translation = body.translation();
    const rotation = body.rotation();
    quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    forwardVec.set(0, 0, 1).applyQuaternion(quaternion);
    forwardVec.y = 0;
    forwardVec.normalize();

    const velocity = body.linvel();
    const along = velocity.x * forwardVec.x + velocity.z * forwardVec.z;
    const lateralX = velocity.x - forwardVec.x * along;
    const lateralZ = velocity.z - forwardVec.z * along;

    let forwardSpeed = along;
    let steer = steerRef.current;

    if (phase === "menu" || phase === "countdown") {
      body.setLinvel({ x: 0, y: velocity.y, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      forwardSpeed = 0;
      steer = 0;
      live.nitroActive = false;
    } else {
      const drowning = respawnAtRef.current > 0;
      const active = phase === "racing" && !drowning;
      const throttle = active && keys.forward;
      const braking = active && keys.back;
      const handbrake = active && keys.brake;
      const steerInput = active ? (keys.left ? 1 : 0) - (keys.right ? 1 : 0) : 0;

      const speedAbs = Math.abs(forwardSpeed);
      const speedRatio = Math.min(1, speedAbs / MAX_SPEED);
      const airborne = translation.y > AIRBORNE_Y;

      /** 打方向按车速调速率，松手回正更快，避免高速下方向发飘 */
      const steerRate =
        steerInput === 0
          ? STEER_RETURN
          : THREE.MathUtils.lerp(STEER_RATE_LOW, STEER_RATE_HIGH, speedRatio);
      steer = THREE.MathUtils.lerp(steer, steerInput, 1 - Math.exp(-delta * steerRate));

      if (phase === "racing" && translation.y < DROWN_Y && respawnAtRef.current === 0) {
        const gap = gapBehind(nearestU(translation.x, translation.z));
        respawnPointRef.current = sampleAt(gap.u - RESPAWN_BACK / TRACK_LENGTH);
        respawnAtRef.current = performance.now() + RESPAWN_DELAY;
      }

      boostRef.current = Math.max(0, boostRef.current - BOOST_DECAY * delta);
      if (rampCooldownRef.current > 0) {
        rampCooldownRef.current = Math.max(0, rampCooldownRef.current - delta);
      }

      if (active) {
        for (const coin of COINS) {
          if (coin.taken) continue;
          const dx = coin.x - translation.x;
          const dz = coin.z - translation.z;
          if (dx * dx + dz * dz > COIN_REACH * COIN_REACH) continue;
          coin.taken = true;
          live.coins += 1;
          live.nitro = Math.min(1, live.nitro + 0.2);
        }
        if (rampCooldownRef.current === 0) {
          for (const ramp of RAMPS) {
            const dx = ramp.x - translation.x;
            const dz = ramp.z - translation.z;
            if (dx * dx + dz * dz > RAMP_REACH * RAMP_REACH) continue;
            forwardSpeed += ramp.boost;
            boostRef.current = Math.max(boostRef.current, ramp.boost);
            rampCooldownRef.current = 0.5;
            break;
          }
        }
      }

      const nitroOn = active && keys.nitro && live.nitro > 0;
      nitroRampRef.current = THREE.MathUtils.lerp(
        nitroRampRef.current,
        nitroOn ? 1 : 0,
        1 - Math.exp(-delta * (nitroOn ? NITRO_RAMP_UP : NITRO_RAMP_DOWN))
      );
      const nitroPower = nitroRampRef.current;
      if (nitroOn) live.nitro = Math.max(0, live.nitro - NITRO_DRAIN * delta);
      if (nitroPower > 0.01) forwardSpeed += NITRO_ACCEL * nitroPower * delta;
      live.nitroActive = nitroPower > 0.15;
      nitroRef.current = nitroOn;

      const topSpeed = MAX_SPEED + boostRef.current + NITRO_TOP_BONUS * nitroPower;

      if (throttle) {
        /** 越接近极速推力越趋近 0，顶速时平滑收束而不是被硬夹住 */
        const ref = forwardSpeed > 0 ? topSpeed : MAX_REVERSE;
        const falloff = 1 - Math.min(1, Math.abs(forwardSpeed) / ref) ** 2;
        forwardSpeed += ENGINE_ACCEL * falloff * delta;
      }
      if (braking) {
        forwardSpeed -= (forwardSpeed > 0.6 ? BRAKE_DECEL : 9) * delta;
      }
      if (!throttle && !braking && !airborne) {
        const drop = THREE.MathUtils.lerp(COAST_DECEL, COAST_DECEL_HIGH, speedRatio) * delta;
        forwardSpeed = Math.abs(forwardSpeed) <= drop ? 0 : forwardSpeed - Math.sign(forwardSpeed) * drop;
      }
      if (handbrake && !airborne) {
        const drop = 20 * delta;
        forwardSpeed = Math.abs(forwardSpeed) <= drop ? 0 : forwardSpeed - Math.sign(forwardSpeed) * drop;
      }

      forwardSpeed = THREE.MathUtils.clamp(forwardSpeed, -MAX_REVERSE, topSpeed);

      const steerAuthority =
        Math.min(1, speedAbs / 7) * (1 - 0.4 * speedRatio) * (airborne ? AIR_STEER : 1);
      const direction = forwardSpeed < -0.4 ? -1 : 1;
      body.setAngvel({ x: 0, y: steer * MAX_STEER * steerAuthority * direction, z: 0 }, true);

      /** 高速大舵量时抓地变弱：车头往外推、车尾轻微甩出，转向才有反馈 */
      const slip = Math.min(1, speedRatio * Math.abs(steer) * 1.15);
      const gripRate = airborne
        ? GRIP_AIR
        : handbrake
          ? GRIP_HANDBRAKE
          : THREE.MathUtils.lerp(GRIP_NORMAL, GRIP_SLIPPING, slip);
      const grip = Math.exp(-delta * gripRate);
      body.setLinvel(
        {
          x: forwardVec.x * forwardSpeed + lateralX * grip,
          y: velocity.y,
          z: forwardVec.z * forwardSpeed + lateralZ * grip,
        },
        true
      );
    }

    steerRef.current = steer;
    speedRef.current = forwardSpeed;
    live.speed = Math.abs(forwardSpeed) * 3.6;
    live.playerPos.set(translation.x, translation.y, translation.z);

    const u = nearestU(translation.x, translation.z);
    const sample = SAMPLES[Math.round(u * SAMPLES.length) % SAMPLES.length];
    /** 相对赛道中心线的横向偏移，超过路宽即为跑到跑道外了 */
    const lateral = Math.abs(
      (translation.x - sample.p.x) * sample.side.x +
        (translation.z - sample.p.z) * sample.side.z
    );

    /** 飞跃时越过护栏等飞出跑道的情况，与落水同样算失败，回到跑道上重新起步 */
    if (phase === "racing" && respawnAtRef.current === 0 && lateral > TRACK_WIDTH / 2 + OFF_TRACK) {
      respawnPointRef.current = sampleAt(u);
      respawnAtRef.current = performance.now() + RESPAWN_DELAY;
    }

    if (phase === "racing") {
      if (prevU.current > 0.75 && u < 0.25) {
        useGame.getState().completeLap(performance.now());
        resetCoins();
      }
      prevU.current = u;
    }

    const lap = useGame.getState().lap;
    const mine = lap + u;
    progress.player = mine;
    const place = 1 + (progress.ai[0] > mine ? 1 : 0) + (progress.ai[1] > mine ? 1 : 0);
    if (place !== lastPlace.current) {
      lastPlace.current = place;
      useGame.getState().setPlace(place);
    }

    carPos.set(translation.x, translation.y, translation.z);

    if (phase === "menu") {
      const time = state.clock.elapsedTime;
      desired.set(carPos.x + Math.sin(time * 0.25) * 13, 5.6, carPos.z + Math.cos(time * 0.25) * 13);
      camera.position.lerp(desired, cameraReady.current ? 1 - Math.exp(-delta * 2) : 1);
      camera.lookAt(carPos.x, 0.9, carPos.z);
    } else {
      desired.copy(carPos).addScaledVector(forwardVec, -9.6);
      desired.y += 4.4;
      camera.position.lerp(desired, cameraReady.current ? 1 - Math.exp(-delta * 5) : 1);
      lookTarget.copy(carPos).addScaledVector(forwardVec, 7);
      lookTarget.y += 2.6;
      camera.lookAt(lookTarget);
    }
    cameraReady.current = true;

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov =
        phase === "racing"
          ? 60 + Math.min(1, live.speed / 160) * 8 + (live.nitroActive ? 5 : 0)
          : 55;
      fovRef.current = THREE.MathUtils.lerp(fovRef.current, targetFov, 1 - Math.exp(-delta * 3));
      if (Math.abs(camera.fov - fovRef.current) > 0.01) {
        camera.fov = fovRef.current;
        camera.updateProjectionMatrix();
      }
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      position={[start.x, 0.5, start.z]}
      rotation={[0, start.angle, 0]}
      colliders={false}
      enabledRotations={[false, true, false]}
      canSleep={false}
      ccd
      linearDamping={0.1}
      angularDamping={6}
    >
      <CuboidCollider args={[0.95, 0.5, 2.1]} mass={900} friction={0} restitution={0.1} />
      <CarModel color="#e8443c" steerRef={steerRef} speedRef={speedRef} nitroRef={nitroRef} />
    </RigidBody>
  );
}
