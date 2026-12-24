import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  CapsuleCollider,
  RigidBody,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from "@react-three/rapier";
import * as THREE from "three";
import { MAG_SIZE, useGameStore } from "../store/gameStore";
import { combat } from "./combat";
import { spawnEffect } from "./effects";
import { sfx } from "./audio";
import { spawnBullet } from "./bullets";
import { getActiveGamepad, rumble } from "./rumble";
import { getPickups, clearPickups, removePickup } from "./pickups";
import {
  createAvatarController,
  Mannequin,
  type AvatarController,
  type AvatarHands,
} from "./Mannequin";

const WEAPONS = {
  rifle: { interval: 0.11, damage: 14, recoil: 0.016, muzzle: "#c9fbff" },
  pistol: { interval: 0.21, damage: 20, recoil: 0.03, muzzle: "#ffe3a3" },
};
const WALK_SPEED = 6;
const SPRINT_SPEED = 9.5;
const CROUCH_SPEED = 3.2;
const MELEE_RANGE = 2.6;
const MELEE_DAMAGE = 42;
const MELEE_COOLDOWN = 0.55;
const MELEE_ARC = 0.3;
const DODGE_TIME = 0.3;
const DODGE_SPEED = 13;
const DODGE_COOLDOWN = 1.1;
const MELEE_CLIPS = [
  "Melee_Unarmed_Attack_Punch_A",
  "Melee_Unarmed_Attack_Kick",
  "Melee_1H_Attack_Chop",
  "Melee_1H_Attack_Slice_Horizontal",
  "Melee_2H_Attack_Chop",
  "Melee_2H_Attack_Slice",
  "Melee_Dualwield_Attack_Chop",
];

