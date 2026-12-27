import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { KeyboardControls } from "@react-three/drei";
import Ecctrl, { useJoystickControls, type CustomEcctrlRigidBody } from "ecctrl";
import * as THREE from "three";
import { emitKey, installTouchControls } from "@fungame/game-sdk";
import { MAG_SIZE, useGameStore } from "../store/gameStore";
import { PLAYER_START } from "./arenaData";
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
  rifle: { interval: 0.11, damage: 14, recoil: 0.016, muzzle: "#ffe2b0" },
  pistol: { interval: 0.21, damage: 20, recoil: 0.03, muzzle: "#ffd89a" },
};
const WALK_SPEED = 6;
const SPRINT_SPEED = 9.5;
const CROUCH_SPEED = 3.2;
const GUARD_SPEED_MULT = 0.45;
const JUMP_VEL = 6.8;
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

// ---- ecctrl 角色控制器参数 ----
// 胶囊体与旧的手写控制器一致：总高 2 × (0.55 + 0.35) = 1.8m
const CAPSULE_HALF = 0.55;
const CAPSULE_RADIUS = 0.35;
const FLOAT_HEIGHT = 0.3;
/**
 * 站立时胶囊中心离地高度（米）：半高 0.55 + 半径 0.35 + 弹簧平衡后的悬浮间隙（约 0.08，由重力与 springK 决定）。
 * 用 ?debug=1 的 __tps.info().y 在平地上实测校准；同时决定角色模型脚底偏移与 playerPos / 朝玩家瞄准的胸口位置。
 */
const FEET_OFFSET = 0.99;
const SPAWN_Y = FEET_OFFSET;

// 跟随相机（ecctrl 自带弹簧臂）：第三人称越肩，防穿墙由 ecctrl 的相机射线自动处理
const CAM_DISTANCE = -5.4;
const CAM_MAX_DISTANCE = -7;
const CAM_MIN_DISTANCE = -0.45;
/** camInitDir.x 为相机的俯仰正角（相机高于目标 = 俯视），旧约定里初始 pitch 是 -0.14（略低头） */
const CAM_INIT_DIR = { x: 0.14, y: Math.PI };
const CAM_UP_LIMIT = 1.0; // 最俯视 1.0 rad（对应旧 pitch 下限 -1.0）
const CAM_LOW_LIMIT = -0.5; // 最仰视 0.5 rad（对应旧 pitch 上限 +0.5）
const SHOULDER_OFFSET = 0.75; // 越肩：相机注视点在角色右肩方向外移 0.75m
/** 相机注视点高度：旧注视点 = 脚底 + 1.35（胸口）+ 0.28；ecctrl 的注视点基准 = 胶囊中心 + (半高 + 半径/2) */
const CAM_TARGET_Y = 1.35 + 0.28 - (FEET_OFFSET + CAPSULE_HALF + CAPSULE_RADIUS / 2);
const CAM_TARGET_Y_CROUCH = CAM_TARGET_Y - 0.22;
const INITIAL_PITCH = -0.14;

/** 键盘映射：交给 drei KeyboardControls / ecctrl 直接驱动移动、冲刺与跳跃 */
const KEYBOARD_MAP = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "backward", keys: ["ArrowDown", "KeyS"] },
  { name: "leftward", keys: ["ArrowLeft", "KeyA"] },
  { name: "rightward", keys: ["ArrowRight", "KeyD"] },
  { name: "jump", keys: ["Space"] },
  { name: "run", keys: ["ShiftLeft", "ShiftRight"] },
];

/** 手柄按键映射：ecctrl 默认跳跃是 button 2（X/□），改成 A/✕（0）与 HUD 提示一致；其余动作键本组件自行轮询处理 */
const GAMEPAD_KEYS = {
  forward: 12,
  backward: 13,
  leftward: 14,
  rightward: 15,
  jump: 0,
  action1: 5,
  action2: 3,
  action3: 1,
  action4: 2,
};

