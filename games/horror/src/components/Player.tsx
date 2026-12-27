import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { installTouchControls } from "@fungame/game-sdk";
import { audio } from "../game/audio";
import { bus } from "../game/bus";
import {
  ALL_INTERACTIONS,
  EXIT_DOOR,
  FUSE_TOTAL,
  PLAYER_RADIUS,
  PROP_COLLIDERS,
  WALLS,
  moveWithCollision,
  type InteractableDef,
} from "../game/level";
import { useGameStore } from "../game/store";
import Flashlight from "./Flashlight";

const EYE_STAND = 1.68;
const EYE_CROUCH = 1.04;

const BASE_COLLIDERS = [...WALLS, ...PROP_COLLIDERS];
const CLOSED_COLLIDERS = [...BASE_COLLIDERS, EXIT_DOOR];

const scratchForward = new THREE.Vector3();

function promptFor(item: InteractableDef, fuses: number, powerOn: boolean): string {
  switch (item.kind) {
    case "fuse":
      return "按 E 拾取保险丝";
    case "battery":
      return "按 E 拾取电池";
    case "fusebox":
      return fuses < FUSE_TOTAL
        ? `按 E 检查配电箱（保险丝 ${fuses} / ${FUSE_TOTAL}）`
        : "按 E 安装保险丝并恢复供电";
    case "exit":
      return powerOn ? "按 E 进入电梯" : "按 E 检查电梯门";
  }
}

