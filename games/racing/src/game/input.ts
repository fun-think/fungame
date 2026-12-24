export interface InputState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  brake: boolean;
  nitro: boolean;
}

/** 键盘与手柄合并后的最终输入，车辆逻辑只读这一份 */
export const keys: InputState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  brake: false,
  nitro: false,
};

/** 键盘单独的状态，避免每帧的手柄轮询覆盖住仍按住的按键 */
const keyboard: InputState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  brake: false,
  nitro: false,
};

/** 手柄单独的状态，同上 */
const pad: InputState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  brake: false,
  nitro: false,
};

const KEY_MAP: Record<string, keyof InputState> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  Space: "brake",
  ShiftLeft: "nitro",
  ShiftRight: "nitro",
};

export function handleKey(code: string, pressed: boolean): void {
  const key = KEY_MAP[code];
  if (!key) return;
  keyboard[key] = pressed;
  keys[key] = pressed;
}

export function resetKeys(): void {
  for (const key of Object.keys(keyboard) as (keyof InputState)[]) {
    keyboard[key] = false;
    keys[key] = false;
  }
}

/** 标准手柄（Xbox 布局）的按键索引 */
const PAD_A = 0;
const PAD_B = 1;
const PAD_LT = 6;
const PAD_RT = 7;
const PAD_START = 9;
const PAD_UP = 12;
const PAD_DOWN = 13;
const PAD_LEFT = 14;
const PAD_RIGHT = 15;
const AXIS_STICK_X = 0;
/** 扳机与摇杆死区 */
const TRIGGER_DEAD = 0.15;
const STICK_DEAD = 0.25;

let prevStart = false;
let prevRestart = false;

function padButton(gamepad: Gamepad, index: number): boolean {
  const button = gamepad.buttons[index];
  return !!button && (button.pressed || button.value > 0.5);
}

function padTrigger(gamepad: Gamepad, index: number): boolean {
  const button = gamepad.buttons[index];
  return !!button && button.value > TRIGGER_DEAD;
}

function padStickX(gamepad: Gamepad): number {
  const value = gamepad.axes[AXIS_STICK_X] ?? 0;
  return Math.abs(value) > STICK_DEAD ? value : 0;
}

/**
 * 每帧读一次所有已连接手柄，把结果合并进 keys。
 * 返回本帧新按下的开局键（A，同 Enter）与重开键（Start，同 R）。
 */
export function pollGamepad(): { start: boolean; restart: boolean } {
  const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const key of Object.keys(pad) as (keyof InputState)[]) pad[key] = false;
  let start = false;
  let restart = false;

  for (const gamepad of gamepads) {
    if (!gamepad) continue;
    const stickX = padStickX(gamepad);
    pad.forward ||= padTrigger(gamepad, PAD_RT) || padButton(gamepad, PAD_UP);
    pad.back ||= padTrigger(gamepad, PAD_LT) || padButton(gamepad, PAD_DOWN);
    pad.left ||= stickX < 0 || padButton(gamepad, PAD_LEFT);
    pad.right ||= stickX > 0 || padButton(gamepad, PAD_RIGHT);
    pad.brake ||= padButton(gamepad, PAD_B);
    /** A 键比赛中放氮气，非比赛中由 App 当作开始键使用 */
    pad.nitro ||= padButton(gamepad, PAD_A);
    start ||= padButton(gamepad, PAD_A);
    restart ||= padButton(gamepad, PAD_START);
  }

  for (const key of Object.keys(keys) as (keyof InputState)[]) {
    keys[key] = keyboard[key] || pad[key];
  }

  const startPressed = start && !prevStart;
  const restartPressed = restart && !prevRestart;
  prevStart = start;
  prevRestart = restart;

  return { start: startPressed, restart: restartPressed };
}
