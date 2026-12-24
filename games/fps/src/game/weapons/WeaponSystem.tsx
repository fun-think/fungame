import { useFrame, useThree } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3 } from "three";
import { audio } from "../audio";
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
import { WeaponViewModel, type WeaponViewState } from "./WeaponViewModel";

const cameraDirection = new Vector3();
const muzzle = new Vector3();
const right = new Vector3();
const up = new Vector3();
const endPoint = new Vector3();

export function WeaponSystem() {
  const { camera } = useThree();
  const { world, rapier } = useRapier();
  const queryContext = useMemo(() => ({ world, rapier }), [world, rapier]);
  const controller = useMemo(() => new WeaponController(WEAPONS, DEFAULT_WEAPON), []);
  const bloom = useRef(0);
  const supplyNonce = useRef(useGameStore.getState().supplyNonce);
  const viewState = useRef<WeaponViewState>({
    weaponId: DEFAULT_WEAPON,
    ads: false,
    kick: 0,
    reloading: false,
    reloadProgress: 0,
    switching: false,
    switchProgress: 0,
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
      viewState.current.kick = MathUtils.damp(viewState.current.kick, 0, 16, dt);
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
    const canFire = playerRuntime.grounded && !playerRuntime.sprinting;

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
        viewState.current.kick = Math.min(1.6, viewState.current.kick + 0.85);
        bloom.current = Math.min(MAX_SPREAD_DEG, bloom.current + config.spreadPerShotDeg);
        playerRuntime.recoilPitch += config.recoilPitchDeg * (wasAds ? 0.65 : 1) * (0.82 + Math.random() * 0.36);
        playerRuntime.recoilYaw += (Math.random() - 0.5) * 2 * config.recoilYawDeg * (wasAds ? 0.6 : 1);
        fx.screenShake(config.id === "shotgun" ? 0.035 : 0.009);
        fireWeapon(config, wasAds);
      } else if (event.type === "reload-start" || event.type === "reload-complete") {
        syncAmmo();
        if (event.type === "reload-start") audio.playReload(event.weaponId);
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
    viewState.current.kick = MathUtils.damp(viewState.current.kick, 0, 16, dt);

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
  });

  function fireWeapon(config: (typeof WEAPONS)[keyof typeof WEAPONS], wasAds: boolean): void {
    camera.getWorldDirection(cameraDirection);
    const origin = camera.position.clone();
    const movementSpread = playerRuntime.moving ? MOVEMENT_SPREAD_DEG * (wasAds ? 0.4 : 1) : 0;
    const spread = Math.min(
      MAX_SPREAD_DEG,
      (wasAds ? config.spreadAdsDeg : config.spreadHipDeg) + movementSpread + bloom.current,
    );
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    muzzle
      .copy(camera.position)
      .addScaledVector(cameraDirection, 0.48)
      .addScaledVector(right, wasAds ? 0.035 : 0.13)
      .addScaledVector(up, -0.12);
    fx.muzzleFlash(muzzle, cameraDirection);

    let anyHit = false;
    let anyHeadshot = false;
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
          target.applyDamage(damage, hit.point, headshot);
          if (headshot) fx.spark(hit.point, hit.normal, 0xffdb72);
          else fx.spark(hit.point, hit.normal, 0xffa45c);
        } else {
          fx.impact(hit.point, hit.normal);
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
      fx.tracer(muzzle, endPoint);
    }

    if (anyHit) {
      useGameStore.getState().registerShotHit();
      useGameStore.getState().flashHit(anyHeadshot);
      audio.playHit(anyHeadshot);
    }
  }

  return <WeaponViewModel stateRef={viewState} />;
}
