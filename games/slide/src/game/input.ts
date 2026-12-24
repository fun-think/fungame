import type { ControlInput } from "./physics";
import { clamp } from "./util";

export const controls = {
  steer: 0,
  pitch: 0,
  tuck: false,
  jumpHeld: false,
  lookX: 0,
  lookY: 0,
  touchSteer: 0,
};

let jumpQueued = false;
const keys = new Set<string>();

export function queueJump(): void {
  jumpQueued = true;
}

export function consumeJump(): boolean {
  const value = jumpQueued;
  jumpQueued = false;
  return value;
}

export function readInput(): ControlInput {
  return {
    steer: controls.steer,
    pitch: controls.pitch,
    jump: consumeJump(),
    tuck: controls.tuck,
  };
}

export function setTouchSteer(value: number): void {
  controls.touchSteer = value;
  recompute();
}

export function setTouchJump(down: boolean): void {
  if (down) queueJump();
  controls.jumpHeld = down;
}

function recompute(): void {
  const left = keys.has("a") || keys.has("arrowleft");
  const right = keys.has("d") || keys.has("arrowright");
  const up = keys.has("w") || keys.has("arrowup");
  const down = keys.has("s") || keys.has("arrowdown");
  const keyboardSteer = (right ? 1 : 0) - (left ? 1 : 0);
  controls.steer = clamp(keyboardSteer || controls.touchSteer, -1, 1);
  controls.pitch = (down ? 1 : 0) - (up ? 1 : 0);
  controls.tuck = keys.has("shift");
}

export interface KeyboardHandlers {
  onCamera: () => void;
  onRestart: () => void;
  onPause: () => void;
  onMute: () => void;
}

export function installKeyboard(handlers: KeyboardHandlers): () => void {
  const down = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (key === " " || key === "spacebar" || key === "arrowup" || key === "arrowdown") {
      e.preventDefault();
    }
    if (key === " " || key === "spacebar") {
      if (!e.repeat) queueJump();
      controls.jumpHeld = true;
      return;
    }
    if (key === "c") {
      if (!e.repeat) handlers.onCamera();
      return;
    }
    if (key === "r") {
      if (!e.repeat) handlers.onRestart();
      return;
    }
    if (key === "m") {
      if (!e.repeat) handlers.onMute();
      return;
    }
    if (key === "p" || key === "escape") {
      if (!e.repeat) handlers.onPause();
      return;
    }
    if (keys.has(key)) return;
    keys.add(key);
    recompute();
  };

  const up = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (key === " " || key === "spacebar") {
      controls.jumpHeld = false;
      return;
    }
    keys.delete(key);
    recompute();
  };

  const blur = () => {
    keys.clear();
    controls.jumpHeld = false;
    recompute();
  };

  window.addEventListener("keydown", down, { passive: false });
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
  };
}

export function installPointerLook(target: HTMLElement): () => void {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let last = 0;

  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    last = performance.now();
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    last = performance.now();
    controls.lookX = clamp(controls.lookX + dx * 0.0026, -0.55, 0.55);
    controls.lookY = clamp(controls.lookY + dy * 0.0022, -0.4, 0.4);
  };
  const onUp = () => {
    dragging = false;
  };

  target.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);

  const idle = window.setInterval(() => {
    if (!dragging && performance.now() - last > 350) {
      controls.lookX *= 0.9;
      controls.lookY *= 0.9;
      if (Math.abs(controls.lookX) < 1e-3) controls.lookX = 0;
      if (Math.abs(controls.lookY) < 1e-3) controls.lookY = 0;
    }
  }, 50);

  return () => {
    window.clearInterval(idle);
    target.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
}
