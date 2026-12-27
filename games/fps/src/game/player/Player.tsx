import { PointerLockControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { CollisionEnterPayload } from "@react-three/rapier";
import { Ecctrl, type EcctrlHandle } from "ecctrl";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ElementRef,
} from "react";
import { Euler, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { audio } from "../audio";
import { ARENA, PLAYER } from "../config/gameplay";
import { WEAPONS } from "../config/weapons";
import { debugHooks } from "../debug";
import { fx } from "../effects/FxManager";
import { inputState } from "../input";
import { COLLISION_GROUPS, GROUP } from "../physics/collisionGroups";
import { playerRuntime, resetPlayerRuntime } from "../playerRuntime";
import { useGameStore } from "../store";
import { applyLook } from "./look";

const PITCH_LIMIT = MathUtils.degToRad(PLAYER.pitchLimitDeg);
const CAPSULE_HALF_HEIGHT = PLAYER.totalHeight / 2 - PLAYER.radius;
// ecctrl hovers the capsule this far above the ground with its spring.
const ECCTRL_FLOAT_HEIGHT = 0.2;
const MAX_SLOPE_ANGLE = MathUtils.degToRad(PLAYER.maxSlopeDeg);
// three-stdlib's PointerLockControls multiplies mouse movement by this value.
const POINTER_MOUSE_SENSITIVITY = 0.002;
const eyeOffset = new Vector3(
  0,
  PLAYER.eyeHeight - PLAYER.totalHeight / 2 - ECCTRL_FLOAT_HEIGHT,
  0,
);
const ZERO_AXES = { forward: 0, right: 0 };
const lookEuler = new Euler(0, 0, 0, "YXZ");
const mouseEuler = new Euler(0, 0, 0, "YXZ");
const bobOffset = new Vector3();
const rightVector = new Vector3();

/**
 * First-person player: ecctrl owns the Rapier capsule and movement, Drei's
 * PointerLockControls owns physical mouse look, and the camera additively
 * layers recoil, shake and bob on top of the locked look orientation.
 */
export function Player() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const ecctrlRef = useRef<EcctrlHandle>(null);
  const controlsRef = useRef<ElementRef<typeof PointerLockControls>>(null);
  const settingsRef = useRef(useGameStore.getState().settings);
  const lastMousePitch = useRef(0);
  const shakePhase = useRef(0);
  const footstepTimer = useRef(0);
  const wasGrounded = useRef(true);
  const fovRef = useRef<number>(PLAYER.baseFov);
  const lastCollisionShake = useRef(0);
  const landDip = useRef(0);
  const strafeRoll = useRef(0);

  const spawn = useMemo<[number, number, number]>(() => [...ARENA.playerSpawn], []);
  const lookCamera = useMemo(() => {
    const sensor = new PerspectiveCamera(PLAYER.baseFov, 1, 0.1, 50);
    sensor.rotation.order = "YXZ";
    return sensor;
  }, []);
  const lockElement = useMemo(
    () =>
      typeof document === "undefined"
        ? null
        : document.querySelector<HTMLElement>(".canvas-layer"),
    [],
  );

  /**
   * Invert-Y is applied after PointerLockControls has updated its sensor
   * camera. Flipping the delta (instead of negating the current pitch) keeps
   * the current view stable when the setting changes mid-run.
   */
  const handleMouseLook = useCallback(() => {
    const settings = settingsRef.current;
    mouseEuler.setFromQuaternion(lookCamera.quaternion, "YXZ");
    const rawPitch = mouseEuler.x;
    const pitch = settings.invertY
      ? 2 * lastMousePitch.current - rawPitch
      : rawPitch;
    const clamped = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
    mouseEuler.set(clamped, mouseEuler.y, 0, "YXZ");
    lookCamera.quaternion.setFromEuler(mouseEuler);
    lastMousePitch.current = clamped;
  }, [lookCamera]);

  /**
   * Rapier collision feedback: bumping into enemies or dynamic crates shakes
   * the view based on the physical impact speed.
   */
  const handlePlayerCollision = useCallback((payload: CollisionEnterPayload) => {
    const ownBody = ecctrlRef.current?.body;
    const otherBody = payload.other.rigidBody;
    if (!ownBody || !otherBody) return;
    const membership = payload.other.collider.collisionGroups() >>> 16;
    const hitsEnemy = (membership & (1 << GROUP.ENEMY)) !== 0;
    const hitsProp = (membership & (1 << GROUP.PROP)) !== 0;
    if (!hitsEnemy && !hitsProp) return;
    const otherVelocity = otherBody.linvel();
    const ownVelocity = ownBody.linvel();
    const impactSpeed = Math.hypot(
      otherVelocity.x - ownVelocity.x,
      otherVelocity.y - ownVelocity.y,
      otherVelocity.z - ownVelocity.z,
    );
    if (impactSpeed < 3) return;
    const now = performance.now();
    if (now - lastCollisionShake.current < 220) return;
    lastCollisionShake.current = now;
    fx.screenShake(Math.min(0.04, 0.006 + impactSpeed * 0.003));
  }, []);

  useEffect(() => {
    resetPlayerRuntime();
    const initial = new Vector3(...ARENA.playerSpawn);
    playerRuntime.position.copy(initial);
    playerRuntime.eyePosition.copy(initial).add(eyeOffset);
    lookEuler.set(0, ARENA.playerYaw, 0, "YXZ");
    lookCamera.quaternion.setFromEuler(lookEuler);
    lastMousePitch.current = 0;

    camera.rotation.order = "YXZ";
    camera.near = 0.04;
    camera.far = 220;
    camera.position.copy(playerRuntime.eyePosition);
    camera.rotation.set(0, ARENA.playerYaw, 0, "YXZ");
    const initialFov = useGameStore.getState().settings.fov;
    camera.fov = initialFov;
    fovRef.current = initialFov;
    camera.updateProjectionMatrix();

    const controls = controlsRef.current;
    if (controls) {
      controls.minPolarAngle = Math.PI / 2 - PITCH_LIMIT;
      controls.maxPolarAngle = Math.PI / 2 + PITCH_LIMIT;
      controls.pointerSpeed =
        (PLAYER.baseLookSensitivity / POINTER_MOUSE_SENSITIVITY) *
        settingsRef.current.sensitivity;
      controls.isLocked =
        lockElement !== null && document.pointerLockElement === lockElement;
    }

    if (import.meta.env.DEV) {
      debugHooks.teleportPlayer = (x, z) => {
        const body = ecctrlRef.current?.body;
        if (!body) return;
        const y = PLAYER.totalHeight / 2 + ECCTRL_FLOAT_HEIGHT + 0.02;
        body.setTranslation({ x, y, z }, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.wakeUp();
        playerRuntime.position.set(x, y, z);
        playerRuntime.eyePosition.copy(playerRuntime.position).add(eyeOffset);
      };
      debugHooks.setPlayerLook = (yaw, pitch) => {
        const clamped = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
        lookEuler.set(clamped, yaw, 0, "YXZ");
        lookCamera.quaternion.setFromEuler(lookEuler);
        lastMousePitch.current = clamped;
        playerRuntime.yaw = yaw;
        playerRuntime.pitch = clamped;
        playerRuntime.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      };
    }

    return () => {
      if (import.meta.env.DEV) {
        debugHooks.teleportPlayer = null;
        debugHooks.setPlayerLook = null;
      }
      playerRuntime.colliderHandle = -1;
    };
  }, [camera, lookCamera, lockElement]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(Math.max(rawDelta, 0), 0.05);
    const store = useGameStore.getState();
    const settings = store.settings;
    const phase = store.phase;
    settingsRef.current = settings;
    const canLook = phase === "playing" || phase === "countdown";
    const adsScale = playerRuntime.adsHeld
      ? WEAPONS[playerRuntime.weaponId].adsSensitivityScale
      : 1;

    // Gamepad look is merged here; physical mouse look is handled by Drei.
    const virtualLook = inputState.consumeVirtualLook();
    if (canLook && (virtualLook.x !== 0 || virtualLook.y !== 0)) {
      lookEuler.setFromQuaternion(lookCamera.quaternion, "YXZ");
      const next = applyLook(
        { yaw: lookEuler.y, pitch: lookEuler.x },
        virtualLook.x,
        virtualLook.y,
        settings.sensitivity,
        settings.invertY,
        adsScale,
      );
      lookEuler.set(next.pitch, next.yaw, 0, "YXZ");
      lookCamera.quaternion.setFromEuler(lookEuler);
      lastMousePitch.current = next.pitch;
    }

    lookEuler.setFromQuaternion(lookCamera.quaternion, "YXZ");
    const yaw = lookEuler.y;
    const pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, lookEuler.x));
    playerRuntime.yaw = yaw;
    playerRuntime.pitch = pitch;
    playerRuntime.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));

    const handle = ecctrlRef.current;
    if (handle) {
      const collider = handle.collider;
      if (collider) playerRuntime.colliderHandle = collider.handle;
      playerRuntime.position.copy(handle.currPos);
      playerRuntime.eyePosition.copy(playerRuntime.position).add(eyeOffset);
      playerRuntime.grounded = handle.isOnGround;
    }

    const controls = controlsRef.current;
    if (controls) {
      controls.pointerSpeed =
        (PLAYER.baseLookSensitivity / POINTER_MOUSE_SENSITIVITY) *
        settings.sensitivity *
        adsScale;
      if (lockElement) {
        const locked = document.pointerLockElement === lockElement;
        if (controls.isLocked !== locked) controls.isLocked = locked;
      }
    }

    const playing = phase === "playing";
    const axes = playing ? inputState.getMoveAxes() : ZERO_AXES;
    const moving = Math.abs(axes.forward) + Math.abs(axes.right) > 0.01;
    // 按住开火会自动收枪（中断冲刺），让「冲刺中遇到敌人直接开火」不需要先松 Shift
    const triggerHeld = playing && inputState.isMouseDown(0);
    const sprinting =
      playing && moving && inputState.isSprinting() && !playerRuntime.adsHeld && !triggerHeld;
    playerRuntime.moving = moving;
    playerRuntime.sprinting = sprinting;
    const jump = playing ? inputState.consumeKeyPress("Space") : false;
    if (handle) {
      handle.setMovement({
        joystick: { x: axes.right, y: axes.forward },
        run: sprinting,
        jump,
      });
      // ecctrl applies impulses toward maxWalk/maxRun speed. Clamp the result
      // to the currently held gun's ADS speed without React state updates.
      if (playing && moving && handle.body) {
        const speedLimit = playerRuntime.adsHeld
          ? WEAPONS[playerRuntime.weaponId].adsMoveSpeed
          : sprinting
            ? PLAYER.sprintSpeed
            : PLAYER.walkSpeed;
        const velocity = handle.body.linvel();
        const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
        if (horizontalSpeed > speedLimit + 0.05) {
          const scale = speedLimit / horizontalSpeed;
          handle.body.setLinvel(
            {
              x: velocity.x * scale,
              y: velocity.y,
              z: velocity.z * scale,
            },
            true,
          );
        }
      }
    }

    const weapon = WEAPONS[playerRuntime.weaponId];
    const targetFov = playerRuntime.adsHeld ? weapon.adsFov : settings.fov;
    fovRef.current = MathUtils.damp(fovRef.current, targetFov, 12, dt);
    // 开火 FOV 冲击：短暂外扩（镜头被后坐推开）后快速回落
    playerRuntime.fovKick = MathUtils.damp(playerRuntime.fovKick, 0, PLAYER.fovKickRecovery, dt);
    if (Math.abs(playerRuntime.fovKick) < 0.002) playerRuntime.fovKick = 0;
    const appliedFov = fovRef.current + playerRuntime.fovKick;
    if (Math.abs(camera.fov - appliedFov) > 0.004) {
      camera.fov = appliedFov;
      camera.updateProjectionMatrix();
    }

    const recovery = Math.exp(-PLAYER.cameraRecoilRecovery * dt);
    playerRuntime.recoilPitch *= recovery;
    playerRuntime.recoilYaw *= recovery;
    playerRuntime.recoilRoll *= recovery;
    if (Math.abs(playerRuntime.recoilPitch) < 0.001) playerRuntime.recoilPitch = 0;
    if (Math.abs(playerRuntime.recoilYaw) < 0.001) playerRuntime.recoilYaw = 0;
    if (Math.abs(playerRuntime.recoilRoll) < 0.001) playerRuntime.recoilRoll = 0;

    const shakeEnabled = settings.cameraShake;
    const shake = shakeEnabled ? playerRuntime.shake : 0;
    playerRuntime.shake = MathUtils.damp(playerRuntime.shake, 0, 18, dt);
    shakePhase.current += dt * (28 + shake * 90);

    if (playing) {
      if (playerRuntime.grounded && !wasGrounded.current) {
        audio.playFootstep(true);
        // 落地瞬间镜头轻微下沉，再快速回弹
        landDip.current = Math.max(landDip.current, 0.035);
        fx.screenShake(0.008);
      }
      wasGrounded.current = playerRuntime.grounded;
      if (playerRuntime.moving && playerRuntime.grounded) {
        footstepTimer.current += dt * (playerRuntime.sprinting ? 1.42 : 1);
        const interval = 0.38;
        if (footstepTimer.current >= interval) {
          footstepTimer.current = 0;
          audio.playFootstep(playerRuntime.sprinting);
        }
      } else {
        footstepTimer.current = Math.min(footstepTimer.current, 0.2);
      }
    }

    const movingAmount =
      playerRuntime.moving && playerRuntime.grounded && !playerRuntime.adsHeld
        ? 1
        : 0;
    if (movingAmount > 0) {
      const sprintFactor = playerRuntime.sprinting ? 1.45 : 1;
      playerRuntime.bobPhase += dt * PLAYER.bobFrequency * sprintFactor;
    }
    const bobStrength = movingAmount * (playerRuntime.sprinting ? 1.35 : 1);
    bobOffset.set(
      Math.cos(playerRuntime.bobPhase) * PLAYER.bobAmplitude * 0.45 * bobStrength,
      Math.sin(playerRuntime.bobPhase * 2) * PLAYER.bobAmplitude * bobStrength,
      0,
    );
    rightVector.set(Math.cos(yaw), 0, -Math.sin(yaw));
    landDip.current = MathUtils.damp(landDip.current, 0, 11, dt);
    let lateralSpeed = 0;
    if (handle?.body) {
      const velocity = handle.body.linvel();
      lateralSpeed = velocity.x * rightVector.x + velocity.z * rightVector.z;
    }
    const rollTarget = playerRuntime.grounded ? -lateralSpeed * 0.002 : 0;
    strafeRoll.current = MathUtils.damp(strafeRoll.current, rollTarget, 9, dt);
    camera.position.copy(playerRuntime.eyePosition);
    camera.position.addScaledVector(rightVector, bobOffset.x);
    camera.position.y += bobOffset.y - landDip.current;
    if (shake > 0.0001) {
      camera.position.x += Math.sin(shakePhase.current * 1.7) * shake * 0.35;
      camera.position.y += Math.cos(shakePhase.current * 2.1) * shake * 0.3;
    }

    const recoilPitchRad = MathUtils.degToRad(playerRuntime.recoilPitch);
    const recoilYawRad = MathUtils.degToRad(playerRuntime.recoilYaw);
    const recoilRollRad = MathUtils.degToRad(playerRuntime.recoilRoll);
    const shakePitch =
      shake > 0.0001 ? Math.sin(shakePhase.current * 1.9) * shake * 0.25 : 0;
    const shakeYaw =
      shake > 0.0001 ? Math.cos(shakePhase.current * 1.4) * shake * 0.25 : 0;
    camera.rotation.set(
      pitch + recoilPitchRad + shakePitch,
      yaw + recoilYawRad + shakeYaw,
      Math.sin(playerRuntime.bobPhase) * 0.0015 * bobStrength + recoilRollRad + strafeRoll.current,
      "YXZ",
    );

    audio.updateListener(camera);
  });

  return (
    <>
      <Ecctrl
        ref={ecctrlRef}
        position={spawn}
        capsuleHalfHeight={CAPSULE_HALF_HEIGHT}
        capsuleRadius={PLAYER.radius}
        floatHeight={ECCTRL_FLOAT_HEIGHT}
        slopeMaxAngle={MAX_SLOPE_ANGLE}
        maxWalkVel={PLAYER.walkSpeed}
        maxRunVel={PLAYER.sprintSpeed}
        jumpVel={PLAYER.jumpSpeed}
        fallingGravityScale={1.6}
        fallingMaxVel={24}
        enableToggleRun={false}
        canSleep={false}
        collisionGroups={COLLISION_GROUPS.player}
        onCollisionEnter={handlePlayerCollision}
      />
      <PointerLockControls
        ref={controlsRef}
        camera={lookCamera}
        domElement={lockElement ?? undefined}
        selector=".canvas-layer"
        onChange={handleMouseLook}
      />
    </>
  );
}