export function Player() {
  const { world } = useRapier();
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);

  const bodyRef = useRef<RapierRigidBody | null>(null);
  const colliderRef = useRef<RapierCollider | null>(null);
  const modelRef = useRef<THREE.Group>(null);
  const gunRef = useRef<THREE.Group>(null);
  const gunTip = useRef<THREE.Group>(null);
  const avatarCtl = useRef<AvatarController>(createAvatarController());
  const hands = useRef<AvatarHands | null>(null);
  const mouseHeld = useRef(false);
  const padJump = useRef(false);
  const padReload = useRef(false);
  const padMelee = useRef(false);
  const padDodge = useRef(false);
  const padSwitch = useRef(false);
  const padBlock = useRef(false);
  const mouseBlock = useRef(false);
  const blocking = useRef(false);
  const crouched = useRef(false);
  const meleeCd = useRef(0);
  const jumped = useRef(false);
  const dodgeT = useRef(0);
  const dodgeCd = useRef(0);
  const dodgeDir = useRef(new THREE.Vector3(0, 0, -1));
  const input = useRef({ x: 0, z: 0 });
  const sawEnemies = useRef(false);
  const blockHitSeen = useRef(0);
  const prevPhase = useRef("menu");

  const controller = useMemo(() => world.createCharacterController(0.02), [world]);

  useEffect(() => {
    controller.enableAutostep(0.45, 0.25, true);
    controller.enableSnapToGround(0.5);
    controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((32 * Math.PI) / 180);
    controller.setApplyImpulsesToDynamicBodies(true);
    return () => {
      world.removeCharacterController(controller);
    };
  }, [world, controller]);

  const keys = useRef(new Set<string>());
  const yaw = useRef(0);
  const pitch = useRef(-0.14);
  const recoil = useRef(0);
  const vy = useRef(0);
  const grounded = useRef(false);
  const velocity = useRef(new THREE.Vector3());
  const firing = useRef(false);
  const cooldown = useRef(0);
  const walkPhase = useRef(0);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const cameraRay = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const vec = useMemo(
    () => ({
      forward: new THREE.Vector3(),
      right: new THREE.Vector3(),
      move: new THREE.Vector3(),
      look: new THREE.Vector3(),
      pivot: new THREE.Vector3(),
      muzzle: new THREE.Vector3(),
      end: new THREE.Vector3(),
      back: new THREE.Vector3(),
      handA: new THREE.Vector3(),
      handB: new THREE.Vector3(),
    }),
    [],
  );

  const melee = () => {
    const store = useGameStore.getState();
    if (store.phase !== "playing" || meleeCd.current > 0) return;
    meleeCd.current = MELEE_COOLDOWN;

    const avatar = avatarCtl.current;
    avatar.oneShot = MELEE_CLIPS[Math.floor(Math.random() * MELEE_CLIPS.length)];
    avatar.oneShotId += 1;
    sfx.melee();
    rumble(70, 0.3, 0.4);

    const forwardX = -Math.sin(yaw.current);
    const forwardZ = -Math.cos(yaw.current);
    let hits = 0;
    for (const enemy of combat.enemies.values()) {
      if (!enemy.alive || !enemy.group) continue;
      const dx = enemy.group.position.x - combat.playerPos.x;
      const dz = enemy.group.position.z - combat.playerPos.z;
      const distance = Math.hypot(dx, dz);
      if (distance > MELEE_RANGE || distance < 0.0001) continue;
      if ((dx * forwardX + dz * forwardZ) / distance < MELEE_ARC) continue;
      vec.end.set(enemy.group.position.x, enemy.group.position.y + 1.1, enemy.group.position.z);
      enemy.takeDamage(MELEE_DAMAGE, vec.end, false);
      store.registerHit(false);
      spawnEffect("explosion", vec.end, vec.end, "#ffd166", 0.6);
      hits += 1;
    }

    if (hits > 0) {
      combat.shake = Math.min(0.5, combat.shake + 0.24);
      rumble(170, 0.8, 1);
    }
  };

  const dodge = () => {
    const store = useGameStore.getState();
    if (store.phase !== "playing" || dodgeCd.current > 0 || !grounded.current) return;
    dodgeCd.current = DODGE_COOLDOWN;
    dodgeT.current = DODGE_TIME;

    const forwardX = -Math.sin(yaw.current);
    const forwardZ = -Math.cos(yaw.current);
    const rightX = Math.cos(yaw.current);
    const rightZ = -Math.sin(yaw.current);
    let dirX = forwardX * input.current.z + rightX * input.current.x;
    let dirZ = forwardZ * input.current.z + rightZ * input.current.x;
    const length = Math.hypot(dirX, dirZ);
    if (length < 0.01) {
      dirX = -forwardX;
      dirZ = -forwardZ;
    } else {
      dirX /= length;
      dirZ /= length;
    }
    dodgeDir.current.set(dirX, 0, dirZ);

    const forwardDot = dirX * forwardX + dirZ * forwardZ;
    const rightDot = dirX * rightX + dirZ * rightZ;
    let clip = "Dodge_Forward";
    if (forwardDot < -0.5) clip = "Dodge_Backward";
    else if (forwardDot < 0.5) clip = rightDot > 0 ? "Dodge_Right" : "Dodge_Left";

    const avatar = avatarCtl.current;
    avatar.oneShot = clip;
    avatar.oneShotId += 1;
    rumble(90, 0.35, 0.45);
  };

  const toggleWeapon = () => {
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    store.setWeapon(store.weapon === "rifle" ? "pistol" : "rifle");
    sfx.reload();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space") event.preventDefault();
      keys.current.add(event.code);
      if (event.code === "KeyR") {
        const store = useGameStore.getState();
        if (store.phase === "playing" && !store.reloading && store.ammo < MAG_SIZE) {
          store.reload();
          sfx.reload();
        }
      }
      if (event.code === "KeyF" && !event.repeat) melee();
      if (event.code === "KeyV" && !event.repeat) dodge();
      if (event.code === "KeyC" && !event.repeat) crouched.current = !crouched.current;
      if (event.code === "Digit1") useGameStore.getState().setWeapon("rifle");
      if (event.code === "Digit2") useGameStore.getState().setWeapon("pistol");
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keys.current.delete(event.code);
    };
    const onBlur = () => {
      keys.current.clear();
      mouseHeld.current = false;
      firing.current = false;
      mouseBlock.current = false;
      blocking.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      if (!document.pointerLockElement) return;
      if (useGameStore.getState().phase !== "playing") return;
      yaw.current -= event.movementX * 0.0022;
      pitch.current = THREE.MathUtils.clamp(pitch.current - event.movementY * 0.0022, -1.0, 0.5);
    };
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 2) {
        mouseBlock.current = true;
        return;
      }
      if (event.button !== 0) return;
      if (useGameStore.getState().phase === "playing") {
        mouseHeld.current = true;
        firing.current = true;
      }
    };
    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 2) {
        mouseBlock.current = false;
        return;
      }
      if (event.button === 0) {
        mouseHeld.current = false;
        firing.current = false;
      }
    };
    const onCanvasClick = () => {
      if (useGameStore.getState().phase === "playing" && !document.pointerLockElement) {
        void gl.domElement.requestPointerLock();
      }
    };
    const preventContext = (event: MouseEvent) => event.preventDefault();
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mouseup", onMouseUp);
    gl.domElement.addEventListener("click", onCanvasClick);
    gl.domElement.addEventListener("contextmenu", preventContext);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mouseup", onMouseUp);
      gl.domElement.removeEventListener("click", onCanvasClick);
      gl.domElement.removeEventListener("contextmenu", preventContext);
    };
  }, [gl]);

  const fire = () => {
    const store = useGameStore.getState();
    const stats = WEAPONS[store.weapon];
    if (!store.shoot()) {
      if (!store.reloading) sfx.empty();
      return;
    }
    sfx.shoot();
    rumble(store.weapon === "pistol" ? 70 : 45, 0.22, 0.4);
    if (useGameStore.getState().reloading) sfx.reload();
    recoil.current = Math.min(0.07, recoil.current + stats.recoil);

    ndc.set((Math.random() - 0.5) * 0.012, (Math.random() - 0.5) * 0.012);
    raycaster.setFromCamera(ndc, camera);

    const targets: THREE.Object3D[] = [];
    if (combat.arena) targets.push(combat.arena);
    for (const enemy of combat.enemies.values()) {
      if (enemy.alive && enemy.group) targets.push(enemy.group);
    }
    for (const target of targets) target.updateWorldMatrix(true, true);

    const hit = targets.length > 0 ? raycaster.intersectObjects(targets, true)[0] : undefined;
    if (hit) vec.end.copy(hit.point);
    else vec.end.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 80);

    if (gunTip.current) gunTip.current.getWorldPosition(vec.muzzle);
    else vec.muzzle.copy(combat.playerChest);

    vec.end.sub(vec.muzzle);
    if (vec.end.lengthSq() < 0.0001) vec.end.copy(raycaster.ray.direction);
    spawnBullet(vec.muzzle, vec.end, stats.damage);

    spawnEffect("muzzle", vec.muzzle, vec.muzzle, stats.muzzle, 0.09);
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const body = bodyRef.current;
    const collider = colliderRef.current;
    if (!body || !collider) return;

    const store = useGameStore.getState();
    const phase = store.phase;
    const reloading = store.reloading;
    const playing = phase === "playing";
    if (phase === "playing" && prevPhase.current !== "playing" && prevPhase.current !== "paused") {
      clearPickups();
      crouched.current = false;
      sawEnemies.current = false;
    }
    prevPhase.current = phase;
    const translation = body.translation();

    vec.forward.set(-Math.sin(yaw.current), 0, -Math.cos(yaw.current));
    vec.right.set(Math.cos(yaw.current), 0, -Math.sin(yaw.current));

    let inputX = 0;
    let inputZ = 0;
    let padSprint = false;
    if (playing) {
      if (keys.current.has("KeyW")) inputZ += 1;
      if (keys.current.has("KeyS")) inputZ -= 1;
      if (keys.current.has("KeyD")) inputX += 1;
      if (keys.current.has("KeyA")) inputX -= 1;

      const gamepad = getActiveGamepad();
      if (gamepad) {
        const stickX = deadzone(gamepad.axes[0] ?? 0);
        const stickY = deadzone(gamepad.axes[1] ?? 0);
        inputX += stickX;
        inputZ -= stickY;
        padSprint = Math.hypot(stickX, stickY) > 0.85;
        yaw.current -= deadzone(gamepad.axes[2] ?? 0) * dt * 2.6;
        pitch.current = THREE.MathUtils.clamp(
          pitch.current - deadzone(gamepad.axes[3] ?? 0) * dt * 2,
          -1,
          0.5,
        );
        if ((gamepad.buttons[7]?.value ?? 0) > 0.35) firing.current = true;
        else if (!mouseHeld.current) firing.current = false;
        const jump = gamepad.buttons[0]?.pressed ?? false;
        if (jump && !padJump.current && grounded.current) keys.current.add("Space");
        padJump.current = jump;
        const reloadPressed = gamepad.buttons[2]?.pressed ?? false;
        if (reloadPressed && !padReload.current) {
          const current = useGameStore.getState();
          if (!current.reloading && current.ammo < MAG_SIZE) {
            current.reload();
            sfx.reload();
          }
        }
        padReload.current = reloadPressed;
        const meleePressed = gamepad.buttons[1]?.pressed ?? false;
        if (meleePressed && !padMelee.current) melee();
        padMelee.current = meleePressed;
        const dodgePressed = gamepad.buttons[4]?.pressed ?? false;
        if (dodgePressed && !padDodge.current) dodge();
        padDodge.current = dodgePressed;
        const switchPressed = gamepad.buttons[3]?.pressed ?? false;
        if (switchPressed && !padSwitch.current) toggleWeapon();
        padSwitch.current = switchPressed;
        padBlock.current = (gamepad.buttons[6]?.value ?? 0) > 0.3;
      } else {
        padBlock.current = false;
      }
    }

    blocking.current = playing && (mouseBlock.current || padBlock.current);

    input.current.x = inputX;
    input.current.z = inputZ;

    vec.move.set(0, 0, 0).addScaledVector(vec.forward, inputZ).addScaledVector(vec.right, inputX);
    const moving = vec.move.lengthSq() > 0.0001;
    if (moving) vec.move.normalize();
    const localX = moving ? vec.move.x * vec.right.x + vec.move.z * vec.right.z : 0;
    const localZ = moving ? vec.move.x * vec.forward.x + vec.move.z * vec.forward.z : 0;

    dodgeCd.current = Math.max(0, dodgeCd.current - dt);
    const guarding = playing && blocking.current && !firing.current;
    combat.blocking = guarding;

    const sprinting = keys.current.has("ShiftLeft") || keys.current.has("ShiftRight") || padSprint;
    let targetSpeed = 0;
    if (playing && moving) {
      targetSpeed = crouched.current ? CROUCH_SPEED : sprinting ? SPRINT_SPEED : WALK_SPEED;
      if (guarding) targetSpeed *= 0.45;
    }
    const accel = 1 - Math.exp(-dt * 14);
    velocity.current.x += (vec.move.x * targetSpeed - velocity.current.x) * accel;
    velocity.current.z += (vec.move.z * targetSpeed - velocity.current.z) * accel;
    if (dodgeT.current > 0) {
      dodgeT.current -= dt;
      velocity.current.x = dodgeDir.current.x * DODGE_SPEED;
      velocity.current.z = dodgeDir.current.z * DODGE_SPEED;
    }

    if (playing && grounded.current && keys.current.has("Space")) {
      vy.current = 9.4;
      grounded.current = false;
      keys.current.delete("Space");
      jumped.current = true;
      avatarCtl.current.oneShot = "Jump_Start";
      avatarCtl.current.oneShotId += 1;
    }

    if (grounded.current) vy.current = -2;
    else vy.current = Math.max(vy.current - 26 * dt, -40);

    controller.computeColliderMovement(collider, {
      x: velocity.current.x * dt,
      y: vy.current * dt,
      z: velocity.current.z * dt,
    });
    const movement = controller.computedMovement();
    body.setNextKinematicTranslation({
      x: translation.x + movement.x,
      y: translation.y + movement.y,
      z: translation.z + movement.z,
    });
    grounded.current = controller.computedGrounded();
    if (grounded.current && vy.current < 0) vy.current = -2;
    if (jumped.current && grounded.current) {
      jumped.current = false;
      avatarCtl.current.oneShot = "Jump_Land";
      avatarCtl.current.oneShotId += 1;
    }

    combat.playerSpeed = Math.hypot(velocity.current.x, velocity.current.z);
    combat.playerPos.set(translation.x, translation.y - 0.9, translation.z);
    combat.playerChest.set(translation.x, translation.y + 0.45, translation.z);

    const lookPitch = pitch.current + recoil.current;
    recoil.current *= Math.exp(-dt * 11);
    vec.look.set(
      -Math.sin(yaw.current) * Math.cos(lookPitch),
      Math.sin(lookPitch),
      -Math.cos(yaw.current) * Math.cos(lookPitch),
    );
    vec.pivot.copy(combat.playerChest).addScaledVector(vec.right, 0.75);
    vec.pivot.y += 0.28 - (crouched.current ? 0.22 : 0);

    let distance = 5.4;
    vec.back.copy(vec.look).multiplyScalar(-1);
    cameraRay.set(vec.pivot, vec.back);
    if (combat.arena) {
      const blocked = cameraRay.intersectObject(combat.arena, true)[0];
      if (blocked && blocked.distance < distance) {
        distance = Math.max(1.3, blocked.distance - 0.35);
      }
    }
    camera.position.copy(vec.pivot).addScaledVector(vec.look, -distance);
    if (camera.position.y < 0.7) camera.position.y = 0.7;
    combat.shake *= Math.exp(-dt * 7);
    if (combat.shake > 0.002) {
      const strength = combat.shake * 0.5;
      camera.position.x += (Math.random() - 0.5) * strength;
      camera.position.y += (Math.random() - 0.5) * strength;
      camera.position.z += (Math.random() - 0.5) * strength;
    } else {
      combat.shake = 0;
    }
    camera.lookAt(
      vec.pivot.x + vec.look.x * 10,
      vec.pivot.y + vec.look.y * 10,
      vec.pivot.z + vec.look.z * 10,
    );
    camera.updateMatrixWorld();

    if (playing) {
      cooldown.current -= dt;
      meleeCd.current = Math.max(0, meleeCd.current - dt);
      if (firing.current && cooldown.current <= 0) {
        cooldown.current = WEAPONS[store.weapon].interval;
        fire();
      }
      if (!firing.current && cooldown.current < 0) cooldown.current = 0;
    } else {
      firing.current = false;
      cooldown.current = 0;
    }

    if (modelRef.current) {
      const root = modelRef.current;
      root.rotation.y += shortAngle(root.rotation.y, yaw.current) * Math.min(1, dt * 14);
      root.position.y = grounded.current
        ? Math.abs(Math.sin(walkPhase.current)) * 0.035 * Math.min(combat.playerSpeed / WALK_SPEED, 1)
        : 0;
      root.updateMatrixWorld(true);

      const bones = hands.current;
      if (gunRef.current) {
        if (bones) {
          bones.left.getWorldPosition(vec.handA);
          bones.right.getWorldPosition(vec.handB);
          vec.handA.add(vec.handB).multiplyScalar(0.5);
          root.worldToLocal(vec.handA);
          gunRef.current.position.copy(vec.handA);
        }
        gunRef.current.rotation.x = lookPitch;
        gunRef.current.scale.setScalar(store.weapon === "pistol" ? 0.72 : 1);
      }
    }

    walkPhase.current += dt * (6 + combat.playerSpeed * 1.1);

    const avatar = avatarCtl.current;
    avatar.pistol = store.weapon === "pistol";

    if (blockHitSeen.current !== combat.blockHitId) {
      blockHitSeen.current = combat.blockHitId;
      avatar.oneShot = "Melee_Block_Hit";
      avatar.oneShotId += 1;
      rumble(110, 0.55, 0.7);
    }

    if (store.enemiesLeft > 0) sawEnemies.current = true;
    if (playing && sawEnemies.current && store.enemiesLeft === 0 && store.wave > 0) {
      sawEnemies.current = false;
      avatar.oneShot = "Cheering";
      avatar.oneShotId += 1;
    }

    if (playing) {
      for (const pickup of getPickups()) {
        const dx = pickup.pos.x - combat.playerPos.x;
        const dz = pickup.pos.z - combat.playerPos.z;
        if (dx * dx + dz * dz > 2.56) continue;
        if (pickup.kind === "health") store.heal(25);
        else store.addAmmo(15);
        removePickup(pickup.id);
        avatar.oneShot = "PickUp";
        avatar.oneShotId += 1;
        spawnEffect(
          "impact",
          pickup.pos,
          pickup.pos,
          pickup.kind === "health" ? "#5dff9e" : "#38e8ff",
          0.35,
        );
      }
    }

    if (phase === "dead") {
      avatar.state = "dead";
      crouched.current = false;
    } else if (!grounded.current) avatar.state = "jump";
    else if (guarding) avatar.state = "block";
    else if (crouched.current) avatar.state = moving ? "crouchWalk" : "crouch";
    else if (moving) {
      if (sprinting && localZ > -0.25) avatar.state = "sprint";
      else if (Math.abs(localX) > Math.abs(localZ) + 0.2 && Math.abs(localX) > 0.35) {
        avatar.state = localX > 0 ? "strafeR" : "strafeL";
      } else if (localZ < -0.35) avatar.state = "backward";
      else avatar.state = combat.playerSpeed > 6.8 ? "run" : "walk";
    } else if (reloading) avatar.state = "reload";
    else if (firing.current) avatar.state = "shoot";
    else avatar.state = combat.playerSpeed > 0.5 ? "walk" : "idle";

    avatar.timeScale =
      avatar.state === "sprint"
        ? 1.45
        : avatar.state === "run"
          ? 1.35
          : avatar.state === "walk" || avatar.state === "crouchWalk"
            ? 1.15
            : 1;
  });

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={[0, 1.1, 10]} canSleep={false}>
      <CapsuleCollider ref={colliderRef} args={[0.55, 0.35]} />
      <group ref={modelRef}>
        <Mannequin rig="medium" controller={avatarCtl} scale={0.82} footOffset={-0.9} handsRef={hands} />

        <group ref={gunRef} position={[0.22, 0.26, -0.34]}>
          <mesh position={[0, 0, -0.22]} castShadow>
            <boxGeometry args={[0.13, 0.16, 0.62]} />
            <meshStandardMaterial color="#24384f" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.02, -0.62]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.035, 0.035, 0.4, 10]} />
            <meshStandardMaterial color="#0f1824" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.12, -0.02]}>
            <boxGeometry args={[0.1, 0.24, 0.15]} />
            <meshStandardMaterial color="#16232f" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.1, -0.18]}>
            <boxGeometry args={[0.05, 0.03, 0.3]} />
            <meshBasicMaterial color="#2fe4ff" toneMapped={false} />
          </mesh>
          <group ref={gunTip} position={[0, 0.02, -0.86]} />
        </group>

        <pointLight position={[0, 0.28, -0.26]} color="#2fe4ff" intensity={6} distance={4.5} />
      </group>
    </RigidBody>
  );
}

function shortAngle(from: number, to: number) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function deadzone(value: number) {
  return Math.abs(value) < 0.16 ? 0 : value;
}
