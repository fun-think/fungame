import { useFrame } from "@react-three/fiber";
import { useBeforePhysicsStep, useRapier } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { audio } from "../audio";
import { gameClock } from "../clock";
import { bossDebug, debugHooks } from "../debug";
import { BOSS_CONFIGS } from "../config/enemies";
import { hurtPlayer } from "../combat/playerDamage";
import { fx } from "../effects/FxManager";
import { COLLISION_GROUPS } from "../physics/collisionGroups";
import { KinematicCharacter } from "../physics/kinematicCharacter";
import { registerWeaponHitTarget, unregisterWeaponHitTarget } from "../physics/hitTargets";
import { hasLineOfSight } from "../physics/queries";
import { playerRuntime } from "../playerRuntime";
import { useGameStore } from "../store";
import type { BossKind, EnemyKind } from "../types";

const UP = new Vector3(0, 1, 0);
const PHYSICS_DT = 1 / 60;

type BossAttack = "slam" | "charge" | "fireball" | "laser" | "shockwave" | null;
type BossMode = "idle" | "windup" | "active" | "charge" | "recover" | "dead";

interface BossRuntime {
  health: number;
  phase: number;
  dead: boolean;
  mode: BossMode;
  attack: BossAttack;
  windupEndsAt: number;
  activeEndsAt: number;
  recoverUntil: number;
  nextAttackAt: number;
  nextShockwaveAt: number;
  chargeUntil: number;
  chargeHit: boolean;
  chargeDir: Vector3;
  lastHeadshot: boolean;
  nextSummonAt: number;
  runnersSummoned: number;
  marksmenSummoned: boolean;
  laserBaseYaw: number;
  laserDamageAt: number;
  lastAttackWasLaser: boolean;
  initialized: boolean;
}

interface Fireball {
  active: boolean;
  position: Vector3;
  direction: Vector3;
  life: number;
}

interface BossEncounterProps {
  kind: BossKind;
  spawnAt: { x: number; z: number };
  spawnAdds: (kind: EnemyKind, count: number) => void;
  onDefeated: () => void;
}

function makeRuntime(maxHealth: number): BossRuntime {
  return {
    health: maxHealth,
    phase: 1,
    dead: false,
    mode: "idle",
    attack: null,
    windupEndsAt: 0,
    activeEndsAt: 0,
    recoverUntil: 0,
    nextAttackAt: 0,
    nextShockwaveAt: 0,
    chargeUntil: 0,
    chargeHit: false,
    chargeDir: new Vector3(),
    lastHeadshot: false,
    nextSummonAt: 0,
    runnersSummoned: 0,
    marksmenSummoned: false,
    laserBaseYaw: 0,
    laserDamageAt: 0,
    lastAttackWasLaser: false,
    initialized: false,
  };
}

function setBeam(
  mesh: Mesh,
  start: Vector3,
  direction: Vector3,
  length: number,
  thickness: number,
): void {
  mesh.position.copy(start).addScaledVector(direction, length / 2);
  mesh.scale.set(thickness, length, thickness);
  const quaternion = new Quaternion().setFromUnitVectors(UP, direction);
  mesh.quaternion.copy(quaternion);
}

