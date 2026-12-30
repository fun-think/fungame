/** 手柄输入：标准映射采样 + 边沿检测（纯函数，可测；轮询在 useGamepad 中）。 */

export interface PadSample {
  connected: boolean;
  /** 左摇杆 + 十字键（右为正、前为正，模长 ≤ 1） */
  moveX: number;
  moveZ: number;
  /** 右摇杆（右为正、下为正，已去死区并做响应曲线） */
  lookX: number;
  lookY: number;
  fire: boolean;
  ads: boolean;
  jump: boolean;
  dash: boolean;
  reload: boolean;
  switchWeapon: boolean;
  toggleView: boolean;
  interact: boolean;
  pause: boolean;
  confirm: boolean;
  cancel: boolean;
  dpadUp: boolean;
  dpadDown: boolean;
  dpadLeft: boolean;
  dpadRight: boolean;
}

export interface PadEdges {
  jump: boolean;
  dash: boolean;
  reload: boolean;
  switchWeapon: boolean;
  toggleView: boolean;
  interact: boolean;
  pause: boolean;
  confirm: boolean;
  cancel: boolean;
  dpadUp: boolean;
  dpadDown: boolean;
  dpadLeft: boolean;
  dpadRight: boolean;
}

export const EMPTY_PAD: PadSample = {
  connected: false,
  moveX: 0,
  moveZ: 0,
  lookX: 0,
  lookY: 0,
  fire: false,
  ads: false,
  jump: false,
  dash: false,
  reload: false,
  switchWeapon: false,
  toggleView: false,
  interact: false,
  pause: false,
  confirm: false,
  cancel: false,
  dpadUp: false,
  dpadDown: false,
  dpadLeft: false,
  dpadRight: false,
};

export const PAD_DEADZONE = 0.2;
const TRIGGER_THRESHOLD = 0.3;

function dead(v: number): number {
  return Number.isFinite(v) && Math.abs(v) > PAD_DEADZONE ? v : 0;
}

/** 去死区 + 1.6 次幂响应曲线（小推慢转、大推快转）。 */
export function padCurve(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const a = Math.abs(v);
  if (a <= PAD_DEADZONE) return 0;
  const n = (a - PAD_DEADZONE) / (1 - PAD_DEADZONE);
  return Math.sign(v) * Math.pow(n, 1.6);
}

/** 标准手柄映射（W3C standard gamepad）：左摇杆 / 十字键移动；右摇杆视角；RT 开火；LT 瞄准；A 跳；B 冲刺；X 换弹；Y 切枪 */
export function samplePad(pad: Gamepad | null | undefined): PadSample {
  if (!pad || !pad.connected) return EMPTY_PAD;
  const btn = (i: number): boolean => !!(pad.buttons[i] && pad.buttons[i].pressed);
  const val = (i: number): number => {
    const b = pad.buttons[i];
    if (!b) return 0;
    return typeof b.value === "number" && Number.isFinite(b.value) ? b.value : b.pressed ? 1 : 0;
  };
  const ax = pad.axes[0] ?? 0;
  const ay = pad.axes[1] ?? 0;
  const rx = pad.axes[2] ?? 0;
  const ry = pad.axes[3] ?? 0;
  const up = btn(12);
  const down = btn(13);
  const left = btn(14);
  const right = btn(15);
  let mx = dead(ax) + (right ? 1 : 0) - (left ? 1 : 0);
  let mz = -dead(ay) + (up ? 1 : 0) - (down ? 1 : 0);
  const mag = Math.hypot(mx, mz);
  if (mag > 1) {
    mx /= mag;
    mz /= mag;
  }
  return {
    connected: true,
    moveX: mx,
    moveZ: mz,
    lookX: padCurve(rx),
    lookY: padCurve(ry),
    fire: val(7) > TRIGGER_THRESHOLD,
    ads: val(6) > TRIGGER_THRESHOLD,
    jump: btn(0),
    dash: btn(1),
    reload: btn(2),
    switchWeapon: btn(3),
    toggleView: btn(4),
    interact: btn(5),
    pause: btn(9),
    confirm: btn(0),
    cancel: btn(1),
    dpadUp: up,
    dpadDown: down,
    dpadLeft: left,
    dpadRight: right,
  };
}

/** 取第一个已连接的手柄。 */
export function pickPad(pads: ArrayLike<Gamepad | null | undefined> | null | undefined): PadSample {
  if (!pads) return EMPTY_PAD;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (p && p.connected) return samplePad(p);
  }
  return EMPTY_PAD;
}

/** 读取浏览器手柄（轮询用）；provider 可注入便于测试。 */
export function readPads(provider?: () => ArrayLike<Gamepad | null>): PadSample {
  try {
    const f = provider ?? (typeof navigator !== "undefined" && typeof navigator.getGamepads === "function" ? () => navigator.getGamepads() : undefined);
    if (!f) return EMPTY_PAD;
    return pickPad(f());
  } catch {
    return EMPTY_PAD;
  }
}

/** 两次采样之间的按下边沿（未连接时全为 false）。 */
export function padEdges(prev: PadSample, cur: PadSample): PadEdges {
  const on = (a: boolean, b: boolean): boolean => !!cur.connected && !a && b;
  return {
    jump: on(prev.jump, cur.jump),
    dash: on(prev.dash, cur.dash),
    reload: on(prev.reload, cur.reload),
    switchWeapon: on(prev.switchWeapon, cur.switchWeapon),
    toggleView: on(prev.toggleView, cur.toggleView),
    interact: on(prev.interact, cur.interact),
    pause: on(prev.pause, cur.pause),
    confirm: on(prev.confirm, cur.confirm),
    cancel: on(prev.cancel, cur.cancel),
    dpadUp: on(prev.dpadUp, cur.dpadUp),
    dpadDown: on(prev.dpadDown, cur.dpadDown),
    dpadLeft: on(prev.dpadLeft, cur.dpadLeft),
    dpadRight: on(prev.dpadRight, cur.dpadRight),
  };
}
