/** Keyboard sampling. The sim pulls a normalised move vector once per frame. */
const keys = new Set<string>();
let dashQueued = false;

export interface InputVector {
  x: number;
  z: number;
  dash: boolean;
}

export function installInput(): () => void {
  const down = (e: KeyboardEvent) => {
    if (
      e.code === "Space" ||
      e.code === "ArrowUp" ||
      e.code === "ArrowDown" ||
      e.code === "ArrowLeft" ||
      e.code === "ArrowRight"
    ) {
      e.preventDefault();
    }
    keys.add(e.code);
    if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
      dashQueued = true;
    }
  };
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  const clear = () => keys.clear();
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", clear);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", clear);
  };
}

export function sampleInput(): InputVector {
  let x = 0;
  let z = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) z -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) z += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
  const dash = dashQueued;
  dashQueued = false;
  return { x, z, dash };
}

/** Touch / gamepad style analogue stick support (also used by the test bot). */
export function setExternalStick(x: number, z: number, dash = false): void {
  keys.delete("KeyW");
  keys.delete("KeyS");
  keys.delete("KeyA");
  keys.delete("KeyD");
  if (z < -0.2) keys.add("KeyW");
  if (z > 0.2) keys.add("KeyS");
  if (x < -0.2) keys.add("KeyA");
  if (x > 0.2) keys.add("KeyD");
  if (dash) dashQueued = true;
}