function ForemanModel({
  bodyMaterial,
  darkMaterial,
  accentMaterial,
  leftArm,
  rightArm,
  leftLeg,
  rightLeg,
}: {
  bodyMaterial: MeshStandardMaterial;
  darkMaterial: MeshStandardMaterial;
  accentMaterial: MeshBasicMaterial;
  leftArm: { current: Group | null };
  rightArm: { current: Group | null };
  leftLeg: { current: Group | null };
  rightLeg: { current: Group | null };
}) {
  return (
    <group>
      <group ref={leftLeg} position={[-0.55, 1.45, 0]}>
        <mesh position={[0, -0.7, 0]} material={darkMaterial} castShadow>
          <boxGeometry args={[0.6, 1.4, 0.65]} />
        </mesh>
        <mesh position={[0, -1.4, 0.15]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.7, 0.22, 0.95]} />
        </mesh>
      </group>
      <group ref={rightLeg} position={[0.55, 1.45, 0]}>
        <mesh position={[0, -0.7, 0]} material={darkMaterial} castShadow>
          <boxGeometry args={[0.6, 1.4, 0.65]} />
        </mesh>
        <mesh position={[0, -1.4, 0.15]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.7, 0.22, 0.95]} />
        </mesh>
      </group>
      <mesh position={[0, 2.15, 0]} material={bodyMaterial} castShadow>
        <boxGeometry args={[1.7, 1.4, 1.05]} />
      </mesh>
      <mesh position={[0, 2.18, 0.56]} material={darkMaterial} castShadow>
        <boxGeometry args={[1.2, 0.95, 0.14]} />
      </mesh>
      <mesh position={[0, 3.0, 0.1]} material={bodyMaterial} castShadow>
        <boxGeometry args={[0.72, 0.62, 0.72]} />
      </mesh>
      <mesh position={[0, 3.02, 0.47]} material={accentMaterial}>
        <boxGeometry args={[0.45, 0.09, 0.04]} />
      </mesh>
      <mesh position={[-1.0, 2.45, 0]} material={darkMaterial} castShadow>
        <boxGeometry args={[0.52, 0.55, 0.62]} />
      </mesh>
      <mesh position={[1.0, 2.45, 0]} material={darkMaterial} castShadow>
        <boxGeometry args={[0.52, 0.55, 0.62]} />
      </mesh>
      <group ref={leftArm} position={[-1.18, 2.25, 0]}>
        <mesh position={[0, -0.75, 0]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.42, 1.5, 0.48]} />
        </mesh>
        <mesh position={[0, -1.55, 0.1]} material={darkMaterial} castShadow>
          <boxGeometry args={[0.58, 0.4, 0.55]} />
        </mesh>
      </group>
      <group ref={rightArm} position={[1.18, 2.25, 0]}>
        <mesh position={[0, -0.75, 0]} material={bodyMaterial} castShadow>
          <boxGeometry args={[0.42, 1.5, 0.48]} />
        </mesh>
        <mesh position={[0, -1.65, 0]} material={darkMaterial} castShadow>
          <boxGeometry args={[0.3, 1.2, 0.3]} />
        </mesh>
        <mesh position={[0, -2.3, 0]} rotation={[0, 0, Math.PI / 2]} material={accentMaterial}>
          <boxGeometry args={[0.5, 1.15, 0.62]} />
        </mesh>
      </group>
    </group>
  );
}

