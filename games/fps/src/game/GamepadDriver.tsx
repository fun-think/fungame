import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { inputState } from "./input";
import { useGameStore } from "./store";

const DEADZONE = 0.17;
const LOOK_SPEED_X = 1050;
const LOOK_SPEED_Y = 680;

const START_BUTTON = 9;
const JUMP_BUTTON = 0;
const RELOAD_BUTTON = 2;
const SWITCH_BUTTON = 3;
const SPRINT_BUTTON = 4;
const ADS_TRIGGER = 6;
const FIRE_TRIGGER = 7;
const LEFT_STICK_BUTTON = 10;
const DPAD_LEFT = 14;
const DPAD_RIGHT = 15;

let startWasPressed = false;

interface PreviousButtons {
  jump: boolean;
  reload: boolean;
  switchWeapon: boolean;
  dpadLeft: boolean;
  dpadRight: boolean;
  connected: boolean;
}

function applyDeadzone(value: number): number {
  const magnitude = Math.abs(value);
  if (magnitude <= DEADZONE) return 0;
  return Math.sign(value) * ((magnitude - DEADZONE) / (1 - DEADZONE));
}

function applyLookCurve(value: number): number {
  return Math.sign(value) * Math.pow(Math.abs(value), 1.55);
}

function triggerValue(pad: Gamepad, index: number): number {
  const button = pad.buttons[index];
  return Math.max(button?.value ?? 0, button?.pressed ? 1 : 0);
}

function buttonPressed(pad: Gamepad, index: number): boolean {
  const button = pad.buttons[index];
  return Boolean(button?.pressed) || (button?.value ?? 0) > 0.5;
}

function findGamepad(): Gamepad | null {
  if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
    return null;
  }
  const pads = navigator.getGamepads();
  for (const pad of pads) {
    if (pad?.connected) return pad;
  }
  return null;
}

/**
 * Polls the first connected gamepad and translates it into the shared input
 * state. Runs before physics and weapon updates (negative frame priority).
 */
export function GamepadDriver() {
  const previous = useRef<PreviousButtons>({
    jump: false,
    reload: false,
    switchWeapon: false,
    dpadLeft: false,
    dpadRight: false,
    connected: false,
  });

  useFrame((_, rawDelta) => {
    const delta = Math.min(Math.max(rawDelta, 0), 0.05);
    const pad = findGamepad();
    const state = useGameStore.getState();
    const phase = state.phase;

    if (!pad) {
      if (previous.current.connected) inputState.clearVirtual();
      previous.current.connected = false;
      startWasPressed = false;
      return;
    }

    previous.current.connected = true;
    const startPressed = buttonPressed(pad, START_BUTTON);

    if (startPressed && !startWasPressed) {
      startWasPressed = true;
      inputState.clearVirtual();
      if (phase === "playing" || phase === "countdown") {
        inputState.clear();
        state.pause();
        if (document.pointerLockElement) document.exitPointerLock();
      } else if (phase === "paused") {
        state.resume();
      } else if (phase === "results") {
        state.startRun();
      }
      return;
    }
    startWasPressed = startPressed;

    if (phase !== "playing" && phase !== "countdown") {
      inputState.clearVirtual();
      // Keep edge tracking current so a held button does not fire on resume.
      previous.current.jump = buttonPressed(pad, JUMP_BUTTON);
      previous.current.reload = buttonPressed(pad, RELOAD_BUTTON);
      previous.current.switchWeapon = buttonPressed(pad, SWITCH_BUTTON);
      previous.current.dpadLeft = buttonPressed(pad, DPAD_LEFT);
      previous.current.dpadRight = buttonPressed(pad, DPAD_RIGHT);
      return;
    }

    const leftX = applyDeadzone(pad.axes[0] ?? 0);
    const leftY = applyDeadzone(pad.axes[1] ?? 0);
    inputState.setVirtualMove(-leftY, leftX);

    const rightX = applyLookCurve(applyDeadzone(pad.axes[2] ?? 0));
    const rightY = applyLookCurve(applyDeadzone(pad.axes[3] ?? 0));
    if (rightX !== 0 || rightY !== 0) {
      inputState.virtualLook(
        rightX * LOOK_SPEED_X * delta,
        rightY * LOOK_SPEED_Y * delta,
      );
    }

    const jumpPressed = buttonPressed(pad, JUMP_BUTTON);
    const reloadPressed = buttonPressed(pad, RELOAD_BUTTON);
    const switchPressed = buttonPressed(pad, SWITCH_BUTTON);
    const dpadLeftPressed = buttonPressed(pad, DPAD_LEFT);
    const dpadRightPressed = buttonPressed(pad, DPAD_RIGHT);

    if (phase === "playing") {
      if (triggerValue(pad, FIRE_TRIGGER) > 0.28) inputState.virtualMouseDown(0);
      else inputState.virtualMouseUp(0);
      if (triggerValue(pad, ADS_TRIGGER) > 0.16) inputState.virtualMouseDown(2);
      else inputState.virtualMouseUp(2);

      if (jumpPressed && !previous.current.jump) {
        inputState.virtualKeyDown("Space");
        inputState.virtualKeyUp("Space");
      }
      if (reloadPressed && !previous.current.reload) {
        inputState.virtualKeyDown("KeyR");
        inputState.virtualKeyUp("KeyR");
      }
      if (switchPressed && !previous.current.switchWeapon) {
        inputState.wheel(1);
      }
      if (dpadLeftPressed && !previous.current.dpadLeft) {
        inputState.wheel(-1);
      }
      if (dpadRightPressed && !previous.current.dpadRight) {
        inputState.wheel(1);
      }
      if (buttonPressed(pad, SPRINT_BUTTON) || buttonPressed(pad, LEFT_STICK_BUTTON)) {
        inputState.virtualKeyDown("ShiftLeft");
      } else {
        inputState.virtualKeyUp("ShiftLeft");
      }
    } else {
      inputState.virtualMouseUp(0);
      inputState.virtualMouseUp(2);
      inputState.virtualKeyUp("ShiftLeft");
    }

    previous.current.jump = jumpPressed;
    previous.current.reload = reloadPressed;
    previous.current.switchWeapon = switchPressed;
    previous.current.dpadLeft = dpadLeftPressed;
    previous.current.dpadRight = dpadRightPressed;
  }, -1);

  return null;
}
