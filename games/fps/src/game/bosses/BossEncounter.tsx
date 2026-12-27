import { useFrame } from "@react-three/fiber";
import { useBeforePhysicsStep, useRapier } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  Quaternion,
  RingGeometry,
  SpriteMaterial,
  Vector3,
} from "three";
import { audio } from "../audio";
import { spawnActor, type ActorInstance } from "../assets/ActorRig";
import { useModelLibrary, type PropAsset } from "../assets/library";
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

/** Boss 击毁演出：向后倒地时长 / 从倒下开始到爆炸消失的总时长（秒，按 gameClock 推进） */
const BOSS_DEATH_FALL_SECONDS = 0.62;
const BOSS_DEATH_VANISH_SECONDS = 1.2;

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

/** 火球发光贴图（径向渐变，加色混合） */
function makeFireGlowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, "rgba(255,236,190,1)");
    gradient.addColorStop(0.38, "rgba(255,140,50,0.85)");
    gradient.addColorStop(1, "rgba(255,70,10,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/** 单个 Boss 火球弹体：GLB 模型 + 加色辉光（模板加载完成后挂上） */
function FireballProjectile({
  asset,
  glowTexture,
  assignRef,
}: {
  asset: PropAsset | undefined;
  glowTexture: CanvasTexture;
  assignRef: (node: Group | null) => void;
}) {
  const material = useMemo(() => {
    if (!asset) return null;
    const mat = asset.material.clone();
    mat.emissiveIntensity = 1.15;
    return mat;
  }, [asset]);
  const model = useMemo(() => {
    if (!asset || !material) return null;
    const clone = asset.template.clone(true);
    clone.traverse((obj) => {
      const mesh = obj as Mesh;
      if (mesh.isMesh) mesh.material = material;
    });
    return clone;
  }, [asset, material]);
  const spriteMaterial = useMemo(
    () =>
      new SpriteMaterial({
        map: glowTexture,
        color: 0xff8a3c,
        transparent: true,
        opacity: 0.9,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    [glowTexture],
  );
  useEffect(() => {
    return () => {
      material?.dispose();
      spriteMaterial.dispose();
    };
  }, [material, spriteMaterial]);
  return (
    <group ref={assignRef} visible={false}>
      {model && <primitive object={model} scale={0.55} />}
      <sprite scale={[1.35, 1.35, 1.35]} material={spriteMaterial} />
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
  const coreLightRef = useRef<PointLight>(null);
  const fireballRefs = useRef<Array<Group | null>>([]);
  const animKeyRef = useRef("");
  const movingRef = useRef(false);
  const moveSpeedRef = useRef(0);
  const fireballs = useRef<Fireball[]>(
    Array.from({ length: 24 }, () => ({
      active: false,
      position: new Vector3(),
      direction: new Vector3(),
      life: 0,
    })),
  );
  const runtime = useRef<BossRuntime>(makeRuntime(config.maxHealth));
  const onDefeatedRef = useRef(onDefeated);
  onDefeatedRef.current = onDefeated;
  const deathRef = useRef<{
    startedAt: number;
    feetY: number;
    baseYaw: number;
    side: number;
    nextSmokeAt: number;
    position: Vector3;
  } | null>(null);
  const bossYaw = useRef(0);
  const flashUntil = useRef(0);
  const desiredVelocity = useRef(new Vector3());
  const tempDirection = useRef(new Vector3());
  const beamStart = useRef(new Vector3());
  const tempCore = useRef(new Vector3());

  /** Warden 炉心在归一化模型上的位置：高度 0.62、前方 0.22（与 Blender 资产一致） */
  const coreOffsetY = config.totalHeight * 0.12;
  const coreForward = config.totalHeight * 0.22;

  /* Blender 烘焙骨骼动画模型（foreman / warden）与火球 GLB */
  const library = useModelLibrary();
  const modelAsset = library.actors[kind];
  const rig = useMemo(
    () => (modelAsset ? spawnActor(modelAsset, config.totalHeight) : null),
    [modelAsset, config.totalHeight],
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
  const fireballAsset = library.props.fireball;
  const fireGlowTexture = useMemo(() => makeFireGlowTexture(), []);
  useEffect(() => () => fireGlowTexture.dispose(), [fireGlowTexture]);

  const laserGeometry = useMemo(() => new CylinderGeometry(0.5, 0.5, 1, 8, 1, true), []);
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
      beamMaterial.dispose();
    };
  }, [beamMaterial, config, kind, laserGeometry, warningGeometry, warningMaterial]);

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
          const core = tempCore.current
            .copy(position)
            .add(new Vector3(0, coreOffsetY, 0))
            .addScaledVector(forward, coreForward);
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
        rigRef.current?.animator.flash(1);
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
    if (warningRef.current) warningRef.current.visible = false;
    for (const fireball of fireballs.current) fireball.active = false;
    for (const ref of fireballRefs.current) {
      if (ref) ref.visible = false;
    }
    if (coreLightRef.current) coreLightRef.current.intensity = 0;
    const position = character.getPosition(new Vector3());
    useGameStore.getState().registerKill(kind, kind === "foreman" ? r.lastHeadshot : false);
    useGameStore.getState().setBoss(null);
    useGameStore.getState().announce(`${config.name} 已摧毁`);
    audio.playBossDeath(kind);
    fx.screenShake(0.12);
    // 不立刻结算：先向后倒地并持续冒灰黑烟，随后在爆炸浓烟中消失（由 useFrame 的击毁演出推进）
    const group = groupRef.current;
    if (group) {
      group.rotation.order = "YXZ";
      group.rotation.x = 0;
      group.rotation.z = 0;
    }
    const now = gameClock.elapsed;
    deathRef.current = {
      startedAt: now,
      feetY: position.y - config.totalHeight / 2,
      baseYaw: group?.rotation.y ?? bossYaw.current,
      side: Math.random() < 0.5 ? -1 : 1,
      nextSmokeAt: now + 0.02,
      position,
    };
  };

  /** Boss 击毁演出：机体向后倒地，沿机身持续冒出大团灰黑烟，最后在多点位爆炸浓烟中消失 */
  const updateBossDeath = (
    group: Group,
    death: NonNullable<typeof deathRef.current>,
    now: number,
    dt: number,
  ): void => {
    const elapsed = Math.max(0, now - death.startedAt);
    const fall = Math.min(1, elapsed / BOSS_DEATH_FALL_SECONDS);
    const eased = 1 - Math.pow(1 - fall, 3);
    const angle = eased * Math.PI * 0.46;
    group.position.set(death.position.x, death.feetY - eased * 0.16, death.position.z);
    group.rotation.set(0, death.baseYaw, 0);
    group.rotation.order = "YXZ";
    group.rotation.x = -angle;
    group.rotation.z = eased * 0.12 * death.side;
    rigRef.current?.animator.update(dt);
    if (coreLightRef.current) coreLightRef.current.intensity = 0;
    if (elapsed < BOSS_DEATH_VANISH_SECONDS - 0.1 && now >= death.nextSmokeAt) {
      death.nextSmokeAt = now + 0.06;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      const upX = -sinA * Math.sin(death.baseYaw);
      const upZ = -sinA * Math.cos(death.baseYaw);
      const h = config.totalHeight * (0.25 + Math.random() * 0.6);
      const sx = death.position.x + upX * h + (Math.random() - 0.5) * 0.5;
      const sy = death.feetY + cosA * h + (Math.random() - 0.5) * 0.25;
      const sz = death.position.z + upZ * h + (Math.random() - 0.5) * 0.5;
      fx.smolder(tempDirection.current.set(sx, sy, sz), (config.totalHeight / 1.8) * 1.35);
    }
    if (elapsed >= BOSS_DEATH_VANISH_SECONDS) {
      const pos = death.position;
      deathRef.current = null;
      if (rigRef.current) rigRef.current.root.visible = false;
      // 多点位爆炸烟团覆盖庞大机体
      for (let i = 0; i < 5; i++) {
        const ox = (Math.random() - 0.5) * 2.0;
        const oy = (Math.random() - 0.5) * 1.4;
        const oz = (Math.random() - 0.5) * 2.0;
        fx.enemyDeath(pos.clone().add(new Vector3(ox, oy, oz)));
      }
      fx.screenShake(0.1);
      onDefeatedRef.current();
    }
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
    moveSpeedRef.current = Math.hypot(vx, vz);
    movingRef.current = r.mode === "idle" && moveSpeedRef.current > 0.2;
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
    if (r.dead) {
      const death = deathRef.current;
      if (death) updateBossDeath(group, death, now, dt);
      return;
    }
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

    /* 受击闪白与蓄力发光由 rig.animator 驱动；这里只更新炉心点光源位置与脉动 */
    if (coreLightRef.current) {
      const forwardX = Math.sin(group.rotation.y);
      const forwardZ = Math.cos(group.rotation.y);
      coreLightRef.current.position.set(
        position.x + forwardX * (coreForward + 0.25),
        position.y + coreOffsetY + 0.1,
        position.z + forwardZ * (coreForward + 0.25),
      );
      const charging = r.mode === "windup" && (r.attack === "laser" || r.attack === "fireball");
      coreLightRef.current.intensity = (charging ? 70 : 38) + Math.sin(now * 10) * 10;
    }

    if (kind !== "foreman") {
      movingRef.current = false;
      moveSpeedRef.current = 0;
    }
    updateFireballs(dt, position);

    if (kind === "foreman") {
      updateForeman(now, distance, position);
    } else {
      updateWarden(now, distance, position);
    }

    driveBossAnimation();
    rigRef.current?.animator.update(dt);
    if (import.meta.env.DEV) {
      bossDebug.anim = rigRef.current?.animator.currentLoop ?? "";
    }

    updateCommonHud();
  });

  /** 按 Boss 行为模式驱动骨骼动画片段（前摇一次性片段与逻辑时序对齐） */
  const driveBossAnimation = (): void => {
    const animator = rigRef.current?.animator;
    if (!animator) return;
    const r = runtime.current;
    const key = `${r.mode}:${r.attack ?? ""}`;
    const entered = animKeyRef.current !== key;
    animKeyRef.current = key;

    if (kind === "foreman") {
      if (r.mode === "windup" && r.attack === "slam") {
        animator.setLoop("idle");
        if (entered) {
          // slam 片段 40 帧（1.333s），砸地关键帧约在 60% 处：timeScale 0.8 → 1.0s 落锤
          animator.playOnce("slam", 0.8, 0.08);
          animator.flash(0.4);
        }
        return;
      }
      if (r.mode === "windup" && r.attack === "charge") {
        animator.setLoop("charge", 0.65, 0.12);
        if (entered) animator.flash(0.4);
        return;
      }
      if (r.mode === "charge") {
        animator.setLoop("charge", 1.35, 0.1);
        return;
      }
    } else {
      if (r.mode === "windup") {
        if (r.attack === "shockwave") {
          animator.setLoop("idle");
          if (entered) {
            // shockwave 片段 36 帧（1.2s），砸地关键帧约在 54% 处：timeScale 0.81 → 0.8s 落锤
            animator.playOnce("shockwave", 0.81, 0.08);
            animator.flash(0.4);
          }
          return;
        }
        if (r.attack === "fireball") {
          animator.setLoop("idle");
          if (entered) {
            // fireball 片段 30 帧（1.0s），前推发射约在 60% 处：timeScale 0.75 → 0.8s 发射
            animator.playOnce("fireball", 0.75, 0.08);
            animator.flash(0.4);
          }
          return;
        }
        if (r.attack === "laser") {
          animator.setLoop("idle");
          if (entered) {
            // laser_charge 片段 26 帧（0.867s）：timeScale 0.79 → 1.1s 蓄力完成
            animator.playOnce("laser_charge", 0.79, 0.1);
            animator.flash(0.45);
          }
          return;
        }
      }
      if (r.mode === "active" && r.attack === "laser") {
        animator.setLoop("laser", 1.2, 0.06);
        return;
      }
    }

    if (movingRef.current) {
      // walk 循环（已按正确方向倒序）在 timeScale=1 时的贴地速度（m/s）：按实际移动速度换算播放倍率，避免脚底打滑
      const walkNaturalSpeed = kind === "foreman" ? 1.04 : 1.08;
      animator.setLoop("walk", MathUtils.clamp(moveSpeedRef.current / walkNaturalSpeed, 0.55, 2.4), 0.18);
    } else {
      animator.setLoop("idle", 1, 0.2);
    }
  };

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
      const start = beamStart.current
        .set(position.x, position.y + coreOffsetY, position.z)
        .addScaledVector(dir, coreForward + 0.15);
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
      const start = beamStart.current
        .set(position.x, position.y + coreOffsetY, position.z)
        .addScaledVector(dir, coreForward + 0.15);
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
    const start = new Vector3(position.x, position.y + coreOffsetY, position.z).addScaledVector(
      forward,
      coreForward + 0.35,
    );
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
      const mesh = fireballRefs.current[i];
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
        mesh.rotation.x += dt * 5;
        mesh.rotation.y += dt * 3.2;
      }
    }
  };

  return (
    <>
      <group ref={groupRef}>{rig && <primitive object={rig.root} />}</group>
      {kind === "warden" && (
        <pointLight
          ref={coreLightRef}
          position={[spawnAt.x, config.totalHeight * 0.62, spawnAt.z]}
          color="#ff5722"
          intensity={38}
          distance={9}
          decay={2}
        />
      )}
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
        <FireballProjectile
          key={index}
          asset={fireballAsset}
          glowTexture={fireGlowTexture}
          assignRef={(node) => {
            fireballRefs.current[index] = node;
          }}
        />
      ))}
    </>
  );
}