function WardenModel({
  bodyMaterial,
  darkMaterial,
  accentMaterial,
  coreRef,
}: {
  bodyMaterial: MeshStandardMaterial;
  darkMaterial: MeshStandardMaterial;
  accentMaterial: MeshBasicMaterial;
  coreRef: { current: Mesh | null };
}) {
  return (
    <group>
      {[-1.15, 1.15].map((x) =>
        [-0.7, 0.7].map((z) => (
          <group key={`${x}-${z}`} position={[x, 2.2, z]}>
            <mesh position={[0, -1.05, 0]} rotation={[0, 0, x > 0 ? -0.15 : 0.15]} material={darkMaterial} castShadow>
              <boxGeometry args={[0.55, 2.1, 0.55]} />
            </mesh>
            <mesh position={[0, -2.12, z * 0.25]} material={bodyMaterial} castShadow>
              <boxGeometry args={[0.9, 0.3, 1.1]} />
            </mesh>
          </group>
        )),
      )}
      <mesh position={[0, 2.65, 0]} material={bodyMaterial} castShadow>
        <boxGeometry args={[3.2, 1.5, 2.3]} />
      </mesh>
      <mesh position={[0, 2.72, 0.95]} material={darkMaterial} castShadow>
        <boxGeometry args={[2.5, 1.1, 0.3]} />
      </mesh>
      <mesh position={[0, 3.35, -0.25]} material={darkMaterial} castShadow>
        <boxGeometry args={[1.4, 0.8, 1.2]} />
      </mesh>
      <mesh position={[0, 2.3, 1.23]} material={accentMaterial}>
        <sphereGeometry args={[0.72, 20, 14]} />
      </mesh>
      <mesh ref={coreRef} position={[0, 2.3, 1.23]}>
        <sphereGeometry args={[0.42, 20, 14]} />
        <meshBasicMaterial color="#ffd36c" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 2.3, 1.9]} color="#ff5722" intensity={35} distance={8} decay={2} />
      {[-1.7, 1.7].map((x) => (
        <group key={x} position={[x, 2.85, 0.45]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={darkMaterial} castShadow>
            <cylinderGeometry args={[0.34, 0.44, 1.9, 10]} />
          </mesh>
          <mesh position={[0, 0, 1.02]} material={accentMaterial}>
            <cylinderGeometry args={[0.18, 0.18, 0.08, 10]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 3.9, 0]} material={bodyMaterial} castShadow>
        <boxGeometry args={[0.45, 0.8, 0.45]} />
      </mesh>
      <mesh position={[0, 4.32, 0]} material={accentMaterial}>
        <boxGeometry args={[0.3, 0.06, 0.06]} />
      </mesh>
    </group>
  );
}

export function BossEncounter({ kind, spawnAt, spawnAdds, onDefeated }: BossEncounterProps) {
  const config = BOSS_CONFIGS[kind];
  const { world, rapier } = useRapier();
  const characterRef = useRef<KinematicCharacter | null>(null);
  const groupRef = useRef<Group>(null);
  const warningRef = useRef<Mesh>(null);
  const laserRef = useRef<Mesh>(null);
  const coreRef = useRef<Mesh>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const fireballMeshes = useRef<Array<Mesh | null>>([]);
  const fireballs = useRef<Fireball[]>(
    Array.from({ length: 24 }, () => ({
      active: false,
      position: new Vector3(),
      direction: new Vector3(),
      life: 0,
    })),
  );
  const runtime = useRef<BossRuntime>(makeRuntime(config.maxHealth));
  const bossYaw = useRef(0);
  const flashUntil = useRef(0);
  const desiredVelocity = useRef(new Vector3());
  const tempDirection = useRef(new Vector3());
  const beamStart = useRef(new Vector3());
  const tempCore = useRef(new Vector3());

  const bodyMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: config.color,
        roughness: 0.62,
        metalness: 0.42,
        emissive: config.accent,
        emissiveIntensity: 0,
      }),
    [config.color, config.accent],
  );
  const darkMaterial = useMemo(
    () => new MeshStandardMaterial({ color: 0x181b1e, roughness: 0.5, metalness: 0.55 }),
    [],
  );
  const accentMaterial = useMemo(
    () => new MeshBasicMaterial({ color: config.accent, toneMapped: false }),
    [config.accent],
  );
  const laserGeometry = useMemo(() => new CylinderGeometry(0.5, 0.5, 1, 8, 1, true), []);
  const fireballGeometry = useMemo(() => new SphereGeometry(0.22, 12, 8), []);
  const fireballMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: 0xff6a2c,
        blending: AdditiveBlending,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      }),
    [],
  );
  const warningGeometry = useMemo(() => new RingGeometry(0.92, 1, 48), []);
  const warningMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: 0xff4b20,
        transparent: true,
        opacity: 0.5,
        blending: AdditiveBlending,
        depthWrite: false,
        side: 2,
      }),
    [],
  );
  const beamMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: 0xff6733,
        transparent: true,
        opacity: 0.75,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    const hud = {
      kind,
      name: config.name,
      health: runtime.current.health,
      maxHealth: config.maxHealth,
      phase: 1,
    };
    useGameStore.getState().setBoss(hud);
    useGameStore.getState().announce(`${config.name} 已锁定`);
    audio.setBossLayer(true);
    return () => {
      audio.setBossLayer(false);
      if (useGameStore.getState().boss?.kind === kind) useGameStore.getState().setBoss(null);
      warningMaterial.dispose();
      warningGeometry.dispose();
      laserGeometry.dispose();
      fireballGeometry.dispose();
      fireballMaterial.dispose();
      beamMaterial.dispose();
      bodyMaterial.dispose();
      darkMaterial.dispose();
      accentMaterial.dispose();
    };
  }, [accentMaterial, beamMaterial, bodyMaterial, config, darkMaterial, fireballGeometry, fireballMaterial, kind, laserGeometry, warningGeometry, warningMaterial]);

  useEffect(() => {
    const character = new KinematicCharacter(
      { world, rapier },
      {
        position: new Vector3(spawnAt.x, config.totalHeight / 2 + 0.02, spawnAt.z),
        radius: config.radius,
        totalHeight: config.totalHeight,
        collisionGroups: COLLISION_GROUPS.enemy,
        jumpSpeed: 0,
        gravity: 22,
        applyImpulsesToDynamicBodies: false,
      },
    );
    characterRef.current = character;
    const target = {
      isHeadshot: (point: Vector3) => {
        const position = character.getPosition();
        if (kind === "warden") {
          const forward = new Vector3(Math.sin(bossYaw.current), 0, Math.cos(bossYaw.current));
          const core = tempCore.current.copy(position).add(new Vector3(0, -0.08, 0)).addScaledVector(forward, 0.88);
          return point.distanceTo(core) <= (config.coreRadius ?? 0.8) + 0.12;
        }
        const feet = position.y - config.totalHeight / 2;
        return point.y >= feet + (config.headshotHeight ?? config.totalHeight);
      },
      applyDamage: (damage: number, _point: Vector3, headshot: boolean) => {
        if (runtime.current.dead) return;
        runtime.current.lastHeadshot = headshot;
        runtime.current.health = Math.max(0, runtime.current.health - damage);
        flashUntil.current = gameClock.elapsed + 0.12;
        updateHealthHud();
        const nextPhase =
          kind === "warden"
            ? runtime.current.health <= config.maxHealth * 0.33
              ? 3
              : runtime.current.health <= config.maxHealth * 0.66
                ? 2
                : 1
            : runtime.current.health <= config.maxHealth * 0.5
              ? 2
              : 1;
        if (nextPhase !== runtime.current.phase) {
          runtime.current.phase = nextPhase;
          useGameStore.getState().updateBossHealth(runtime.current.health, nextPhase);
          if (kind === "foreman" && nextPhase === 2) {
            spawnAdds("grunt", 2);
            useGameStore.getState().announce("工头暴怒 — 增援进入");
          } else if (kind === "warden" && nextPhase >= 2) {
            runtime.current.nextSummonAt = gameClock.elapsed + 8;
            useGameStore.getState().announce(
              nextPhase === 3 ? "熔炉守卫过载 — 核心暴露" : "熔炉守卫进入第二阶段",
            );
            if (nextPhase === 3) {
              spawnAdds("marksman", 2);
              runtime.current.marksmenSummoned = true;
            }
          }
        }
        if (runtime.current.health <= 0) die(character);
      },
    };
    registerWeaponHitTarget(character.handle, target);
    if (import.meta.env.DEV) {
      debugHooks.damageBoss = (amount) => {
        const point = character.getPosition(new Vector3());
        target.applyDamage(amount, point, false);
      };
    }
    return () => {
      unregisterWeaponHitTarget(character.handle);
      character.dispose();
      if (characterRef.current === character) characterRef.current = null;
      if (import.meta.env.DEV) debugHooks.damageBoss = null;
    };
  }, [config, kind, rapier, spawnAt.x, spawnAt.z, world]);

  const updateHealthHud = (): void => {
    useGameStore
      .getState()
      .updateBossHealth(runtime.current.health, runtime.current.phase);
  };

  const die = (character: KinematicCharacter): void => {
    const r = runtime.current;
    if (r.dead) return;
    r.dead = true;
    r.mode = "dead";
    r.attack = null;
    unregisterWeaponHitTarget(character.handle);
    character.setEnabled(false);
    hideLaser();
    for (const fireball of fireballs.current) fireball.active = false;
    const position = character.getPosition(new Vector3());
    useGameStore.getState().registerKill(kind, kind === "foreman" ? r.lastHeadshot : false);
    useGameStore.getState().setBoss(null);
    useGameStore.getState().announce(`${config.name} 已摧毁`);
    audio.playBossDeath(kind);
    for (let i = 0; i < 6; i++) {
      const offset = new Vector3((Math.random() - 0.5) * 2, Math.random() * 2.2, (Math.random() - 0.5) * 2);
      fx.enemyDeath(position.clone().add(offset), config.accent);
    }
    fx.screenShake(0.12);
    onDefeated();
  };

  const hideLaser = (): void => {
    if (laserRef.current) laserRef.current.visible = false;
  };

  useBeforePhysicsStep(() => {
    if (kind !== "foreman") return;
    const character = characterRef.current;
    if (!character || runtime.current.dead) return;
    if (useGameStore.getState().phase !== "playing") return;
    const r = runtime.current;
    const position = character.getPosition();
    let vx = 0;
    let vz = 0;
    if (r.mode === "charge") {
      vx = r.chargeDir.x * 14;
      vz = r.chargeDir.z * 14;
    } else if (r.mode === "idle") {
      const dx = playerRuntime.position.x - position.x;
      const dz = playerRuntime.position.z - position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 3.1 && distance > 0.01) {
        vx = (dx / distance) * config.speed;
        vz = (dz / distance) * config.speed;
      }
    }
    desiredVelocity.current.set(vx, 0, vz);
    character.step(desiredVelocity.current, false, PHYSICS_DT);
  });

  useFrame((_, rawDt) => {
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    const character = characterRef.current;
    const group = groupRef.current;
    if (!character || !group) return;
    const dt = Math.min(rawDt, 0.05);
    const now = gameClock.elapsed;
    const r = runtime.current;
    if (r.dead) return;
    if (!r.initialized) {
      r.initialized = true;
      r.nextAttackAt = now + 2.4;
      r.nextShockwaveAt = now + 4;
      r.nextSummonAt = now + 10;
    }

    const position = character.getPosition();
    const dx = playerRuntime.position.x - position.x;
    const dz = playerRuntime.position.z - position.z;
    const distance = Math.hypot(dx, dz);
    const targetYaw = Math.atan2(dx, dz);
    bossYaw.current = targetYaw;
    let deltaYaw = targetYaw - group.rotation.y;
    deltaYaw = Math.atan2(Math.sin(deltaYaw), Math.cos(deltaYaw));
    group.rotation.y += deltaYaw * (1 - Math.exp(-4 * dt));
    group.position.set(position.x, position.y - config.totalHeight / 2, position.z);
    if (import.meta.env.DEV) {
      bossDebug.position = { x: position.x, y: position.y, z: position.z };
      bossDebug.model = { x: group.position.x, y: group.position.y, z: group.position.z };
      bossDebug.mode = r.mode;
      bossDebug.health = r.health;
      bossDebug.attack = r.attack ?? "";
    }

    bodyMaterial.emissiveIntensity =
      now < flashUntil.current
        ? 1.2
        : r.mode === "windup"
          ? 0.35 + Math.sin(now * 12) * 0.15
          : 0.11;
    bodyMaterial.color.setHex(now < flashUntil.current ? 0xffffff : config.color);

    if (coreRef.current) {
      const pulse = 1 + Math.sin(now * 10) * 0.12;
      coreRef.current.scale.setScalar(pulse);
    }

    updateFireballs(dt, position);

    if (kind === "foreman") {
      updateForeman(now, distance, position);
    } else {
      updateWarden(now, distance, position);
    }

    updateCommonHud();
  });

  const updateCommonHud = (): void => {
    const boss = useGameStore.getState().boss;
    if (boss && boss.health !== runtime.current.health) {
      useGameStore.getState().updateBossHealth(runtime.current.health, runtime.current.phase);
    }
  };

  const updateForeman = (now: number, distance: number, position: Vector3): void => {
    const r = runtime.current;
    const warning = warningRef.current;
    if (warning) {
      warning.position.set(position.x, 0.035, position.z);
      warning.visible = r.mode === "windup";
      if (warning.visible) {
        const scale = 2.2 + Math.sin(now * 18) * 0.18;
        warning.scale.setScalar(scale);
      }
    }
    if (laserRef.current) laserRef.current.visible = false;

    if (r.mode === "idle" && now >= r.nextAttackAt) {
      r.attack = distance < 6.5 ? "slam" : "charge";
      r.mode = "windup";
      r.windupEndsAt = now + (r.attack === "slam" ? 1 : 0.9);
      audio.playBossTelegraph("foreman");
      return;
    }

    if (r.mode === "windup" && now >= r.windupEndsAt) {
      if (r.attack === "slam") {
        audio.playBossAttack("foreman");
        fx.shockwave(position, 6.8, 0xff5f24);
        if (distance <= 6.2 && playerRuntime.position.y < 1.18) {
          hurtPlayer(25, position);
        }
        r.mode = "recover";
        r.recoverUntil = now + 0.55;
        r.nextAttackAt = now + (r.phase >= 2 ? 2.0 : 2.5);
        r.attack = null;
      } else if (r.attack === "charge") {
        const dx = playerRuntime.position.x - position.x;
        const dz = playerRuntime.position.z - position.z;
        const len = Math.hypot(dx, dz) || 1;
        r.chargeDir.set(dx / len, 0, dz / len);
        r.mode = "charge";
        r.chargeUntil = now + 1.2;
        r.chargeHit = false;
        audio.playBossAttack("foreman");
      }
      return;
    }

    if (r.mode === "charge") {
      if (leftLeg.current) leftLeg.current.rotation.x = 0.3;
      if (rightLeg.current) rightLeg.current.rotation.x = -0.3;
      if (!r.chargeHit && distance <= 2.3) {
        r.chargeHit = true;
        hurtPlayer(30, position);
        fx.screenShake(0.09);
      }
      if (now >= r.chargeUntil) {
        r.mode = "recover";
        r.recoverUntil = now + 2;
        r.nextAttackAt = now + 3.2;
      }
      return;
    }

    if (r.mode === "recover" && now >= r.recoverUntil) {
      r.mode = "idle";
    }

    const left = leftArm.current;
    const right = rightArm.current;
    if (left) left.rotation.x = r.mode === "windup" ? -1.35 : Math.sin(now * 2) * 0.06;
    if (right) right.rotation.x = r.mode === "windup" ? -1.7 : Math.sin(now * 2 + 1) * 0.06;
    if (leftLeg.current) leftLeg.current.rotation.x = 0;
    if (rightLeg.current) rightLeg.current.rotation.x = 0;
  };

  const updateWarden = (now: number, distance: number, position: Vector3): void => {
    const r = runtime.current;
    if (warningRef.current) warningRef.current.visible = r.mode === "windup" && r.attack === "shockwave";

    if (r.phase >= 2 && r.runnersSummoned < 4 && now >= r.nextSummonAt) {
      spawnAdds("runner", 2);
      r.runnersSummoned += 2;
      r.nextSummonAt = now + 20;
      useGameStore.getState().announce("熔炉守卫召来突袭者");
    }
    if (r.phase >= 3 && !r.marksmenSummoned) {
      r.marksmenSummoned = true;
      spawnAdds("marksman", 2);
    }

    if (r.mode === "idle") {
      if (now >= r.nextShockwaveAt && distance <= 8) {
        r.attack = "shockwave";
        r.mode = "windup";
        r.windupEndsAt = now + 0.8;
        audio.playBossTelegraph("warden");
        return;
      }
      if (now >= r.nextAttackAt) {
        const chooseLaser = !r.lastAttackWasLaser;
        r.attack = chooseLaser ? "laser" : "fireball";
        r.lastAttackWasLaser = chooseLaser;
        r.mode = "windup";
        r.windupEndsAt = now + (chooseLaser ? 1.1 : 0.8);
        if (chooseLaser) r.laserBaseYaw = Math.atan2(
          playerRuntime.position.x - position.x,
          playerRuntime.position.z - position.z,
        );
        audio.playBossTelegraph("warden");
        return;
      }
    }

    if (r.mode === "windup" && now >= r.windupEndsAt) {
      if (r.attack === "shockwave") {
        audio.playBossAttack("warden");
        fx.shockwave(position, 8.2, 0xff5f24);
        if (distance <= 8 && playerRuntime.position.y < 1.18) hurtPlayer(25, position);
        r.nextShockwaveAt = now + 6;
        r.mode = "recover";
        r.recoverUntil = now + 0.65;
        r.nextAttackAt = now + (r.phase >= 3 ? 1.8 : r.phase >= 2 ? 2.4 : 3.0);
      } else if (r.attack === "fireball") {
        audio.playBossAttack("warden");
        spawnFireballs(position);
        r.mode = "recover";
        r.recoverUntil = now + 0.5;
        r.nextAttackAt = now + (r.phase >= 3 ? 1.8 : r.phase >= 2 ? 2.4 : 3.0);
      } else if (r.attack === "laser") {
        audio.playBossAttack("warden");
        r.mode = "active";
        r.activeEndsAt = now + (r.phase >= 3 ? 2.4 : 1.25);
        r.laserDamageAt = now;
        r.attack = "laser";
      }
      return;
    }

    if (r.mode === "active" && r.attack === "laser") {
      const duration = r.phase >= 3 ? 2.4 : 1.25;
      const rawProgress = MathUtils.clamp(1 - (r.activeEndsAt - now) / duration, 0, 1);
      const t =
        r.phase >= 3
          ? rawProgress < 0.5
            ? rawProgress * 2
            : (rawProgress - 0.5) * 2
          : rawProgress;
      const yaw = r.laserBaseYaw - 1.05 + t * 2.1;
      const dir = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const start = beamStart.current.set(position.x, position.y - 0.1, position.z).addScaledVector(dir, 1.3);
      if (laserRef.current) {
        laserRef.current.visible = true;
        setBeam(laserRef.current, start, dir, 45, r.phase >= 3 ? 0.3 : 0.22);
        beamMaterial.opacity = 0.7 + Math.sin(now * 30) * 0.2;
      }
      if (now >= r.laserDamageAt) {
        r.laserDamageAt = now + 0.5;
        const toPlayer = tempDirection.current.copy(playerRuntime.eyePosition).sub(start);
        const forward = toPlayer.dot(dir);
        if (forward > 0) {
          const perp = toPlayer.clone().addScaledVector(dir, -forward).length();
          if (perp < 1.1 && hasLineOfSight({ world, rapier }, start, playerRuntime.eyePosition)) {
            hurtPlayer(12, position);
          }
        }
      }
      if (now >= r.activeEndsAt) {
        hideLaser();
        r.mode = "recover";
        r.recoverUntil = now + 0.5;
        r.nextAttackAt = now + (r.phase >= 3 ? 1.8 : r.phase >= 2 ? 2.4 : 3.0);
      }
      return;
    }

    if (r.mode === "windup" && r.attack === "laser" && laserRef.current) {
      const dir = new Vector3(
        Math.sin(r.laserBaseYaw),
        0,
        Math.cos(r.laserBaseYaw),
      );
      const start = beamStart.current.set(position.x, position.y - 0.1, position.z).addScaledVector(dir, 1.3);
      laserRef.current.visible = true;
      setBeam(laserRef.current, start, dir, 45, 0.035);
      beamMaterial.opacity = 0.28 + Math.sin(now * 26) * 0.14;
      return;
    }
    if (r.attack !== "laser") hideLaser();

    if (r.mode === "recover" && now >= r.recoverUntil) {
      r.mode = "idle";
      r.attack = null;
    }
  };

  const spawnFireballs = (position: Vector3): void => {
    const forward = new Vector3(Math.sin(bossYaw.current), 0, Math.cos(bossYaw.current));
    const start = new Vector3(position.x, position.y + 0.1, position.z).addScaledVector(forward, 1.7);
    const base = new Vector3(
      playerRuntime.eyePosition.x - start.x,
      playerRuntime.eyePosition.y - start.y,
      playerRuntime.eyePosition.z - start.z,
    ).normalize();
    let spawned = 0;
    for (const fireball of fireballs.current) {
      if (spawned >= 8) break;
      if (fireball.active) continue;
      const angle = (-25 + spawned * (50 / 7)) * (Math.PI / 180);
      fireball.direction.copy(base).applyAxisAngle(UP, angle).normalize();
      fireball.position.copy(start);
      fireball.life = 6;
      fireball.active = true;
      spawned += 1;
    }
    fx.muzzleFlash(start, base);
  };

  const updateFireballs = (dt: number, bossPosition: Vector3): void => {
    const ctx = { world, rapier };
    for (let i = 0; i < fireballs.current.length; i++) {
      const fireball = fireballs.current[i];
      const mesh = fireballMeshes.current[i];
      if (!mesh) continue;
      if (!fireball.active) {
        mesh.visible = false;
        continue;
      }
      const previous = fireball.position.clone();
      const next = previous.clone().addScaledVector(fireball.direction, 8 * dt);
      if (!hasLineOfSight(ctx, previous, next)) {
        fireball.active = false;
        mesh.visible = false;
        fx.impact(previous, fireball.direction.clone().negate(), 0xff7a33);
        continue;
      }
      if (next.distanceTo(playerRuntime.position) <= 1.0) {
        fireball.active = false;
        mesh.visible = false;
        hurtPlayer(12, bossPosition);
        fx.spark(next, new Vector3(0, 1, 0), 0xff8a45);
        continue;
      }
      fireball.position.copy(next);
      fireball.life -= dt;
      if (fireball.life <= 0) {
        fireball.active = false;
        mesh.visible = false;
      } else {
        mesh.visible = true;
        mesh.position.copy(next);
        mesh.scale.setScalar(0.9 + Math.sin((fireball.life + i) * 12) * 0.15);
      }
    }
  };

  return (
    <>
      <group ref={groupRef}>
        {kind === "foreman" ? (
          <ForemanModel
            bodyMaterial={bodyMaterial}
            darkMaterial={darkMaterial}
            accentMaterial={accentMaterial}
            leftArm={leftArm}
            rightArm={rightArm}
            leftLeg={leftLeg}
            rightLeg={rightLeg}
          />
        ) : (
          <WardenModel
            bodyMaterial={bodyMaterial}
            darkMaterial={darkMaterial}
            accentMaterial={accentMaterial}
            coreRef={coreRef}
          />
        )}
      </group>
      <mesh
        ref={warningRef}
        geometry={warningGeometry}
        material={warningMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[spawnAt.x, 0.035, spawnAt.z]}
        visible={false}
      />
      <mesh
        ref={laserRef}
        geometry={laserGeometry}
        material={beamMaterial}
        visible={false}
        frustumCulled={false}
        renderOrder={10}
      />
      {Array.from({ length: 24 }).map((_, index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            fireballMeshes.current[index] = mesh;
          }}
          geometry={fireballGeometry}
          material={fireballMaterial}
          visible={false}
          frustumCulled={false}
        />
      ))}
    </>
  );
}
