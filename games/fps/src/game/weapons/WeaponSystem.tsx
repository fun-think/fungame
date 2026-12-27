import { useFrame, useThree } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3 } from "three";
import { audio, type ImpactSurface } from "../audio";
import { gameClock } from "../clock";
import {
  DEFAULT_WEAPON,
  MAX_SPREAD_DEG,
  MOVEMENT_SPREAD_DEG,
  WEAPONS,
  WEAPON_ORDER,
} from "../config/weapons";
import { fx } from "../effects/FxManager";
import { inputState } from "../input";
import { weaponHitTargets } from "../physics/hitTargets";
import { castWeaponRay } from "../physics/queries";
import { playerRuntime } from "../playerRuntime";
import { useGameStore } from "../store";
import type { WeaponId } from "../types";
import { WeaponController } from "./WeaponController";
import { spreadDirection } from "./spread";
import { getWeaponMuzzle, WeaponViewModel, type WeaponViewState } from "./WeaponViewModel";

const cameraDirection = new Vector3();
const muzzle = new Vector3();
const right = new Vector3();
const up = new Vector3();
const endPoint = new Vector3();

/** 根据命中点 / 碰撞体推断表面材质：动态货箱是金属，地面是混凝土，墙面按位置随机 */
function classifyImpact(
  world: ReturnType<typeof useRapier>["world"],
  colliderHandle: number,
  point: Vector3,
): ImpactSurface {
  const collider = world.getCollider(colliderHandle);
  const body = collider?.parent();
  if (body?.isDynamic()) return "metal";
  if (point.y < 0.3) return "concrete";
  return Math.random() < 0.62 ? "concrete" : "metal";
}