// 枪握在右手骨骼上的局部变换（由 _humantest 探针在瞄准姿势下测得：
// 枪口朝前 -Z、握把落在右手掌心；RIFLE 对应双手站姿，PISTOL 对应单手持枪站姿）
const GRIP_RIFLE = new THREE.Matrix4().compose(
  new THREE.Vector3(-0.12748, -0.03523, 0.01136),
  new THREE.Quaternion(0.3561, -0.29141, 0.59775, 0.65649).normalize(),
  new THREE.Vector3(1, 1, 1),
);
const GRIP_PISTOL = new THREE.Matrix4().compose(
  new THREE.Vector3(-0.11867, -0.065, 0.00782),
  new THREE.Quaternion(0.55225, -0.46753, 0.50257, 0.47313).normalize(),
  new THREE.Vector3(1, 1, 1),
);
const scratchMatrix = new THREE.Matrix4();
const scratchScale = new THREE.Vector3();
const identityQuat = new THREE.Quaternion();
const pitchQuat = new THREE.Quaternion();
const parentQuat = new THREE.Quaternion();
const targetQuat = new THREE.Quaternion();
const upAxis = new THREE.Vector3(0, 1, 0);
const lateralAxis = new THREE.Vector3(1, 0, 0);

export function Player() {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const phase = useGameStore((state) => state.phase);
  const playing = phase === "playing";
  const runId = useGameStore((state) => state.runId);

  const ecctrlRef = useRef<CustomEcctrlRigidBody | null>(null);
  const modelRef = useRef<THREE.Group>(null);
  const gunRef = useRef<THREE.Group>(null);
  const gunTip = useRef<THREE.Group>(null);
  const avatarCtl = useRef<AvatarController>(createAvatarController());
  const hands = useRef<AvatarHands | null>(null);
  const mouseHeld = useRef(false);
  const padReload = useRef(false);
  const padMelee = useRef(false);
  const padDodge = useRef(false);
  const padSwitch = useRef(false);
  const padBlock = useRef(false);
  const mouseBlock = useRef(false);
  const blocking = useRef(false);
  const crouched = useRef(false);
  const [crouchedUi, setCrouchedUi] = useState(false);
  const guarding = useRef(false);
  const [guardingUi, setGuardingUi] = useState(false);
  const meleeCd = useRef(0);
  const jumped = useRef(false);
  const dodgeT = useRef(0);
  const dodgeCd = useRef(0);
  const dodgeDir = useRef(new THREE.Vector3(0, 0, -1));
  const input = useRef({ x: 0, z: 0 });
  const sawEnemies = useRef(false);
  const blockHitSeen = useRef(0);
  const prevPhase = useRef("menu");
  /** 触屏输入：active 表示已挂载触控控件，x / z 为摇杆轴（右正 / 前正） */
  const touch = useRef({ active: false, x: 0, z: 0 });
  const touchSprint = useRef(false);
  const runIdRef = useRef(runId);

  // 调试：地址栏 ?debug=1 时暴露传送 / 视角 / 状态接口，方便开发时检查场景
  useEffect(() => {
    if (typeof window === "undefined" || !new URLSearchParams(window.location.search).has("debug")) return;
    (window as unknown as { __tps?: unknown }).__tps = {
      teleport: (x: number, z: number, nextYaw?: number, nextPitch?: number, nextY?: number) => {
        const body = ecctrlRef.current?.group;
        body?.setTranslation({ x, y: nextY ?? SPAWN_Y, z }, true);
        body?.setLinvel({ x: 0, y: 0, z: 0 }, true);
        if (nextYaw !== undefined || nextPitch !== undefined) {
          const { yaw: yawNow, pitch: pitchNow } = readCameraAim(camera, vec.camDir);
          const targetYaw = nextYaw ?? yawNow;
          const targetPitch = nextPitch ?? pitchNow;
          // rotateCamera(x, y)：x 叠加到相机俯仰（向下为正），y 叠加到环绕水平角
          ecctrlRef.current?.rotateCamera(pitchNow - targetPitch, targetYaw - yawNow);
          if (nextYaw !== undefined) yaw.current = nextYaw;
          if (nextPitch !== undefined) pitch.current = nextPitch;
        }
      },
      restart: () => {
        useGameStore.getState().start();
      },
      info: () => {
        const body = ecctrlRef.current?.group;
        const t = body?.translation();
        const lv = body?.linvel();
        return {
          x: t ? +t.x.toFixed(3) : 0,
          y: t ? +t.y.toFixed(3) : 0,
          z: t ? +t.z.toFixed(3) : 0,
          keys: [...keys.current],
          grounded: readGrounded(body),
          speed: +combat.playerSpeed.toFixed(2),
          move: { x: lv ? +lv.x.toFixed(3) : 0, y: lv ? +lv.y.toFixed(3) : 0, z: lv ? +lv.z.toFixed(3) : 0 },
          yaw: +yaw.current.toFixed(3),
          pitch: +pitch.current.toFixed(3),
          cam: { x: +camera.position.x.toFixed(3), y: +camera.position.y.toFixed(3), z: +camera.position.z.toFixed(3) },
          camDist: +camera.position.distanceTo(combat.playerChest).toFixed(3),
          phase: useGameStore.getState().phase,
        };
      },
    };
    return () => {
      delete (window as unknown as { __tps?: unknown }).__tps;
    };
  }, []);

  const keys = useRef(new Set<string>());
  /** 准星朝向（旧约定：forward = (-sin yaw, 0, -cos yaw)；pitch 正为抬头）。每帧从 ecctrl 的跟随相机推导 */
  const yaw = useRef(0);
  const pitch = useRef(INITIAL_PITCH);
  const recoil = useRef(0);
  const grounded = useRef(false);
  const firing = useRef(false);
  const cooldown = useRef(0);
  const walkPhase = useRef(0);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const vec = useMemo(
    () => ({
      forward: new THREE.Vector3(),
      right: new THREE.Vector3(),
      move: new THREE.Vector3(),
      camDir: new THREE.Vector3(),
      pivot: new THREE.Vector3(),
      muzzle: new THREE.Vector3(),
      end: new THREE.Vector3(),
      handA: new THREE.Vector3(),
      handB: new THREE.Vector3(),
    }),
    [],
  );

  // 新的一局：玩家（含 ecctrl 控制器与相机）不随 GameWorld 重建，这里手动把角色与相机复位
  const resetPlayer = useCallback(() => {
    const body = ecctrlRef.current?.group;
    if (body) {
      body.setTranslation({ x: PLAYER_START.x, y: SPAWN_Y, z: PLAYER_START.z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    crouched.current = false;
    setCrouchedUi(false);
    guarding.current = false;
    setGuardingUi(false);
    blocking.current = false;
    jumped.current = false;
    dodgeT.current = 0;
    dodgeCd.current = 0;
    meleeCd.current = 0;
    cooldown.current = 0;
    recoil.current = 0;
    sawEnemies.current = false;
    const { yaw: yawNow, pitch: pitchNow } = readCameraAim(camera, vec.camDir);
    ecctrlRef.current?.rotateCamera(pitchNow - INITIAL_PITCH, -yawNow);
    yaw.current = 0;
    pitch.current = INITIAL_PITCH;
  }, [camera, vec]);

  useEffect(() => {
    if (runIdRef.current === runId) return;
    runIdRef.current = runId;
    resetPlayer();
  }, [runId, resetPlayer]);

  const toggleCrouch = useCallback(() => {
    const next = !crouched.current;
    crouched.current = next;
    setCrouchedUi(next);
  }, []);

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
      // 不在同一层（例如玩家在二楼、敌人还在一楼）时挥空
      if (Math.abs(combat.playerPos.y - enemy.group.position.y) > 1.5) continue;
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
      if (event.code === "KeyC" && !event.repeat) toggleCrouch();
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

    // 触屏设备：左侧摇杆移动（写入 ecctrl 的虚拟摇杆）、拖动屏幕转视角（调用 ecctrl 的 rotateCamera）、右下角战斗按键
    const joystickStore = useJoystickControls.getState();
    const touchHandle = installTouchControls({
      joystick: {
        onAxis: (x, y) => {
          touch.current.x = x;
          touch.current.z = -y;
          const up = -y;
          const dis = Math.min(1, Math.hypot(x, up));
          if (dis < 0.08) {
            touchSprint.current = false;
            joystickStore.resetJoystick();
          } else {
            const run = dis > 0.82;
            touchSprint.current = run;
            joystickStore.setJoystick(dis, Math.atan2(up, x), run);
          }
        },
      },
      onLook: (dx, dy) => {
        if (useGameStore.getState().phase !== "playing") return;
        // 与 ecctrl 的鼠标视角一致：x 为俯仰增量（向下为正），y 为水平环绕角增量
        ecctrlRef.current?.rotateCamera(dy * 0.0036, -dx * 0.0036);
      },
      buttons: [
        { label: "蹲", key: "KeyC", size: "sm" },
        { label: "换弹", key: "KeyR", size: "sm" },
        { label: "换枪", size: "sm", onDown: () => emitKey(useGameStore.getState().weapon === "rifle" ? "Digit2" : "Digit1", true) },
        { label: "近战", key: "KeyF", size: "sm" },
        { label: "翻滚", key: "KeyV", size: "sm" },
        { label: "格挡", size: "md", onDown: () => { mouseBlock.current = true; }, onUp: () => { mouseBlock.current = false; } },
        { label: "跳", key: "Space", size: "md" },
        {
          label: "射击",
          size: "lg",
          primary: true,
          onDown: () => {
            if (useGameStore.getState().phase === "playing") {
              mouseHeld.current = true;
              firing.current = true;
            }
          },
          onUp: () => {
            mouseHeld.current = false;
            firing.current = false;
          },
        },
      ],
      hint: "左侧移动 · 右侧滑动转视角 · 射击 / 跳 / 格挡",
    });
    touch.current.active = Boolean(touchHandle);

    return () => {
      touchHandle?.destroy();
      touch.current.active = false;
      touchSprint.current = false;
      useJoystickControls.getState().resetJoystick();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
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
      if (touch.current.active) return;
      if (useGameStore.getState().phase === "playing" && !document.pointerLockElement) {
        void gl.domElement.requestPointerLock();
      }
    };
    const preventContext = (event: MouseEvent) => event.preventDefault();
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mouseup", onMouseUp);
    gl.domElement.addEventListener("click", onCanvasClick);
    gl.domElement.addEventListener("contextmenu", preventContext);
    return () => {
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
    const body = ecctrlRef.current?.group;
    if (!body) return;

    const store = useGameStore.getState();
    const phaseNow = store.phase;
    const reloading = store.reloading;
    const playingNow = phaseNow === "playing";
    if (playingNow && prevPhase.current !== "playing" && prevPhase.current !== "paused") {
      clearPickups();
      crouched.current = false;
      setCrouchedUi(false);
      sawEnemies.current = false;
    }
    prevPhase.current = phaseNow;
    const translation = body.translation();
    const linvel = body.linvel();
    grounded.current = readGrounded(body);

    // 准星朝向：从 ecctrl 跟随相机的朝向推导（ecctrl 的 useFrame 是子组件，先于本帧执行）
    const aim = readCameraAim(camera, vec.camDir);
    yaw.current = aim.yaw;
    pitch.current = aim.pitch;
    vec.forward.set(-Math.sin(aim.yaw), 0, -Math.cos(aim.yaw));
    vec.right.set(Math.cos(aim.yaw), 0, -Math.sin(aim.yaw));

    let inputX = 0;
    let inputZ = 0;
    let padSprint = false;
    if (playingNow) {
      // 键盘移动由 KeyboardControls → ecctrl 驱动，这里只读取输入方向用于动画 / 近战 / 闪避方向
      if (keys.current.has("KeyW")) inputZ += 1;
      if (keys.current.has("KeyS")) inputZ -= 1;
      if (keys.current.has("KeyD")) inputX += 1;
      if (keys.current.has("KeyA")) inputX -= 1;
      inputX += touch.current.x;
      inputZ += touch.current.z;

      const gamepad = getActiveGamepad();
      if (gamepad) {
        const stickX = deadzone(gamepad.axes[0] ?? 0);
        const stickY = deadzone(gamepad.axes[1] ?? 0);
        inputX += stickX;
        inputZ -= stickY;
        // 与 ecctrl 手柄冲刺阈值一致（摇杆推到底 > 70% 冲刺）；移动 / 视角 / 跳跃由 ecctrl 读手柄处理
        padSprint = Math.hypot(stickX, stickY) > 0.7;
        if ((gamepad.buttons[7]?.value ?? 0) > 0.35) firing.current = true;
        else if (!mouseHeld.current) firing.current = false;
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

    blocking.current = playingNow && (mouseBlock.current || padBlock.current);

    input.current.x = inputX;
    input.current.z = inputZ;

    vec.move.set(0, 0, 0).addScaledVector(vec.forward, inputZ).addScaledVector(vec.right, inputX);
    const moving = vec.move.lengthSq() > 0.0001;
    if (moving) vec.move.normalize();
    const localX = moving ? vec.move.x * vec.right.x + vec.move.z * vec.right.z : 0;
    const localZ = moving ? vec.move.x * vec.forward.x + vec.move.z * vec.forward.z : 0;

    dodgeCd.current = Math.max(0, dodgeCd.current - dt);
    const guardingNow = playingNow && blocking.current && !firing.current;
    combat.blocking = guardingNow;
    if (guarding.current !== guardingNow) {
      guarding.current = guardingNow;
      setGuardingUi(guardingNow);
    }

    const sprinting =
      keys.current.has("ShiftLeft") || keys.current.has("ShiftRight") || padSprint || touchSprint.current;

    // 闪避：短暂接管水平速度
    if (dodgeT.current > 0) {
      dodgeT.current -= dt;
      body.setLinvel({ x: dodgeDir.current.x * DODGE_SPEED, y: linvel.y, z: dodgeDir.current.z * DODGE_SPEED }, true);
    }

    // 起跳 / 落地：实际起跳速度由 ecctrl 写入（Space / 手柄 A / 触屏跳跃），这里只检测速度变化播一次性动画
    if (!jumped.current && playingNow && linvel.y > 3) {
      jumped.current = true;
      avatarCtl.current.oneShot = "Jump_Start";
      avatarCtl.current.oneShotId += 1;
    }
    if (jumped.current && grounded.current && linvel.y < 1) {
      jumped.current = false;
      avatarCtl.current.oneShot = "Jump_Land";
      avatarCtl.current.oneShotId += 1;
    }

    const speed = Math.hypot(linvel.x, linvel.z);
    combat.playerSpeed = speed;
    combat.playerPos.set(translation.x, translation.y - FEET_OFFSET, translation.z);
    combat.playerChest.set(translation.x, translation.y - FEET_OFFSET + 1.35, translation.z);

    const lookPitch = pitch.current + recoil.current;
    recoil.current *= Math.exp(-dt * 11);
    // 后坐力：在 ecctrl 本帧摆好相机之后叠加一点抬头，下一帧会被 lookAt 重置（等效旧实现里的暂时后坐力）
    if (recoil.current > 0.0005) camera.rotateX(recoil.current);

    // 受击 / 开火震屏：在 ecctrl 更新完相机位置后叠加偏移
    combat.shake *= Math.exp(-dt * 7);
    if (combat.shake > 0.002) {
      const strength = combat.shake * 0.5;
      camera.position.x += (Math.random() - 0.5) * strength;
      camera.position.y += (Math.random() - 0.5) * strength;
      camera.position.z += (Math.random() - 0.5) * strength;
    } else {
      combat.shake = 0;
    }
    camera.updateMatrixWorld();

    if (playingNow) {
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
      // ecctrl 的刚体（及模型组）会朝移动方向旋转；这里抵消父级旋转，让角色始终面向准星方向（越肩 TPS 的瞄准姿态）
      if (root.parent) {
        root.parent.getWorldQuaternion(parentQuat);
        targetQuat.setFromAxisAngle(upAxis, aim.yaw);
        root.quaternion.copy(parentQuat.invert()).multiply(targetQuat);
      }
      root.position.y = grounded.current
        ? Math.abs(Math.sin(walkPhase.current)) * 0.035 * Math.min(speed / WALK_SPEED, 1)
        : 0;
      root.updateMatrixWorld(true);

      const bones = hands.current;
      if (gunRef.current) {
        if (bones) {
          // 枪挂在右手骨骼上：先取“右手骨骼 → 握把”的局部矩阵，再换算到 modelRef 局部空间
          const grip = store.weapon === "pistol" ? GRIP_PISTOL : GRIP_RIFLE;
          scratchMatrix.copy(root.matrixWorld).invert().multiply(bones.right.matrixWorld).multiply(grip);
          scratchMatrix.decompose(gunRef.current.position, gunRef.current.quaternion, scratchScale);
          // 跑动时上半身会随髋部摆动：把枪口方向大部分拉回正前方（同时保留少量手部摆动/后坐力）
          gunRef.current.quaternion.slerp(identityQuat, 0.72);
          pitchQuat.setFromAxisAngle(lateralAxis, lookPitch * 0.8);
          gunRef.current.quaternion.premultiply(pitchQuat);
        }
        gunRef.current.scale.setScalar(store.weapon === "pistol" ? 0.72 : 1);
      }

      // 相机贴得太近（背后就是墙，弹簧臂被压缩）时隐藏角色本体，避免头部挡住视野
      vec.pivot.set(
        combat.playerChest.x + vec.right.x * SHOULDER_OFFSET,
        combat.playerChest.y + 0.28 - (crouched.current ? 0.22 : 0),
        combat.playerChest.z + vec.right.z * SHOULDER_OFFSET,
      );
      root.visible = camera.position.distanceTo(vec.pivot) > 0.9;
    }

    walkPhase.current += dt * (6 + speed * 1.1);

    const avatar = avatarCtl.current;
    avatar.pistol = store.weapon === "pistol";
    // 叠层持枪：移动 / 蹲 / 跳时上半身保持双手持枪瞄准，开火时切射击姿势
    avatar.aim = true;
    avatar.firing = firing.current;
    avatar.aimPitch = lookPitch;

    if (blockHitSeen.current !== combat.blockHitId) {
      blockHitSeen.current = combat.blockHitId;
      avatar.oneShot = "Melee_Block_Hit";
      avatar.oneShotId += 1;
      rumble(110, 0.55, 0.7);
    }

    if (store.enemiesLeft > 0) sawEnemies.current = true;
    if (playingNow && sawEnemies.current && store.enemiesLeft === 0 && store.wave > 0) {
      sawEnemies.current = false;
      avatar.oneShot = "Cheering";
      avatar.oneShotId += 1;
    }

    if (playingNow) {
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

    if (phaseNow === "dead") {
      avatar.state = "dead";
      crouched.current = false;
      setCrouchedUi(false);
    } else if (playingNow && !grounded.current) avatar.state = "jump";
    else if (guardingNow) avatar.state = "block";
    else if (crouched.current) avatar.state = moving ? "crouchWalk" : "crouch";
    else if (moving) {
      if (sprinting && localZ > -0.25) avatar.state = "sprint";
      else if (Math.abs(localX) > Math.abs(localZ) + 0.2 && Math.abs(localX) > 0.35) {
        avatar.state = localX > 0 ? "strafeR" : "strafeL";
      } else if (localZ < -0.35) avatar.state = "backward";
      else avatar.state = speed > 6.8 ? "run" : "walk";
    } else if (reloading) avatar.state = "reload";
    else if (firing.current) avatar.state = "shoot";
    else avatar.state = speed > 0.5 ? "walk" : "idle";

    avatar.timeScale =
      avatar.state === "sprint"
        ? 1.45
        : avatar.state === "run"
          ? 1.35
          : avatar.state === "walk" || avatar.state === "crouchWalk"
            ? 1.15
            : 1;
  });

  // 移动速度上限随蹲伏 / 格挡动态调整（ecctrl 的 maxVelLimit 与 sprintMult）
  const maxVelLimit = crouchedUi ? CROUCH_SPEED : guardingUi ? WALK_SPEED * GUARD_SPEED_MULT : WALK_SPEED;
  const sprintMult = crouchedUi || guardingUi ? 1 : SPRINT_SPEED / WALK_SPEED;
  const camTargetPos = useMemo(
    () => ({ x: -SHOULDER_OFFSET, y: crouchedUi ? CAM_TARGET_Y_CROUCH : CAM_TARGET_Y, z: 0 }),
    [crouchedUi],
  );

  return (
    <KeyboardControls map={KEYBOARD_MAP}>
      <Ecctrl
        ref={ecctrlRef}
        position={[PLAYER_START.x, SPAWN_Y, PLAYER_START.z]}
        capsuleHalfHeight={CAPSULE_HALF}
        capsuleRadius={CAPSULE_RADIUS}
        floatHeight={FLOAT_HEIGHT}
        disableControl={!playing}
        maxVelLimit={maxVelLimit}
        sprintMult={sprintMult}
        jumpVel={JUMP_VEL}
        sprintJumpMult={1}
        camInitDis={CAM_DISTANCE}
        camMaxDis={CAM_MAX_DISTANCE}
        camMinDis={CAM_MIN_DISTANCE}
        camInitDir={CAM_INIT_DIR}
        camTargetPos={camTargetPos}
        camUpLimit={CAM_UP_LIMIT}
        camLowLimit={CAM_LOW_LIMIT}
        camCollision
        camCollisionOffset={0.85}
        camCollisionSpeedMult={8}
        camFollowMult={22}
        camLerpMult={35}
        controllerKeys={GAMEPAD_KEYS}
      >
        <group ref={modelRef}>
          <Mannequin
            variant="player"
            rig="medium"
            controller={avatarCtl}
            scale={0.82}
            footOffset={-FEET_OFFSET}
            handsRef={hands}
          />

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
              <meshBasicMaterial color="#e8b873" toneMapped={false} />
            </mesh>
            <group ref={gunTip} position={[0, 0.02, -0.86]} />
          </group>

          <pointLight position={[0, 0.28, -0.26]} color="#cfe2ff" intensity={2.2} distance={4} />
        </group>
      </Ecctrl>
    </KeyboardControls>
  );
}

/** 读取 ecctrl 当前刚体的着地状态（ecctrl 每帧把地面射线结果写到 body.userData.canJump） */
function readGrounded(body: { userData?: unknown } | null | undefined): boolean {
  const data = body?.userData as { canJump?: boolean } | undefined;
  return Boolean(data?.canJump);
}

/** 从相机世界朝向推导准星 yaw / pitch（旧约定：forward = (-sin yaw, 0, -cos yaw)，pitch 正为抬头） */
function readCameraAim(camera: THREE.Camera, out: THREE.Vector3): { yaw: number; pitch: number } {
  camera.updateMatrixWorld();
  camera.getWorldDirection(out);
  const flat = Math.hypot(out.x, out.z);
  return {
    yaw: Math.atan2(-out.x, -out.z),
    pitch: Math.atan2(out.y, flat),
  };
}

function deadzone(value: number) {
  return Math.abs(value) < 0.16 ? 0 : value;
}
