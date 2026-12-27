import { useFrame } from "@react-three/fiber";
import { useBeforePhysicsStep, useRapier } from "@react-three/rapier";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  Line,
  LineBasicMaterial,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from "three";
import { audio } from "../audio";
import { meleeAttackTokens } from "../ai/attackTokens";
import { ARENA_NAV_GRID } from "../ai/navGrid";
import { findPath, type NavPoint } from "../ai/nav";
import { spawnActor, type ActorInstance } from "../assets/ActorRig";
import { useModelLibrary } from "../assets/library";
import { gameClock } from "../clock";
import { hurtPlayer } from "../combat/playerDamage";
import { enemyDebug } from "../debug";
import { useDebugUi } from "../debugStore";
import { activeEnemyPositions } from "./enemyPositions";
import { ENEMY_CONFIGS } from "../config/enemies";
import { WAVE_FLOW } from "../config/gameplay";
import { fx } from "../effects/FxManager";
import { COLLISION_GROUPS } from "../physics/collisionGroups";
import { KinematicCharacter } from "../physics/kinematicCharacter";
import { registerWeaponHitTarget, unregisterWeaponHitTarget } from "../physics/hitTargets";
import { hasLineOfSight } from "../physics/queries";
import { playerRuntime } from "../playerRuntime";
import { useGameStore } from "../store";
import type { EnemyKind } from "../types";
import type { EnemyDeathInfo } from "./enemyTypes";
import type { EnemySpawnRequest } from "./enemyTypes";

const PHYSICS_DT = 1 / 60;
const SENSE_INTERVAL = 0.14;
const UP = new Vector3(0, 1, 0);
/** 击毁演出：向后倒地时长 / 从倒下开始到爆炸消失的总时长（秒，按 gameClock 推进，暂停时冻结） */
const DEATH_FALL_SECONDS = 0.42;
const DEATH_VANISH_SECONDS = 0.74;

/** 行走 / 奔跑循环片段及其“脚掌贴地速度”（m/s，timeScale = 1 时实测的贴地段向后蹬地速度）。
 *  GLB 里的 walk / run 循环已按正确方向倒序（贴地段向后蹬地、腾空段向前摆腿）；
 *  播放倍率 = 实际移动速度 / 贴地速度，使步频与地面速度匹配、脚不打滑。 */
const LOCO_ANIM: Record<EnemyKind, { clip: string; naturalSpeed: number }> = {
  grunt: { clip: "walk", naturalSpeed: 1.47 },
  runner: { clip: "run", naturalSpeed: 4.93 },
  marksman: { clip: "walk", naturalSpeed: 1.52 },
};

type AiMode = "seek" | "windup" | "recover" | "dead";

interface AiRuntime {
  mode: AiMode;
  windupEndsAt: number;
  recoverUntil: number;
  nextAttackAt: number;
  tokenHeld: boolean;
  lastSenseAt: number;
  distance: number;
  hasLOS: boolean;
  nextPathAt: number;
  path: NavPoint[];
  pathIndex: number;
  strafeSign: number;
  nextStrafeFlipAt: number;
  walkPhase: number;
  moveSpeed: number;
  attackFlashUntil: number;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let delta = target - current;
  delta = Math.atan2(Math.sin(delta), Math.cos(delta));
  return current + delta * (1 - Math.exp(-lambda * dt));
}

interface EnemyActorProps {
  id: number;
  request: EnemySpawnRequest;
  onDeath: (info: EnemyDeathInfo) => void;
}

