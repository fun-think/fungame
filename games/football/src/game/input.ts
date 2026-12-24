import type { Vec2 } from "./types";

class InputManager {
  keys = new Set<string>();
  shootPressed = false;
  shootReleased = false;
  passPressed = false;
  sprintHeld = false;
  pausePressed = false;
  mutePressed = false;
  startPressed = false;
  private attached = false;

  attach() {
    if (this.attached || typeof window === "undefined") return () => {};
    this.attached = true;
    const blocked = new Set([
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
    ]);

    const onKeyDown = (event: KeyboardEvent) => {
      if (blocked.has(event.code)) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(event.code);
      if (event.code === "Space") {
        this.shootPressed = true;
        this.shootReleased = false;
      }
      if (event.code === "KeyE" || event.code === "KeyJ") this.passPressed = true;
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.sprintHeld = true;
      if (event.code === "Escape" || event.code === "KeyP") this.pausePressed = true;
      if (event.code === "KeyM") this.mutePressed = true;
      if (event.code === "Enter") this.startPressed = true;
    };
    const onKeyUp = (event: KeyboardEvent) => {
      this.keys.delete(event.code);
      if (event.code === "Space") {
        this.shootReleased = true;
        this.shootPressed = false;
      }
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.sprintHeld = false;
    };
    const onBlur = () => {
      this.keys.clear();
      this.sprintHeld = false;
      this.shootReleased = true;
      this.shootPressed = false;
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    this.attached = true;
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      this.attached = false;
    };
  }

  move(): Vec2 {
    let x = 0;
    let z = 0;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) z -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) z += 1;
    return { x, z };
  }

  consumeFrame() {
    this.shootPressed = false;
    this.shootReleased = false;
    this.passPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.startPressed = false;
  }

  reset() {
    this.keys.clear();
    this.sprintHeld = false;
    this.consumeFrame();
  }
}

export const input = new InputManager();