export function WeaponSystem() {
  const { camera } = useThree();
  const { world, rapier } = useRapier();
  const queryContext = useMemo(() => ({ world, rapier }), [world, rapier]);
  const controller = useMemo(() => new WeaponController(WEAPONS, DEFAULT_WEAPON), []);
  const bloom = useRef(0);
  // 连射计数：短时间内连续开火时后坐力逐步放大（recoilRamp），并让步枪曳光按固定间隔出现
  const fireStreak = useRef(0);
  const lastShotAt = useRef(-999);
  const shotIndex = useRef(0);
  const supplyNonce = useRef(useGameStore.getState().supplyNonce);
  const viewState = useRef<WeaponViewState>({
    weaponId: DEFAULT_WEAPON,
    ads: false,
    kick: 0,
    reloading: false,
    reloadProgress: 0,
    switching: false,
    switchProgress: 0,
    sprinting: false,
  });

  const syncAmmo = () => {
    const snapshot = controller.getSnapshot(gameClock.elapsed);
    useGameStore.getState().syncAmmo(snapshot.weaponId, snapshot.magazine, snapshot.reserve);
  };

  useEffect(() => {
    syncAmmo();
    return () => {
      playerRuntime.adsHeld = false;
      document.documentElement.style.setProperty("--crosshair-gap", "6px");
      document.documentElement.style.setProperty("--crosshair-opacity", "1");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, frameDelta) => {
    const dt = Math.min(frameDelta, 0.05);
    const store = useGameStore.getState();
    const playing = store.phase === "playing";

    if (store.supplyNonce !== supplyNonce.current) {
      controller.resupply();
      supplyNonce.current = store.supplyNonce;
      syncAmmo();
    }

    if (!playing) {
      playerRuntime.adsHeld = false;
      viewState.current.ads = false;
      viewState.current.reloading = false;
      viewState.current.switching = false;
      viewState.current.sprinting = false;
      viewState.current.kick = MathUtils.damp(viewState.current.kick, 0, 13, dt);
      bloom.current = Math.max(0, bloom.current - dt * 10);
      return;
    }

    const ads = inputState.isMouseDown(2) && !playerRuntime.sprinting;
    playerRuntime.adsHeld = ads;
    viewState.current.ads = ads;

    let switchTo: WeaponId | null = null;
    if (inputState.consumeKeyPress("Digit1")) switchTo = "pistol";
    else if (inputState.consumeKeyPress("Digit2")) switchTo = "rifle";
    else if (inputState.consumeKeyPress("Digit3")) switchTo = "shotgun";
    if (!switchTo) {
      const wheel = inputState.consumeWheel();
      if (wheel !== 0) {
        const index = WEAPON_ORDER.indexOf(controller.currentId);
        const next =
          wheel > 0
            ? WEAPON_ORDER[(index + 1) % WEAPON_ORDER.length]
            : WEAPON_ORDER[(index + WEAPON_ORDER.length - 1) % WEAPON_ORDER.length];
        switchTo = next;
      }
    }

    const triggerPressed = inputState.consumeMousePress(0);
    const triggerHeld = inputState.isMouseDown(0);
    const reloadPressed = inputState.consumeKeyPress("KeyR");
    // 允许空中开火（不再因为离地而吞键）；冲刺时按开火会在 Player 中自动收枪
    const canFire = !playerRuntime.sprinting;

    const events = controller.update(gameClock.elapsed, {
      triggerHeld,
      triggerPressed,
      reloadPressed,
      switchTo,
      canFire,
    });

    for (const event of events) {
      if (event.type === "fired") {
        syncAmmo();
        audio.playWeapon(event.weaponId);
        useGameStore.getState().registerShotFired();
        const config = WEAPONS[event.weaponId];
        const wasAds = playerRuntime.adsHeld;
        const adsFactor = wasAds ? 0.7 : 1;
        // 连发后坐递增：短时间内的连续射击让后坐力逐步放大到 recoilRamp 上限（点射 / 单发保持首发稳定）
        const tNow = gameClock.elapsed;
        fireStreak.current = tNow - lastShotAt.current < config.fireInterval * 2.6 ? fireStreak.current + 1 : 0;
        lastShotAt.current = tNow;
        const ramp = 1 + (config.recoilRamp - 1) * Math.min(1, fireStreak.current / 9);
        viewState.current.kick = Math.min(2.6, viewState.current.kick + config.viewKick * (wasAds ? 0.8 : 1));
        bloom.current = Math.min(MAX_SPREAD_DEG, bloom.current + config.spreadPerShotDeg);
        // 镜头后坐：上跳 + 左右交替的水平摆动 + 横滚，连发时叠加（后坐回正由 Player 指数衰减）
        playerRuntime.recoilPitch += config.recoilPitchDeg * ramp * adsFactor * (0.82 + Math.random() * 0.36);
        const swaySign = fireStreak.current % 2 === 0 ? 1 : -1;
        playerRuntime.recoilYaw +=
          (swaySign * 0.55 + (Math.random() - 0.5) * 0.9) * config.recoilYawDeg * (wasAds ? 0.6 : 1) * ramp;
        const rollSign = Math.random() < 0.5 ? -1 : 1;
        playerRuntime.recoilRoll += rollSign * config.recoilYawDeg * (0.45 + Math.random() * 0.55) * adsFactor * ramp;
        // FOV 冲击：开火瞬间视野短暂外扩，配合枪身上跳与镜头后坐
        playerRuntime.fovKick = Math.min(2.8, playerRuntime.fovKick + config.fovKickDeg * adsFactor);
        fx.screenShake(
          (config.id === "shotgun" ? 0.05 : config.id === "pistol" ? 0.015 : 0.011) *
            (wasAds ? 0.75 : 1),
        );
        fireWeapon(config, wasAds);
      } else if (event.type === "reload-start" || event.type === "reload-complete") {
        syncAmmo();
        if (event.type === "reload-start") audio.playReload(event.weaponId, event.duration);
      } else if (event.type === "switch-start") {
        syncAmmo();
        audio.playSwitch();
      } else if (event.type === "switch-complete") {
        syncAmmo();
        playerRuntime.weaponId = controller.currentId;
      } else if (event.type === "dry-fire") {
        audio.playDryFire();
      }
    }

    const snapshot = controller.getSnapshot(gameClock.elapsed);
    const config = WEAPONS[snapshot.weaponId];
    playerRuntime.weaponId = snapshot.weaponId;
    viewState.current.weaponId = snapshot.weaponId;
    viewState.current.reloading = snapshot.isReloading;
    viewState.current.reloadProgress = snapshot.reloadProgress;
    viewState.current.switching = snapshot.isSwitching;
    viewState.current.switchProgress = snapshot.switchProgress;
    viewState.current.sprinting = playerRuntime.sprinting;
    viewState.current.kick = MathUtils.damp(viewState.current.kick, 0, 13, dt);

    bloom.current = Math.max(0, bloom.current - config.spreadRecoveryDegPerSecond * dt);
    const movementSpread = playerRuntime.moving
      ? MOVEMENT_SPREAD_DEG * (ads ? 0.4 : 1)
      : 0;
    const spread = Math.min(
      MAX_SPREAD_DEG,
      (ads ? config.spreadAdsDeg : config.spreadHipDeg) + movementSpread + bloom.current,
    );
    const gap = Math.min(30, 4 + spread * 2.35);
    document.documentElement.style.setProperty("--crosshair-gap", `${gap.toFixed(1)}px`);
    document.documentElement.style.setProperty("--crosshair-opacity", ads ? "0.22" : "1");
  });

  function fireWeapon(config: (typeof WEAPONS)[keyof typeof WEAPONS], wasAds: boolean): void {
    shotIndex.current += 1;
    camera.getWorldDirection(cameraDirection);
    const origin = camera.position.clone();
    const movementSpread = playerRuntime.moving ? MOVEMENT_SPREAD_DEG * (wasAds ? 0.4 : 1) : 0;
    const spread = Math.min(
      MAX_SPREAD_DEG,
      (wasAds ? config.spreadAdsDeg : config.spreadHipDeg) + movementSpread + bloom.current,
    );
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    // 枪口焰从视图模型的枪口位置喷出（含开火后坐位移），而不是固定在画面中心
    getWeaponMuzzle(camera, config.id, wasAds, muzzle, viewState.current.kick);
    fx.muzzleFlash(muzzle, cameraDirection, config.id, true);

    let anyHit = false;
    let anyHeadshot = false;
    let killedTarget = false;
    const killsBefore = useGameStore.getState().stats.kills;
    // 步枪曳光每 2 发出现一次（真实弹链通常每隔几发才有一枚曳光弹），避免连发时形成光柱
    const tracerEvery = config.id === "rifle" ? 2 : 1;
    const drawTracer = shotIndex.current % tracerEvery === 0;
    for (let pellet = 0; pellet < config.pellets; pellet++) {
      const direction = spreadDirection(cameraDirection, spread);
      const hit = castWeaponRay(queryContext, origin, direction, config.range);
      if (hit) {
        endPoint.copy(hit.point);
        const target = weaponHitTargets.get(hit.colliderHandle);
        if (target) {
          anyHit = true;
          const headshot = target.isHeadshot(hit.point);
          anyHeadshot = anyHeadshot || headshot;
          const damage = config.damage * (headshot ? config.headshotMultiplier : 1);
          const killsBeforeHit = useGameStore.getState().stats.kills;
          target.applyDamage(damage, hit.point, headshot);
          // 致命一击（或霰弹已击杀该目标的后续弹丸）：命中火花改用冷色，不再冒黄光
          killedTarget = killedTarget || useGameStore.getState().stats.kills > killsBeforeHit;
          fx.spark(
            hit.point,
            hit.normal,
            headshot ? 0xffe3a0 : 0xffb45e,
            headshot,
            direction,
            config.pellets > 1,
            killedTarget,
          );
        } else {
          const surface = classifyImpact(world, hit.colliderHandle, hit.point);
          fx.impact(hit.point, hit.normal, 0xffc46b, surface, direction);
          // 霰弹多颗弹丸命中时按概率抽样播放，避免一枪叠 8 层撞击声
          if (config.pellets === 1 || Math.random() < 0.45) audio.playImpact(hit.point, surface);
          const collider = world.getCollider(hit.colliderHandle);
          const body = collider?.parent();
          if (body?.isDynamic()) {
            const impulse = config.damage * 0.09;
            body.applyImpulseAtPoint(
              { x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse },
              { x: hit.point.x, y: hit.point.y, z: hit.point.z },
              true,
            );
          }
        }
      } else {
        endPoint.copy(origin).addScaledVector(direction, config.range);
      }
      // 霰弹只给前几颗弹丸画曳光，避免一枪叠满屏亮线
      if (drawTracer && (config.pellets === 1 || pellet < 2)) {
        fx.tracer(muzzle, endPoint, config.id === "shotgun" ? 0xffc27a : 0xffd18a);
      }
    }

    if (anyHit) {
      const store = useGameStore.getState();
      const killed = store.stats.kills > killsBefore;
      store.registerShotHit();
      store.flashHit(anyHeadshot, killed);
      audio.playHit(anyHeadshot, killed);
    }
  }

  return <WeaponViewModel stateRef={viewState} />;
}