export function EnemyActor({ id, request, onDeath }: EnemyActorProps) {
  const config = ENEMY_CONFIGS[request.kind];
  const { world, rapier } = useRapier();
  const [active, setActive] = useState(false);
  const characterRef = useRef<KinematicCharacter | null>(null);
  const groupRef = useRef<Group>(null);
  const warningRef = useRef<Mesh>(null);
  const laserRef = useRef<Mesh>(null);
  const animStateRef = useRef<"seek" | "windup">("seek");
  const deadRef = useRef(false);
  const onDeathRef = useRef(onDeath);
  onDeathRef.current = onDeath;
  const deathRef = useRef<{
    startedAt: number;
    feetY: number;
    baseYaw: number;
    side: number;
    nextSmokeAt: number;
    info: EnemyDeathInfo;
  } | null>(null);
  const healthRef = useRef(config.maxHealth * request.healthMultiplier);
  const lastPosRef = useRef(new Vector3());
  const hasLastPosRef = useRef(false);
  const measuredSpeedRef = useRef(0);
  const lastHeadshotRef = useRef(false);
  const flashUntilRef = useRef(0);
  const activatedAtRef = useRef(gameClock.elapsed + WAVE_FLOW.spawnWarningSeconds);
  const selfEye = useRef(new Vector3());
  const tempDirection = useRef(new Vector3());
  const desiredVelocity = useRef(new Vector3());
  const laserQuaternion = useRef(new Quaternion());
  const laserGeometry = useMemo(() => new CylinderGeometry(0.012, 0.012, 1, 6, 1, true), []);
  const warningGeometry = useMemo(() => new RingGeometry(0.65, 0.9, 30), []);
  const warningMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: 0xff4a25,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    [],
  );
  const laserMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: 0xff4d2a,
        transparent: true,
        opacity: 0.75,
        blending: 2,
        depthWrite: false,
      }),
    [],
  );
  const pathLine = useMemo(() => {
    const geometry = new BufferGeometry();
    const positions = new Float32Array(64 * 3);
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    const material = new LineBasicMaterial({
      color: 0xffc45a,
      transparent: true,
      opacity: 0.8,
      depthTest: false,
      depthWrite: false,
    });
    const line = new Line(geometry, material);
    line.visible = false;
    line.frustumCulled = false;
    return line;
  }, []);
  const showPaths = useDebugUi((state) => state.showPaths);

  /* Blender 烘焙骨骼动画模型：按敌人身高缩放，材质逐实例克隆以支持受击闪白 */
  const library = useModelLibrary();
  const modelAsset = library.actors[config.kind];
  const rig = useMemo(
    () => (active && modelAsset ? spawnActor(modelAsset, config.totalHeight) : null),
    [active, modelAsset, config.totalHeight],
  );
  const rigRef = useRef<ActorInstance | null>(null);
  rigRef.current = rig;
  useEffect(() => {
    return () => {
      if (!rig) return;
      rig.animator.mixer.stopAllAction();
      rig.material.dispose();
    };
  }, [rig]);

  const ai = useRef<AiRuntime>({
    mode: "seek",
    windupEndsAt: 0,
    recoverUntil: 0,
    nextAttackAt: 0,
    tokenHeld: false,
    lastSenseAt: -10,
    distance: Infinity,
    hasLOS: false,
    nextPathAt: 0,
    path: [],
    pathIndex: 0,
    strafeSign: 1,
    nextStrafeFlipAt: 0,
    walkPhase: 0,
    moveSpeed: 0,
    attackFlashUntil: 0,
  });

  useEffect(() => {
    return () => {
      warningMaterial.dispose();
      laserMaterial.dispose();
      laserGeometry.dispose();
      warningGeometry.dispose();
      meleeAttackTokens.release(id);
      unregisterWeaponHitTarget(characterRef.current?.handle ?? -1);
      enemyDebug.delete(id);
      activeEnemyPositions.delete(id);
      pathLine.geometry.dispose();
      (pathLine.material as LineBasicMaterial).dispose();
    };
  }, [id, laserGeometry, laserMaterial, pathLine, warningGeometry, warningMaterial]);

  useEffect(() => {
    if (!active) return;
    const spawn = new Vector3(request.x, config.totalHeight / 2 + 0.02, request.z);
    const character = new KinematicCharacter(
      { world, rapier },
      {
        position: spawn,
        radius: config.radius,
        totalHeight: config.totalHeight,
        collisionGroups: COLLISION_GROUPS.enemy,
        jumpSpeed: 0,
        gravity: 22,
        applyImpulsesToDynamicBodies: true,
      },
    );
    characterRef.current = character;
    registerWeaponHitTarget(character.handle, {
      isHeadshot: (point: Vector3) => {
        const position = character.getPosition();
        const feetY = position.y - config.totalHeight / 2;
        return point.y >= feetY + config.headshotHeight;
      },
      applyDamage: (damage: number, _point: Vector3, headshot: boolean) => {
        if (deadRef.current) return;
        lastHeadshotRef.current = headshot;
        healthRef.current -= damage;
        flashUntilRef.current = gameClock.elapsed + 0.1;
        rigRef.current?.animator.flash(1);
        if (healthRef.current <= 0) {
          deadRef.current = true;
          ai.current.mode = "dead";
          meleeAttackTokens.release(id);
          unregisterWeaponHitTarget(character.handle);
          character.setEnabled(false);
          if (laserRef.current) laserRef.current.visible = false;
          const position = character.getPosition(new Vector3());
          useGameStore.getState().registerKill(config.kind, headshot);
          audio.playEnemyDeath(position);
          // 不立刻移除：先向后倒地并持续冒灰黑烟，随后爆炸消失（由 useFrame 的死亡演出推进）
          const now = gameClock.elapsed;
          if (groupRef.current) {
            groupRef.current.rotation.order = "YXZ";
            groupRef.current.rotation.x = 0;
            groupRef.current.rotation.z = 0;
          }
          deathRef.current = {
            startedAt: now,
            feetY: position.y - config.totalHeight / 2,
            baseYaw: groupRef.current?.rotation.y ?? 0,
            side: Math.random() < 0.5 ? -1 : 1,
            nextSmokeAt: now + 0.03,
            info: {
              id,
              kind: config.kind,
              category: request.category,
              headshot,
              position,
            },
          };
        }
      },
    });
    return () => {
      unregisterWeaponHitTarget(character.handle);
      character.dispose();
      if (characterRef.current === character) characterRef.current = null;
    };
  }, [active, config, id, onDeath, rapier, request.category, request.x, request.z, world]);

  useBeforePhysicsStep(() => {
    const character = characterRef.current;
    if (!character || !active || deadRef.current) return;
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    const runtime = ai.current;
    const now = gameClock.elapsed;
    const position = character.getPosition();

    if (now - runtime.lastSenseAt >= SENSE_INTERVAL) {
      runtime.lastSenseAt = now;
      const dx = playerRuntime.position.x - position.x;
      const dz = playerRuntime.position.z - position.z;
      runtime.distance = Math.hypot(dx, dz);
      selfEye.current.set(position.x, position.y + (config.eyeHeight - config.totalHeight / 2), position.z);
      const los = hasLineOfSight({ world, rapier }, selfEye.current, playerRuntime.eyePosition, character.handle);
      runtime.hasLOS = los;
    }

    if (runtime.mode === "windup") {
      desiredVelocity.current.set(0, 0, 0);
      runtime.moveSpeed = 0;
      character.step(desiredVelocity.current, false, PHYSICS_DT);
      if (now >= runtime.windupEndsAt) {
        executeAttack(character, runtime, now);
      }
      return;
    }

    if (runtime.mode === "recover") {
      desiredVelocity.current.set(0, 0, 0);
      runtime.moveSpeed = 0;
      character.step(desiredVelocity.current, false, PHYSICS_DT);
      if (now >= runtime.recoverUntil) runtime.mode = "seek";
      return;
    }

    if (now < runtime.nextAttackAt) {
      // Movement continues while cooling down.
    }

    const dx = playerRuntime.position.x - position.x;
    const dz = playerRuntime.position.z - position.z;
    const horizontalDistance = Math.hypot(dx, dz) || 0.001;
    const dirX = dx / horizontalDistance;
    const dirZ = dz / horizontalDistance;
    const canStartWindup =
      now >= runtime.nextAttackAt &&
      runtime.hasLOS &&
      runtime.distance <= config.attackRange;

    if (canStartWindup) {
      let canAttack = true;
      if (config.attackKind !== "ranged") {
        canAttack = meleeAttackTokens.tryAcquire(id);
        if (canAttack) runtime.tokenHeld = true;
      }
      if (canAttack) {
        runtime.mode = "windup";
        runtime.windupEndsAt = now + config.windupSeconds;
        runtime.nextAttackAt = now + config.cooldownSeconds;
        audio.playEnemyTelegraph(config.kind, new Vector3(position.x, position.y, position.z));
        desiredVelocity.current.set(0, 0, 0);
        runtime.moveSpeed = 0;
        character.step(desiredVelocity.current, false, PHYSICS_DT);
        return;
      }
    }

    let moveX = 0;
    let moveZ = 0;
    let speed = config.speed;

    if (config.attackKind === "ranged" && runtime.hasLOS) {
      if (runtime.distance < config.preferredMinRange) {
        moveX = -dirX;
        moveZ = -dirZ;
        speed *= 0.6;
      } else if (runtime.distance > config.preferredMaxRange) {
        moveX = dirX;
        moveZ = dirZ;
        speed *= 0.65;
      } else {
        if (now >= runtime.nextStrafeFlipAt) {
          runtime.nextStrafeFlipAt = now + 1.6 + Math.random() * 1.4;
          runtime.strafeSign *= -1;
        }
        moveX = -dirZ * runtime.strafeSign;
        moveZ = dirX * runtime.strafeSign;
        speed *= 0.52;
      }
    } else if (config.attackKind !== "ranged" && runtime.hasLOS && runtime.distance < config.attackRange * 0.78) {
      moveX = 0;
      moveZ = 0;
    } else if (runtime.hasLOS) {
      moveX = dirX;
      moveZ = dirZ;
    } else {
      if (now >= runtime.nextPathAt) {
        runtime.nextPathAt = now + WAVE_FLOW.pathRefreshSeconds;
        runtime.path = findPath(
          ARENA_NAV_GRID,
          { x: position.x, z: position.z },
          { x: playerRuntime.position.x, z: playerRuntime.position.z },
        );
        runtime.pathIndex = 0;
      }
      while (runtime.pathIndex < runtime.path.length) {
        const point = runtime.path[runtime.pathIndex];
        const pointDistance = Math.hypot(point.x - position.x, point.z - position.z);
        if (pointDistance < 0.55) {
          runtime.pathIndex += 1;
        } else {
          break;
        }
      }
      const waypoint =
        runtime.pathIndex < runtime.path.length
          ? runtime.path[runtime.pathIndex]
          : { x: playerRuntime.position.x, z: playerRuntime.position.z };
      const wdx = waypoint.x - position.x;
      const wdz = waypoint.z - position.z;
      const waypointDistance = Math.hypot(wdx, wdz) || 0.001;
      moveX = wdx / waypointDistance;
      moveZ = wdz / waypointDistance;
      speed *= 0.88;
    }

    let separationX = 0;
    let separationZ = 0;
    for (const [otherId, other] of activeEnemyPositions) {
      if (otherId === id) continue;
      const sx = position.x - other.x;
      const sz = position.z - other.z;
      const separationDistance = Math.hypot(sx, sz);
      if (separationDistance > 0.001 && separationDistance < 1.45) {
        const weight = (1.45 - separationDistance) / 1.45;
        separationX += (sx / separationDistance) * weight;
        separationZ += (sz / separationDistance) * weight;
      }
    }
    // 先把主移动方向归一化，再按比例叠加人群分离力（总幅度封顶为 1 倍速）：
    // 原先把含分离力的向量整体归一化，会让站在原地的敌人因为贴身分离每帧在 0 ↔ 满速之间抖动，
    // 导致行走 / 待机循环每帧来回切换、动画被反复重置而看起来“只平移不动腿”。
    const navLength = Math.hypot(moveX, moveZ);
    if (navLength > 0.001) {
      moveX /= navLength;
      moveZ /= navLength;
    }
    moveX += separationX * 0.8;
    moveZ += separationZ * 0.8;
    const moveLength = Math.hypot(moveX, moveZ);
    if (moveLength > 1) {
      moveX /= moveLength;
      moveZ /= moveLength;
    }
    desiredVelocity.current.set(moveX * speed, 0, moveZ * speed);
    runtime.moveSpeed = Math.hypot(desiredVelocity.current.x, desiredVelocity.current.z);
    const moved = character.step(desiredVelocity.current, false, PHYSICS_DT);
    activeEnemyPositions.set(id, { x: moved.position.x, z: moved.position.z });
  });

  function executeAttack(character: KinematicCharacter, runtime: AiRuntime, now: number): void {
    const position = character.getPosition(new Vector3());
    const dx = playerRuntime.position.x - position.x;
    const dz = playerRuntime.position.z - position.z;
    const distance = Math.hypot(dx, dz);
    runtime.mode = "recover";
    runtime.recoverUntil = now + config.recoverySeconds;
    runtime.attackFlashUntil = now + 0.2;
    audio.playEnemyAttack(config.kind, position);
    if (runtime.tokenHeld) {
      meleeAttackTokens.release(id);
      runtime.tokenHeld = false;
    }
    if (distance > config.attackRange + 0.55) return;
    if (!runtime.hasLOS) return;

    if (config.attackKind === "ranged") {
      const target = playerRuntime.eyePosition;
      const from = new Vector3(position.x, position.y + (config.eyeHeight - config.totalHeight / 2), position.z);
      fx.tracer(from, target, 0xffcf66);
      fx.muzzleFlash(from, tempDirection.current.copy(target).sub(from).normalize());
      hurtPlayer(config.damage * request.damageMultiplier, position);
    } else {
      hurtPlayer(config.damage * request.damageMultiplier, position);
    }
  }

  /** 击毁演出：机体向后倒地（绕脚底旋转），沿机身持续冒出灰黑烟，随后在爆炸烟团中消失 */
  const updateDeath = (group: Group, death: NonNullable<typeof deathRef.current>, now: number, dt: number): void => {
    const elapsed = Math.max(0, now - death.startedAt);
    const fall = Math.min(1, elapsed / DEATH_FALL_SECONDS);
    const eased = 1 - Math.pow(1 - fall, 3);
    const angle = eased * Math.PI * 0.47;
    group.position.set(death.info.position.x, death.feetY - eased * 0.07, death.info.position.z);
    group.rotation.set(0, death.baseYaw, 0);
    group.rotation.order = "YXZ";
    group.rotation.x = -angle;
    group.rotation.z = eased * 0.16 * death.side;
    // 受击闪白衰减与残存动作继续推进，避免倒地时全身发白光
    rigRef.current?.animator.update(dt);
    if (elapsed < DEATH_VANISH_SECONDS - 0.06 && now >= death.nextSmokeAt) {
      death.nextSmokeAt = now + 0.07;
      // 随倒地旋转后的机体轴向
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      const upX = -sinA * Math.sin(death.baseYaw);
      const upZ = -sinA * Math.cos(death.baseYaw);
      const h = config.totalHeight * (0.35 + Math.random() * 0.45);
      const sx = death.info.position.x + upX * h + (Math.random() - 0.5) * 0.2;
      const sy = death.feetY + cosA * h + (Math.random() - 0.5) * 0.12;
      const sz = death.info.position.z + upZ * h + (Math.random() - 0.5) * 0.2;
      fx.smolder(tempDirection.current.set(sx, sy, sz), config.totalHeight / 1.8);
    }
    if (elapsed >= DEATH_VANISH_SECONDS) {
      const info = death.info;
      deathRef.current = null;
      if (rigRef.current) rigRef.current.root.visible = false;
      fx.enemyDeath(info.position);
      onDeathRef.current(info);
    }
  };

  useFrame((_, dt) => {
    const now = gameClock.elapsed;
    if (!active && now >= activatedAtRef.current && useGameStore.getState().phase === "playing") {
      setActive(true);
    }
    if (warningRef.current) {
      const pulse = 0.84 + Math.sin(now * 6) * 0.12;
      warningRef.current.scale.setScalar(pulse);
    }
    if (!active) return;
    const group = groupRef.current;
    if (deadRef.current) {
      const death = deathRef.current;
      if (group && death) updateDeath(group, death, now, Math.min(dt, 0.05));
      return;
    }
    const character = characterRef.current;
    if (!character || !group) return;

    const position = character.getPosition();
    group.position.set(position.x, position.y - config.totalHeight / 2, position.z);
    const runtime = ai.current;
    // 用真实位移衡量移动速度并平滑（而不是期望速度）：被挡住 / 站在原地时不会播行走，真正在平移时一定有行走 / 奔跑动画
    let measuredSpeed = 0;
    if (hasLastPosRef.current && dt > 0.0001) {
      measuredSpeed = Math.hypot(position.x - lastPosRef.current.x, position.z - lastPosRef.current.z) / dt;
    }
    lastPosRef.current.copy(position);
    hasLastPosRef.current = true;
    measuredSpeedRef.current = MathUtils.damp(measuredSpeedRef.current, Math.min(measuredSpeed, 9), 14, Math.min(dt, 0.05));
    const smoothSpeed = measuredSpeedRef.current;
    if (showPaths && runtime.path.length > 0) {
      const attribute = pathLine.geometry.getAttribute("position") as BufferAttribute;
      const count = Math.min(runtime.path.length, 63);
      attribute.setXYZ(0, position.x, 0.12, position.z);
      for (let i = 0; i < count; i++) {
        attribute.setXYZ(i + 1, runtime.path[i].x, 0.12, runtime.path[i].z);
      }
      attribute.needsUpdate = true;
      pathLine.geometry.setDrawRange(0, count + 1);
      pathLine.visible = true;
    } else {
      pathLine.visible = false;
    }
    const dx = playerRuntime.position.x - position.x;
    const dz = playerRuntime.position.z - position.z;
    if (import.meta.env.DEV) {
      enemyDebug.set(id, {
        id,
        kind: config.kind,
        x: position.x,
        z: position.z,
        mode: runtime.mode,
        distance: runtime.distance,
        hasLOS: runtime.hasLOS,
        moveSpeed: runtime.moveSpeed,
        clip: rigRef.current?.animator.currentLoop ?? "",
      });
    }
    const targetYaw =
      runtime.hasLOS || runtime.mode !== "seek"
        ? Math.atan2(dx, dz)
        : Math.atan2(desiredVelocity.current.x, desiredVelocity.current.z);
    group.rotation.y = dampAngle(group.rotation.y, targetYaw, 9, dt);

    const moving = smoothSpeed > 0.3;
    const windup = runtime.mode === "windup";

    /* 骨骼动画：idle / walk(run) 循环；进入前摇时播放一次 attack(shoot)，命中时刻与逻辑同步 */
    const animator = rigRef.current?.animator;
    if (animator) {
      if (windup) {
        if (animStateRef.current !== "windup") {
          animStateRef.current = "windup";
          animator.playOnce(config.attackKind === "ranged" ? "shoot" : "attack", 1, 0.05);
          animator.flash(0.35);
        }
      } else if (animStateRef.current === "windup") {
        animStateRef.current = "seek";
      }
      if (moving) {
        const loco = LOCO_ANIM[config.kind];
        animator.setLoop(loco.clip, MathUtils.clamp(smoothSpeed / loco.naturalSpeed, 0.5, 2.4));
      } else {
        animator.setLoop("idle", 1);
      }
      animator.update(dt);
    }
    const laser = laserRef.current;
    if (laser) {
      const showLaser = config.attackKind === "ranged" && windup;
      laser.visible = showLaser;
      if (showLaser) {
        const from = new Vector3(
          position.x + Math.sin(group.rotation.y) * 0.6,
          position.y + 0.4,
          position.z + Math.cos(group.rotation.y) * 0.6,
        );
        const to = playerRuntime.eyePosition;
        const direction = tempDirection.current.copy(to).sub(from);
        const length = direction.length();
        if (length > 0.01) {
          laser.position.copy(from).addScaledVector(direction, 0.5);
          laser.scale.set(1, length, 1);
          laser.quaternion.copy(laserQuaternion.current.setFromUnitVectors(UP, direction.normalize()));
          laserMaterial.opacity = 0.5 + Math.sin(now * 24) * 0.25;
        }
      }
    }
  });

  if (!active) {
    return (
      <mesh
        ref={warningRef}
        geometry={warningGeometry}
        material={warningMaterial}
        position={[request.x, 0.03, request.z]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    );
  }

  return (
    <>
      <group ref={groupRef}>{rig && <primitive object={rig.root} />}</group>
      <mesh
        ref={laserRef}
        geometry={laserGeometry}
        material={laserMaterial}
        visible={false}
        frustumCulled={false}
      />
      <primitive object={pathLine} />
    </>
  );
}
