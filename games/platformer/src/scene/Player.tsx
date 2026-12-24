import { useCallback, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { MODELS } from "../game/assets";
import { cameraCtl, input, pad, playerState } from "../game/runtime";
import { useGameStore } from "../game/store";
import { sfx } from "../game/audio";

const RADIUS = 0.42;
const HALF = 0.44;
const FOOT = RADIUS + HALF;
const MODEL_SCALE = 0.45;

const WALK_SPEED = 6.5;
const SPRINT_SPEED = 9.3;
const JUMP_VELOCITY = 13.6;
const AIR_JUMP_VELOCITY = 11.8;

const DOWN = { x: 0, y: -1, z: 0 };

export function Player() {
  const bodyRef = useRef<RapierRigidBody>(null);
  const visualRef = useRef<THREE.Group>(null);
  const modelRoot = useRef<THREE.Group>(null);
  const { world, rapier } = useRapier();
  const { scene, animations } = useGLTF(MODELS.character);
  const { actions } = useAnimations(animations, modelRoot);

  const spawn = useGameStore.getState().checkpoint;
  const current = useRef("Idle");
  const airJumps = useRef(1);
  const lastGroundedAt = useRef(0);
  const wasGrounded = useRef(false);
  const animLockUntil = useRef(0);
  const lastHitAt = useRef(0);
  const flashUntil = useRef(0);

  useEffect(() => {
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
  }, [scene]);

  const play = useCallback(
    (name: string, fade = 0.18, once = false) => {
      if (current.current === name) return;
      const next = actions[name];
      if (!next) return;
      const prev = actions[current.current];
      next.reset();
      next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      next.clampWhenFinished = once;
      next.fadeIn(fade).play();
      if (prev && prev !== next) prev.fadeOut(fade);
      current.current = name;
    },
    [actions],
  );

  useEffect(() => {
    play("Idle", 0.01);

    const damage = (from: THREE.Vector3) => {
      const store = useGameStore.getState();
      if (store.phase !== "playing") return;
      const now = performance.now();
      if (now - lastHitAt.current < 1300) return;
      lastHitAt.current = now;
      flashUntil.current = now + 1200;
      store.hit();
      sfx("hit");
      play("HitReact", 0.08, true);
      animLockUntil.current = now + 420;

      const rb = bodyRef.current;
      if (rb) {
        const p = rb.translation();
        const dx = p.x - from.x;
        const dz = p.z - from.z;
        const len = Math.hypot(dx, dz) || 1;
        rb.setLinvel({ x: (dx / len) * 7.5, y: 8.5, z: (dz / len) * 7.5 }, true);
      }
      if (useGameStore.getState().hearts <= 0) useGameStore.getState().die();
    };

    const respawn = () => {
      const store = useGameStore.getState();
      const rb = bodyRef.current;
      if (!rb || store.phase !== "playing") return;
      store.hit();
      sfx("hit");
      if (useGameStore.getState().hearts <= 0) {
        useGameStore.getState().die();
        return;
      }
      const [x, y, z] = store.checkpoint;
      rb.setTranslation({ x, y, z }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      playerState.position.set(x, y, z);
      lastHitAt.current = performance.now();
      flashUntil.current = performance.now() + 700;
    };

    const bounce = (power: number) => {
      const rb = bodyRef.current;
      if (!rb) return;
      const v = rb.linvel();
      rb.setLinvel({ x: v.x, y: power, z: v.z }, true);
    };

    playerState.api.damage = damage;
    playerState.api.respawn = respawn;
    playerState.api.bounce = bounce;

    return () => {
      playerState.api.damage = () => {};
      playerState.api.respawn = () => {};
      playerState.api.bounce = () => {};
    };
  }, [actions, play]);

  useFrame((_, delta) => {
    const rb = bodyRef.current;
    if (!rb) return;
    const dt = Math.min(delta, 0.05);
    const now = performance.now();
    const store = useGameStore.getState();

    const p = rb.translation();
    const v = rb.linvel();
    playerState.position.set(p.x, p.y, p.z);
    playerState.velocity.set(v.x, v.y, v.z);

    const ray = new rapier.Ray(p, DOWN);
    const hit = world.castRay(ray, FOOT + 0.3, true, undefined, undefined, undefined, rb);
    const grounded = !!hit && hit.timeOfImpact <= FOOT + 0.16 && v.y < 2.5;
    playerState.grounded = grounded;

    if (grounded) {
      airJumps.current = 1;
      lastGroundedAt.current = now;
    }

    if (visualRef.current) {
      const blink = now < flashUntil.current;
      visualRef.current.visible = !blink || Math.floor(now / 80) % 2 === 0;
    }

    if (store.phase !== "playing") {
      if (store.phase === "dead") {
        const dead = actions["Death"];
        if (dead && current.current !== "Death") {
          actions[current.current]?.fadeOut(0.15);
          dead.reset().fadeIn(0.15).play();
          current.current = "Death";
        }
      }
      if (grounded) rb.setLinvel({ x: 0, y: v.y, z: 0 }, true);
      return;
    }

    if (p.y < -20) {
      playerState.api.respawn();
      return;
    }

    const keys = input.keys;
    const forward =
      (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
      (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) +
      pad.moveY;
    const strafe =
      (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
      (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) +
      pad.moveX;

    const sin = Math.sin(cameraCtl.yaw);
    const cos = Math.cos(cameraCtl.yaw);
    let mx = strafe * cos - forward * sin;
    let mz = -strafe * sin - forward * cos;
    const len = Math.hypot(mx, mz);
    const strength = Math.min(1, len);
    if (len > 1e-4) {
      mx /= len;
      mz /= len;
    }

    const sprinting = keys.has("ShiftLeft") || keys.has("ShiftRight") || pad.sprint;
    const boost = store.thunderUntil > now ? 1.35 : 1;
    const targetSpeed = strength > 1e-3 ? (sprinting ? SPRINT_SPEED : WALK_SPEED) * strength * boost : 0;
    const accel = grounded ? 16 : 6.5;
    const k = 1 - Math.exp(-accel * dt);
    const nvx = v.x + (mx * targetSpeed - v.x) * k;
    const nvz = v.z + (mz * targetSpeed - v.z) * k;

    let vy = v.y;
    if (now - input.jumpAt < 150) {
      if (grounded || now - lastGroundedAt.current < 130) {
        vy = JUMP_VELOCITY;
        input.jumpAt = -1;
        sfx("jump");
        animLockUntil.current = 0;
      } else if (airJumps.current > 0) {
        vy = AIR_JUMP_VELOCITY;
        airJumps.current = 0;
        input.jumpAt = -1;
        sfx("jump");
        animLockUntil.current = 0;
      }
    }

    rb.setLinvel({ x: nvx, y: vy, z: nvz }, true);

    if (visualRef.current && len > 1e-4) {
      const targetRotation = Math.atan2(mx, mz);
      const visual = visualRef.current;
      let diff = targetRotation - visual.rotation.y;
      diff = ((diff + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      visual.rotation.y += diff * Math.min(1, dt * 14);
    }

    if (grounded) {
      if (!wasGrounded.current && v.y < -4) {
        play("Jump_Land", 0.08, true);
        animLockUntil.current = now + 240;
      }
      wasGrounded.current = true;
      if (now >= animLockUntil.current) {
        play(len > 1e-3 ? "Run" : "Idle");
      }
    } else {
      wasGrounded.current = false;
      play(v.y > 0.5 ? "Jump" : "Jump_Idle", 0.12, v.y > 0.5);
    }

    const run = actions["Run"];
    if (run) run.setEffectiveTimeScale(0.85 + Math.min(1, Math.hypot(v.x, v.z) / SPRINT_SPEED) * 0.5);
  });

  return (
    <RigidBody
      ref={bodyRef}
      position={spawn}
      colliders={false}
      enabledRotations={[false, false, false]}
      canSleep={false}
      ccd
      linearDamping={0}
      angularDamping={0}
    >
      <CapsuleCollider args={[HALF, RADIUS]} friction={0.2} restitution={0} />
      <group ref={visualRef} position={[0, -FOOT, 0]}>
        <group ref={modelRoot} scale={MODEL_SCALE}>
          <primitive object={scene} />
        </group>
      </group>
    </RigidBody>
  );
}