export default function Player() {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const keys = useRef(new Set<string>());
  const yaw = useRef(0);
  const pitch = useRef(0);
  const position = useRef(new THREE.Vector3(0, 0, 11.6));
  const velocity = useRef(new THREE.Vector3());
  const stamina = useRef(1);
  const battery = useRef(1);
  const eye = useRef(EYE_STAND);
  const bobTime = useRef(0);
  const stride = useRef(0);
  const statsTimer = useRef(0);
  const prompt = useRef("");
  const target = useRef<InteractableDef | null>(null);
  /** 触屏输入：虚拟摇杆轴（forward 前为正，strafe 右为正）与是否启用触控模式 */
  const touch = useRef({ active: false, forward: 0, strafe: 0 });

  useEffect(() => {
    const canvas = gl.domElement;
    const requestLock = () => {
      const result = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === "function") result.catch(() => undefined);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (useGameStore.getState().phase !== "playing") return;
      keys.current.add(event.code);
      if (event.code === "KeyF") useGameStore.getState().toggleFlashlight();
      if (event.code === "KeyE") {
        const item = target.current;
        if (item) useGameStore.getState().interact(item.id, item.kind);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keys.current.delete(event.code);
    };
    const onMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw.current -= event.movementX * 0.0022;
      pitch.current = THREE.MathUtils.clamp(pitch.current - event.movementY * 0.0022, -1.35, 1.35);
    };
    const onClick = () => {
      if (touch.current.active) return;
      if (useGameStore.getState().phase === "playing" && document.pointerLockElement !== canvas) {
        requestLock();
      }
    };
    const onLockChange = () => {
      const locked = document.pointerLockElement === canvas;
      useGameStore.getState().setLocked(locked);
      if (!locked) keys.current.clear();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("click", onClick);
    document.addEventListener("pointerlockchange", onLockChange);

    // 触屏设备：左侧摇杆移动 + 拖动屏幕转视角 + 右下角动作键
    const touchHandle = installTouchControls({
      joystick: {
        onAxis: (x, y) => {
          touch.current.forward = -y;
          touch.current.strafe = x;
        },
      },
      onLook: (dx, dy) => {
        yaw.current -= dx * 0.0032;
        pitch.current = THREE.MathUtils.clamp(pitch.current - dy * 0.0032, -1.35, 1.35);
      },
      buttons: [
        { label: "冲刺", key: "ShiftLeft", size: "sm" },
        { label: "蹲", key: "KeyC", size: "sm" },
        { label: "手电", key: "KeyF" },
        { label: "交互", key: "KeyE", size: "lg", primary: true },
      ],
      hint: "左侧移动 · 右侧滑动视角 · 交互 / 手电",
    });
    touch.current.active = Boolean(touchHandle);
    if (touchHandle) useGameStore.getState().setLocked(true);

    return () => {
      touchHandle?.destroy();
      touch.current.active = false;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("click", onClick);
      document.removeEventListener("pointerlockchange", onLockChange);
    };
  }, [gl]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const pos = position.current;
    // 触控模式下没有 Pointer Lock，以触控控件是否挂载作为「可操作」判定
    const locked = document.pointerLockElement === gl.domElement || touch.current.active;

    if (store.phase !== "playing") {
      camera.position.set(pos.x, eye.current, pos.z);
      camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");
      return;
    }

    if (store.battery > battery.current + 0.001) {
      battery.current = store.battery;
    }
    if (locked && store.flashlight && battery.current > 0) {
      battery.current = Math.max(0, battery.current - delta * 0.0085);
    }
    if (battery.current <= 0 && store.flashlight) {
      useGameStore.setState({
        battery: 0,
        flashlight: false,
        toast: "手电的光灭了。",
        toastAt: Date.now(),
      });
    }

    const forwardInput =
      (keys.current.has("KeyW") ? 1 : 0) - (keys.current.has("KeyS") ? 1 : 0) + touch.current.forward;
    const strafeInput =
      (keys.current.has("KeyD") ? 1 : 0) - (keys.current.has("KeyA") ? 1 : 0) + touch.current.strafe;
    const crouching = keys.current.has("KeyC") || keys.current.has("ControlLeft");
    const hasInput = locked && (forwardInput !== 0 || strafeInput !== 0);
    const sprinting =
      hasInput && keys.current.has("ShiftLeft") && !crouching && stamina.current > 0.03;

    if (sprinting) {
      stamina.current = Math.max(0, stamina.current - delta * 0.17);
    } else {
      stamina.current = Math.min(1, stamina.current + delta * 0.11);
    }

    const speed = !locked ? 0 : crouching ? 1.5 : sprinting ? 5.0 : 3.0;
    const length = Math.hypot(forwardInput, strafeInput) || 1;
    const forward = forwardInput / length;
    const strafe = strafeInput / length;
    const targetX = (-Math.sin(yaw.current) * forward + Math.cos(yaw.current) * strafe) * speed;
    const targetZ = (-Math.cos(yaw.current) * forward - Math.sin(yaw.current) * strafe) * speed;
    const smoothing = 1 - Math.exp(-11 * delta);
    velocity.current.x += (targetX - velocity.current.x) * smoothing;
    velocity.current.z += (targetZ - velocity.current.z) * smoothing;

    const colliders = store.powerOn ? BASE_COLLIDERS : CLOSED_COLLIDERS;
    moveWithCollision(
      pos,
      velocity.current.x * delta,
      velocity.current.z * delta,
      PLAYER_RADIUS,
      colliders,
    );

    const pace = Math.hypot(velocity.current.x, velocity.current.z);
    eye.current += ((crouching ? EYE_CROUCH : EYE_STAND) - eye.current) * Math.min(1, delta * 9);
    bobTime.current += delta * (1.6 + pace * 1.75);
    const bob = Math.sin(bobTime.current * 2) * Math.min(0.035, pace * 0.006);
    const roll = Math.sin(bobTime.current) * 0.0035 * Math.min(1, pace);

    camera.position.set(pos.x, eye.current + bob, pos.z);
    camera.rotation.set(pitch.current, yaw.current, roll, "YXZ");

    if (pace > 0.4) {
      stride.current += pace * delta;
      const strideLength = crouching ? 1.65 : sprinting ? 1.15 : 0.95;
      if (stride.current > strideLength) {
        stride.current = 0;
        audio.footstep(crouching ? 0.28 : sprinting ? 1 : 0.65);
      }
    } else {
      stride.current = 0;
    }

    bus.playerPos.set(pos.x, 0, pos.z);
    bus.sprinting = sprinting;
    bus.flashlightOn = store.flashlight && battery.current > 0;

    scratchForward.set(0, 0, -1).applyEuler(camera.rotation);
    let best: InteractableDef | null = null;
    let bestDistance = Infinity;
    for (const item of ALL_INTERACTIONS) {
      if (store.taken.includes(item.id)) continue;
      if (item.kind === "fusebox" && store.powerOn) continue;
      const dx = item.pos[0] - camera.position.x;
      const dy = item.pos[1] - camera.position.y;
      const dz = item.pos[2] - camera.position.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const reach = item.kind === "fusebox" || item.kind === "exit" ? 3 : 2.3;
      if (distance > reach || distance < 0.001) continue;
      const facing = (dx * scratchForward.x + dy * scratchForward.y + dz * scratchForward.z) / distance;
      if (facing < 0.5) continue;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = item;
      }
    }
    target.current = best;
    const nextPrompt = best ? promptFor(best, store.fuses, store.powerOn) : "";
    if (nextPrompt !== prompt.current) {
      prompt.current = nextPrompt;
      useGameStore.getState().setPrompt(nextPrompt);
    }

    statsTimer.current += delta;
    if (statsTimer.current > 0.15) {
      statsTimer.current = 0;
      useGameStore.getState().setStats({ battery: battery.current, stamina: stamina.current });
    }
  });

  return <Flashlight />;
}
