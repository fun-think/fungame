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
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from "three";
import { audio } from "../audio";
import { meleeAttackTokens } from "../ai/attackTokens";
import { ARENA_NAV_GRID } from "../ai/navGrid";
import { findPath, type NavPoint } from "../ai/nav";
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
import type { EnemyDeathInfo } from "./enemyTypes";
import type { EnemySpawnRequest } from "./enemyTypes";
import { EnemyModel, type EnemyPoseRefs } from "./EnemyModel";

const PHYSICS_DT = 1 / 60;
const SENSE_INTERVAL = 0.14;
const UP = new Vector3(0, 1, 0);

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
  const visualRef = useRef<Group>(null);
  const warningRef = useRef<Mesh>(null);
  const laserRef = useRef<Mesh>(null);
  const deadRef = useRef(false);
  const healthRef = useRef(config.maxHealth * request.healthMultiplier);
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

  const bodyMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: config.color,
        roughness: 0.68,
        metalness: 0.32,
        emissive: config.accent,
        emissiveIntensity: 0,
      }),
    [config.color, config.accent],
  );
  const darkMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: 0x171a1d,
        roughness: 0.5,
        metalness: 0.5,
      }),
    [],
  );
  const accentMaterial = useMemo(
    () => new MeshBasicMaterial({ color: config.accent, toneMapped: false }),
    [config.accent],
  );

  const pose: EnemyPoseRefs = {
    leftArm: useRef<Group>(null),
    rightArm: useRef<Group>(null),
    leftLeg: useRef<Group>(null),
    rightLeg: useRef<Group>(null),
    gun: useRef<Group>(null),
  };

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
      bodyMaterial.dispose();
      darkMaterial.dispose();
      accentMaterial.dispose();
      laserGeometry.dispose();
      warningGeometry.dispose();
      meleeAttackTokens.release(id);
      unregisterWeaponHitTarget(characterRef.current?.handle ?? -1);
      enemyDebug.delete(id);
      activeEnemyPositions.delete(id);
      pathLine.geometry.dispose();
      (pathLine.material as LineBasicMaterial).dispose();
    };
  }, [
    accentMaterial,
    bodyMaterial,
    darkMaterial,
    id,
    laserGeometry,
    laserMaterial,
    pathLine,
    warningGeometry,
    warningMaterial,
  ]);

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
        if (healthRef.current <= 0) {
          deadRef.current = true;
          ai.current.mode = "dead";
          meleeAttackTokens.release(id);
          unregisterWeaponHitTarget(character.handle);
          character.setEnabled(false);
          const position = character.getPosition(new Vector3());
          useGameStore.getState().registerKill(config.kind, headshot);
          fx.enemyDeath(position, config.accent);
          audio.playEnemyDeath(position);
          onDeath({
            id,
            kind: config.kind,
            category: request.category,
            headshot,
            position,
          });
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
      character.step(desiredVelocity.current, false, PHYSICS_DT);
      if (now >= runtime.windupEndsAt) {
        executeAttack(character, runtime, now);
      }
      return;
    }

    if (runtime.mode === "recover") {
      desiredVelocity.current.set(0, 0, 0);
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
    moveX += separationX * 0.8;
    moveZ += separationZ * 0.8;
    const moveLength = Math.hypot(moveX, moveZ);
    if (moveLength > 0.001) {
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
    const character = characterRef.current;
    const group = groupRef.current;
    const visual = visualRef.current;
    if (!character || !group || !visual || deadRef.current) return;

    const position = character.getPosition();
    group.position.set(position.x, position.y - config.totalHeight / 2, position.z);
    const runtime = ai.current;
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
      });
    }
    const targetYaw =
      runtime.hasLOS || runtime.mode !== "seek"
        ? Math.atan2(dx, dz)
        : Math.atan2(desiredVelocity.current.x, desiredVelocity.current.z);
    group.rotation.y = dampAngle(group.rotation.y, targetYaw, 9, dt);

    const moving = runtime.moveSpeed > 0.12;
    if (moving) runtime.walkPhase += dt * (config.attackKind === "lunge" ? 15 : 10);
    const swing = moving ? Math.sin(runtime.walkPhase) : 0;
    const windup = runtime.mode === "windup";
    const recovering = runtime.mode === "recover";
    const attackKick = now < runtime.attackFlashUntil ? 0.7 : 0;
    if (pose.leftLeg.current) pose.leftLeg.current.rotation.x = swing * 0.55;
    if (pose.rightLeg.current) pose.rightLeg.current.rotation.x = -swing * 0.55;
    if (pose.leftArm.current) {
      pose.leftArm.current.rotation.x = windup ? -1.15 : -swing * 0.42;
    }
    if (pose.rightArm.current) {
      pose.rightArm.current.rotation.x = windup ? -1.5 : swing * 0.42 - attackKick * 0.4;
    }
    if (pose.gun.current) {
      pose.gun.current.rotation.x = windup ? -0.12 + Math.sin(now * 18) * 0.02 : -0.02;
    }
    visual.position.y = moving ? Math.abs(Math.sin(runtime.walkPhase)) * 0.035 : 0;
    visual.rotation.z = recovering ? Math.sin(now * 8) * 0.03 : 0;

    const flashActive = now < flashUntilRef.current;
    bodyMaterial.emissiveIntensity = flashActive ? 1.1 : windup ? 0.42 : 0.09;
    bodyMaterial.color.setHex(flashActive ? 0xffffff : config.color);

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
      <group ref={groupRef}>
        <group ref={visualRef}>
          <EnemyModel
            kind={config.kind}
            bodyMaterial={bodyMaterial}
            darkMaterial={darkMaterial}
            accentMaterial={accentMaterial}
            pose={pose}
          />
        </group>
      </group>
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
