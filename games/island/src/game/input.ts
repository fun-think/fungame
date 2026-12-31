/** 键鼠 / 触屏 / 手柄输入状态：按住键 + 边沿事件队列（每帧组装成 StepInput）。 */
import type { StepInput } from "./types";

export const input = {
  keys: new Set<string>(),
  edges: new Set<string>(),
  fire: false,
  ads: false,
  touchMoveX: 0,
  touchMoveZ: 0,
  selectQueued: null as number | null,
  switchQueued: false,
  padMoveX: 0,
  padMoveZ: 0,
  padFire: false,
  padAds: false,
  padCrouch: false,
  padSprint: false,
  padBinoc: false,
  padLookX: 0,
  padLookY: 0,
};

const MOVE_CODES: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function setKey(code: string, down: boolean, repeat = false): void {
  if (down) {
    input.keys.add(code);
    if (!repeat) input.edges.add(code);
  } else {
    input.keys.delete(code);
  }
}

export function addEdge(code: string): void {
  input.edges.add(code);
}

export function consumeEdge(code: string): boolean {
  if (input.edges.has(code)) {
    input.edges.delete(code);
    return true;
  }
  return false;
}

export function clearEdges(): void {
  input.edges.clear();
}

export function clearInput(): void {
  input.keys.clear();
  input.edges.clear();
  input.fire = false;
  input.ads = false;
  input.touchMoveX = 0;
  input.touchMoveZ = 0;
  input.selectQueued = null;
  input.switchQueued = false;
  input.padMoveX = 0;
  input.padMoveZ = 0;
  input.padFire = false;
  input.padAds = false;
  input.padCrouch = false;
  input.padSprint = false;
  input.padBinoc = false;
  input.padLookX = 0;
  input.padLookY = 0;
}

export function setTouchMove(x: number, y: number): void {
  input.touchMoveX = x;
  input.touchMoveZ = -y;
}

export function queueWheelStep(): void {
  input.switchQueued = true;
}

export function queueSelect(index: number): void {
  input.selectQueued = index;
}

/** 每帧调用一次：组装当前输入（会消费边沿触发器） */
export function buildStep(): StepInput {
  const k = input.keys;
  let kx = 0;
  let kz = 0;
  for (const code of k) {
    const v = MOVE_CODES[code];
    if (v) {
      kx += v[0];
      kz += v[1];
    }
  }
  let mx = kx + input.touchMoveX + input.padMoveX;
  let mz = kz + input.touchMoveZ + input.padMoveZ;
  const mag = Math.hypot(mx, mz);
  if (mag > 1) {
    mx /= mag;
    mz /= mag;
  }
  const select = input.selectQueued;
  input.selectQueued = null;
  const sw = consumeEdge("KeyQ") || input.switchQueued;
  input.switchQueued = false;
  return {
    moveX: mx,
    moveZ: mz,
    fire: input.fire || input.padFire,
    ads: input.ads || input.padAds,
    jump: consumeEdge("Space"),
    crouch: k.has("KeyC") || k.has("ControlLeft") || k.has("ControlRight") || input.padCrouch,
    sprint: k.has("ShiftLeft") || k.has("ShiftRight") || input.padSprint,
    reload: consumeEdge("KeyR"),
    switchWeapon: sw,
    select,
    interact: consumeEdge("KeyE"),
    melee: consumeEdge("KeyF"),
    throwable: consumeEdge("KeyG"),
    heal: consumeEdge("KeyH"),
    binoc: k.has("KeyV") || input.padBinoc,
  };
}

/** 去掉边沿触发字段（同一帧固定步进的后续子步使用） */
export function stripEdges(s: StepInput): StepInput {
  return {
    ...s,
    jump: false,
    reload: false,
    switchWeapon: false,
    select: null,
    interact: false,
    melee: false,
    throwable: false,
    heal: false,
  };
}
