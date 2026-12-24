import { Vector3 } from "three";
import { initAudio, sfx } from "./audio";
import { useGameStore } from "./store";

/** 非响应式的按键状态，逐帧读取，避免触发 React 重渲染 */
export const input = {
  keys: new Set<string>(),
  jumpAt: -1,
  interactAt: -1,
};

/** 手柄左摇杆方向（已去除死区，moveY 为 1 表示向前） */
export const pad = {
  moveX: 0,
  moveY: 0,
  sprint: false,
};

/** 第三人称相机参数，由 CameraRig 写入，Player 读取 */
export const cameraCtl = {
  yaw: 0,
  pitch: 0.36,
  distance: 13,
};

/** Player 每帧写入自身状态，供相机、敌人、陷阱等读取 */
export const playerState = {
  position: new Vector3(0, 1.2, 0),
  velocity: new Vector3(),
  grounded: false,
  api: {
    damage: (_from: Vector3): void => {},
    respawn: (): void => {},
    bounce: (_power: number): void => {},
  },
};

const PREVENT = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

export function initInput(): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    input.keys.add(e.code);
    if (e.repeat) return;
    if (e.code === "Space") input.jumpAt = performance.now();
    if (e.code === "KeyE") input.interactAt = performance.now();
    if (e.code === "Escape") useGameStore.getState().togglePause();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    input.keys.delete(e.code);
  };
  const onBlur = () => input.keys.clear();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
  };
}

const DEADZONE = 0.22;

/** 摇杆原始值 -> 去掉死区后的 -1..1 */
function deadzone(value: number): number {
  const abs = Math.abs(value);
  if (abs < DEADZONE) return 0;
  return Math.sign(value) * ((abs - DEADZONE) / (1 - DEADZONE));
}

let prevJump = false;
let prevStart = false;
let prevInteract = false;

function beginRun(): void {
  initAudio();
  sfx("ui");
  useGameStore.getState().start();
}

/**
 * 每帧轮询手柄：左摇杆移动，A(按钮 0) 跳跃，B(按钮 1) 互动，
 * 右摇杆转视角，RT/L3 冲刺，Start 开始或暂停。
 */
export function pollGamepad(delta: number): void {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp: Gamepad | null = null;
  for (const item of pads) {
    if (item && item.connected) {
      gp = item;
      break;
    }
  }
  if (!gp) {
    pad.moveX = 0;
    pad.moveY = 0;
    pad.sprint = false;
    prevJump = false;
    prevStart = false;
    prevInteract = false;
    return;
  }

  pad.moveX = deadzone(gp.axes[0] ?? 0);
  pad.moveY = -deadzone(gp.axes[1] ?? 0);
  pad.sprint = !!(gp.buttons[7]?.pressed || gp.buttons[10]?.pressed);

  const jump = !!gp.buttons[0]?.pressed;
  const interact = !!gp.buttons[1]?.pressed;
  const start = !!gp.buttons[9]?.pressed;
  const store = useGameStore.getState();
  const dt = Math.min(delta, 0.05);

  if (interact && !prevInteract && store.phase === "playing") input.interactAt = performance.now();
  prevInteract = interact;

  if (jump && !prevJump) {
    if (store.phase === "playing") input.jumpAt = performance.now();
    else if (store.phase === "paused") store.togglePause();
    else beginRun();
  }
  if (start && !prevStart) {
    if (store.phase === "playing" || store.phase === "paused") store.togglePause();
    else beginRun();
  }
  prevJump = jump;
  prevStart = start;

  if (store.phase === "playing") {
    cameraCtl.yaw -= deadzone(gp.axes[2] ?? 0) * dt * 2.6;
    cameraCtl.pitch = Math.min(1.15, Math.max(0.05, cameraCtl.pitch + deadzone(gp.axes[3] ?? 0) * dt * 1.9));
  }
}
