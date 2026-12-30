/** 键鼠 / 触屏 / 手柄输入状态：按住的键 + 边沿触发队列（每帧被 session 消费一次）。 */
import type { StepInput } from "./types";

export const input = {
  keys: new Set<string>(),
  edges: new Set<string>(),
  fire: false,
  ads: false,
  /** 触屏虚拟摇杆（右为正、前为正，模长 ≤ 1） */
  touchMoveX: 0,
  touchMoveZ: 0,
  /** 手柄左摇杆 / 十字键（右为正、前为正，模长 ≤ 1） */
  padMoveX: 0,
  padMoveZ: 0,
  padFire: false,
  padAds: false,
};

export function setKey(code: string, down: boolean, repeat = false): void {
  if (down) {
    input.keys.add(code);
    if (!repeat) input.edges.add(code);
  } else {
    input.keys.delete(code);
  }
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
  input.padMoveX = 0;
  input.padMoveZ = 0;
  input.padFire = false;
  input.padAds = false;
}

/** 滚轮切换武器：往边沿队列塞一个虚拟键。 */
export function queueWheel(): void {
  input.edges.add("Wheel");
}

/** 触屏摇杆轴（x 右为正、y 下为正 → 前为正）。 */
export function setTouchMove(x: number, y: number): void {
  input.touchMoveX = x;
  input.touchMoveZ = -y;
}

/** 手柄移动 / 视角由 gamepad 轮询写入。 */
export function setPadMove(x: number, forward: number): void {
  input.padMoveX = x;
  input.padMoveZ = forward;
}

export function setPadFireAds(fire: boolean, ads: boolean): void {
  input.padFire = fire;
  input.padAds = ads;
}

/** 手柄边沿触发（与键盘 code 共用边沿队列）。 */
export const PAD_EDGE = {
  jump: "PadJump",
  dash: "PadDash",
  reload: "PadReload",
  switchWeapon: "PadSwitch",
  interact: "PadInteract",
} as const;

export function queuePadEdge(code: string): void {
  input.edges.add(code);
}

/** 把当前键鼠 + 触屏 + 手柄状态组装成本帧 StepInput（会消费边沿触发键）。 */
export function buildStep(): StepInput {
  const k = input.keys;
  const kx = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
  const kz = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
  let mx = kx + input.touchMoveX + input.padMoveX;
  let mz = kz + input.touchMoveZ + input.padMoveZ;
  const mag = Math.hypot(mx, mz);
  if (mag > 1) {
    mx /= mag;
    mz /= mag;
  }
  return {
    moveX: mx,
    moveZ: mz,
    fire: input.fire || input.padFire,
    ads: input.ads || input.padAds,
    jump: consumeEdge("Space") || consumeEdge(PAD_EDGE.jump),
    dash: consumeEdge("ShiftLeft") || consumeEdge("ShiftRight") || consumeEdge(PAD_EDGE.dash),
    reload: consumeEdge("KeyR") || consumeEdge(PAD_EDGE.reload),
    switchWeapon: consumeEdge("KeyQ") || consumeEdge("Wheel") || consumeEdge(PAD_EDGE.switchWeapon),
    interact: consumeEdge("KeyE") || consumeEdge(PAD_EDGE.interact),
  };
}
