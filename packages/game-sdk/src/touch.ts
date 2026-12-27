/**
 * 移动端通用触控控件（虚拟摇杆 / 方向键 / 动作按键 / 拖动视角）。
 *
 * 设计目标：各游戏只需在入口调用一次 installTouchControls，就能在手机 / 平板等
 * 触屏设备上获得可用的虚拟手柄；桌面端（非触屏）默认不显示，也可用 ?touch=1 强制显示调试。
 * 按键默认通过合成 KeyboardEvent 派发给 window，与游戏现有键盘监听无缝衔接；
 * 需要直接写入内部输入状态（如第一人称视角）的游戏可通过 onLook / onAxis / dispatchKey 自定义。
 */

export interface TouchButtonDef {
  /** 按钮显示文案（1~3 个字最佳，支持 emoji） */
  label: string;
  /** 按下时派发的按键 code（如 "Space"、"KeyE"），由 dispatchKey 处理 */
  key?: string;
  /** 自定义按下回调（优先于 key） */
  onDown?: () => void;
  /** 自定义抬起回调 */
  onUp?: () => void;
  /** 尺寸：lg 主操作（最大）、md 默认、sm 次要 */
  size?: "sm" | "md" | "lg";
  /** 主操作高亮色 */
  primary?: boolean;
  /** 按住时自动重复派发 keydown 的间隔（毫秒），用于连发方向键 */
  repeat?: number;
}

export interface TouchJoystickOptions {
  /** 方向键 code；提供后摇杆会按八向触发这些按键（不传则只用 onAxis） */
  keys?: { up: string; down: string; left: string; right: string };
  /** 连续轴回调：x 向右为正、y 向下为正，范围 [-1, 1]（已去死区） */
  onAxis?: (x: number, y: number) => void;
  /** 摇杆底座尺寸（px），默认 136 */
  size?: number;
}

export interface TouchDpadOptions {
  up: string;
  down: string;
  left: string;
  right: string;
  /** 按住时左右 / 下方向自动重复的间隔（毫秒），0 表示不重复 */
  repeat?: number;
  /** 是否为右半区十字键（默认左下） */
  side?: "left" | "right";
}

export interface TouchControlsOptions {
  /** 强制开启 / 关闭触控控件；默认按设备能力自动判断 */
  enabled?: boolean;
  /** 左侧虚拟摇杆；false 或省略则不显示 */
  joystick?: TouchJoystickOptions | false;
  /** 十字方向键（给俄罗斯方块、贪吃蛇等离散输入用） */
  dpad?: TouchDpadOptions;
  /** 右下角动作按键组（按定义顺序从右下角向内排列） */
  buttons?: TouchButtonDef[];
  /** 在屏幕任意空白处拖动时回调（第一人称视角旋转）：dx 向右为正、dy 向下为正，单位像素 */
  onLook?: (dx: number, dy: number) => void;
  /** 自定义按键派发；默认向 window 派发合成 KeyboardEvent */
  dispatchKey?: (code: string, down: boolean) => void;
  /** 轻提示文案（显示几秒后淡出），例如“左侧移动 · 右侧滑动转视角” */
  hint?: string;
}

export interface TouchControlsHandle {
  readonly active: boolean;
  destroy(): void;
  setVisible(visible: boolean): void;
}

/** 常见按键 code → key 值（合成事件更接近真实键盘） */
const KEY_VALUES: Record<string, string> = {
  Space: " ",
  Enter: "Enter",
  Escape: "Escape",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  ControlLeft: "Control",
  AltLeft: "Alt",
};

function keyValue(code: string): string {
  if (KEY_VALUES[code]) return KEY_VALUES[code];
  if (code.startsWith("Key")) return code.slice(3).toLowerCase();
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
}

/** 向 window 派发一次合成键盘事件 */
export function emitKey(code: string, down: boolean, target: EventTarget = window): void {
  const event = new KeyboardEvent(down ? "keydown" : "keyup", {
    code,
    key: keyValue(code),
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  target.dispatchEvent(event);
}

/** 当前设备是否为触屏设备（支持 ?touch=1 强制开启、?touch=0 强制关闭） */
export function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const override = new URLSearchParams(window.location.search).get("touch");
    if (override === "1") return true;
    if (override === "0") return false;
  } catch {
    // ignore
  }
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const noHover =
    typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches;
  const touchPoints = (navigator.maxTouchPoints ?? 0) > 0;
  return coarse || (noHover && touchPoints);
}

const STYLE_ID = "fg-touch-controls-style";
let activeCount = 0;

const STYLES = `
html.fg-touch-root, html.fg-touch-root body {
  overscroll-behavior: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
html.fg-touch-root canvas { touch-action: none; }
.fg-touch-layer {
  position: fixed;
  inset: 0;
  z-index: 60;
  pointer-events: none;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
.fg-touch-layer[data-hidden="1"] { display: none; }
.fg-touch-look {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  touch-action: none;
}
.fg-touch-stick {
  position: absolute;
  left: calc(16px + env(safe-area-inset-left, 0px));
  bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  pointer-events: auto;
  touch-action: none;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 50%, rgba(30, 41, 59, 0.5), rgba(8, 12, 24, 0.34));
  border: 1.5px solid rgba(255, 255, 255, 0.22);
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35), inset 0 0 18px rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(3px);
}
.fg-touch-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 42%;
  height: 42%;
  margin-left: -21%;
  margin-top: -21%;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.92), rgba(203, 213, 225, 0.72));
  border: 1px solid rgba(255, 255, 255, 0.65);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.4);
  will-change: transform;
}
.fg-touch-dpad {
  position: absolute;
  bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  display: grid;
  grid-template-columns: repeat(3, 46px);
  grid-template-rows: repeat(3, 46px);
  gap: 4px;
  pointer-events: none;
  touch-action: none;
}
.fg-touch-dpad[data-side="left"] { left: calc(18px + env(safe-area-inset-left, 0px)); }
.fg-touch-dpad[data-side="right"] { right: calc(18px + env(safe-area-inset-right, 0px)); }
.fg-touch-pad-btn {
  pointer-events: auto;
  touch-action: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  border: 1.5px solid rgba(255, 255, 255, 0.24);
  background: rgba(15, 23, 42, 0.55);
  color: rgba(255, 255, 255, 0.92);
  font-size: 18px;
  font-weight: 800;
  line-height: 1;
  backdrop-filter: blur(3px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
}
.fg-touch-pad-btn[data-pressed="1"] {
  background: rgba(124, 92, 255, 0.75);
  border-color: rgba(196, 181, 253, 0.9);
  transform: scale(0.95);
}
.fg-touch-pad-up { grid-area: 1 / 2; }
.fg-touch-pad-left { grid-area: 2 / 1; }
.fg-touch-pad-right { grid-area: 2 / 3; }
.fg-touch-pad-down { grid-area: 3 / 2; }
.fg-touch-buttons {
  position: absolute;
  right: calc(16px + env(safe-area-inset-right, 0px));
  bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-wrap: wrap-reverse;
  justify-content: flex-end;
  align-items: flex-end;
  align-content: flex-end;
  gap: 10px;
  max-width: min(72vw, 360px);
  pointer-events: none;
  touch-action: none;
}
.fg-touch-btn {
  pointer-events: auto;
  touch-action: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.55);
  color: #fff;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.02em;
  line-height: 1.05;
  text-align: center;
  backdrop-filter: blur(3px);
  box-shadow: 0 5px 16px rgba(0, 0, 0, 0.35);
  -webkit-user-select: none;
  user-select: none;
}
.fg-touch-btn[data-size="sm"] { width: 46px; height: 46px; font-size: 12px; }
.fg-touch-btn[data-size="lg"] { width: 76px; height: 76px; font-size: 16px; }
.fg-touch-btn[data-primary="1"] {
  background: rgba(124, 92, 255, 0.72);
  border-color: rgba(196, 181, 253, 0.85);
}
.fg-touch-btn[data-pressed="1"] {
  background: rgba(124, 92, 255, 0.9);
  border-color: rgba(255, 255, 255, 0.85);
  transform: scale(0.94);
}
.fg-touch-hint {
  position: absolute;
  left: 50%;
  top: calc(14px + env(safe-area-inset-top, 0px));
  transform: translateX(-50%);
  max-width: 86vw;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(8, 12, 24, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.86);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  pointer-events: none;
  transition: opacity 0.6s ease;
}
.fg-touch-hint[data-fade="1"] { opacity: 0; }
`;

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = STYLES;
  document.head.appendChild(style);
}

const JOYSTICK_DEADZONE = 0.2;
/** 摇杆方向键阈值：超过该值的轴参与触发方向键 */
const JOYSTICK_KEY_THRESHOLD = 0.42;

/**
 * 挂载一套触控控件。
 * 非触屏设备返回 null（不创建任何 DOM）；可用 options.enabled 或 ?touch=1 强制开启。
 */
export function installTouchControls(options: TouchControlsOptions): TouchControlsHandle | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const enabled = options.enabled ?? isTouchDevice();
  if (!enabled) return null;

  ensureStyle();
  activeCount += 1;
  document.documentElement.classList.add("fg-touch-root");

  const dispatchKey =
    options.dispatchKey ?? ((code: string, down: boolean) => emitKey(code, down));

  const layer = document.createElement("div");
  layer.className = "fg-touch-layer";
  layer.setAttribute("role", "presentation");

  /** 所有处于按下状态的按键记录，destroy / 失焦时统一释放 */
  const held = new Set<string>();
  const releaseAll = () => {
    held.forEach((code) => dispatchKey(code, false));
    held.clear();
    layer.querySelectorAll<HTMLElement>("[data-pressed='1']").forEach((el) => {
      el.dataset.pressed = "0";
    });
  };

  /* ---------------- 视角拖动层（放在最底层，不影响上层控件接收事件） ---------------- */
  let lookCleanup: (() => void) | null = null;
  if (options.onLook) {
    const look = document.createElement("div");
    look.className = "fg-touch-look";
    let pointerId: number | null = null;
    let lastX = 0;
    let lastY = 0;
    const onDown = (event: PointerEvent) => {
      if (pointerId !== null) return;
      pointerId = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      look.setPointerCapture(event.pointerId);
      event.preventDefault();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (dx !== 0 || dy !== 0) options.onLook?.(dx, dy);
      event.preventDefault();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
    };
    look.addEventListener("pointerdown", onDown);
    look.addEventListener("pointermove", onMove);
    look.addEventListener("pointerup", onUp);
    look.addEventListener("pointercancel", onUp);
    look.addEventListener("contextmenu", (event) => event.preventDefault());
    layer.appendChild(look);
    lookCleanup = () => {
      look.removeEventListener("pointerdown", onDown);
      look.removeEventListener("pointermove", onMove);
      look.removeEventListener("pointerup", onUp);
      look.removeEventListener("pointercancel", onUp);
    };
  }

  /* ---------------- 左侧虚拟摇杆 ---------------- */
  let stickCleanup: (() => void) | null = null;
  const joystick = options.joystick || undefined;
  if (joystick) {
    const size = joystick.size ?? 136;
    const pad = document.createElement("div");
    pad.className = "fg-touch-stick";
    pad.style.width = `${size}px`;
    pad.style.height = `${size}px`;
    const knob = document.createElement("div");
    knob.className = "fg-touch-knob";
    pad.appendChild(knob);

    let pointerId: number | null = null;
    let axisX = 0;
    let axisY = 0;
    const pressedDirs = new Set<string>();
    const dirKeys = joystick.keys;

    const emitDirs = () => {
      if (!dirKeys) return;
      const next = new Set<string>();
      if (axisY < -JOYSTICK_KEY_THRESHOLD) next.add(dirKeys.up);
      if (axisY > JOYSTICK_KEY_THRESHOLD) next.add(dirKeys.down);
      if (axisX < -JOYSTICK_KEY_THRESHOLD) next.add(dirKeys.left);
      if (axisX > JOYSTICK_KEY_THRESHOLD) next.add(dirKeys.right);
      pressedDirs.forEach((code) => {
        if (!next.has(code)) {
          pressedDirs.delete(code);
          held.delete(code);
          dispatchKey(code, false);
        }
      });
      next.forEach((code) => {
        if (!pressedDirs.has(code)) {
          pressedDirs.add(code);
          held.add(code);
          dispatchKey(code, true);
        }
      });
    };

    const setAxis = (x: number, y: number) => {
      axisX = x;
      axisY = y;
      joystick.onAxis?.(x, y);
      emitDirs();
    };

    const reset = () => {
      pointerId = null;
      knob.style.transform = "translate3d(0px, 0px, 0)";
      if (axisX !== 0 || axisY !== 0) setAxis(0, 0);
      else emitDirs();
    };

    const update = (clientX: number, clientY: number) => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const limit = rect.width * 0.34;
      if (dist > limit) {
        dx = (dx / dist) * limit;
        dy = (dy / dist) * limit;
      }
      knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      const nx = dx / limit;
      const ny = dy / limit;
      const mag = Math.hypot(nx, ny);
      if (mag < JOYSTICK_DEADZONE) {
        setAxis(0, 0);
      } else {
        // 死区重映射：让刚出死区就能平滑到达 1
        const scaled = Math.min(1, (mag - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE) + 0.25);
        setAxis((nx / mag) * scaled, (ny / mag) * scaled);
      }
    };

    const onDown = (event: PointerEvent) => {
      if (pointerId !== null) return;
      pointerId = event.pointerId;
      pad.setPointerCapture(event.pointerId);
      update(event.clientX, event.clientY);
      event.preventDefault();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      update(event.clientX, event.clientY);
      event.preventDefault();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      reset();
    };

    pad.addEventListener("pointerdown", onDown);
    pad.addEventListener("pointermove", onMove);
    pad.addEventListener("pointerup", onUp);
    pad.addEventListener("pointercancel", onUp);
    pad.addEventListener("contextmenu", (event) => event.preventDefault());
    layer.appendChild(pad);
    stickCleanup = () => {
      pad.removeEventListener("pointerdown", onDown);
      pad.removeEventListener("pointermove", onMove);
      pad.removeEventListener("pointerup", onUp);
      pad.removeEventListener("pointercancel", onUp);
      if (pointerId !== null) reset();
    };
  }

  /* ---------------- 十字方向键 ---------------- */
  let dpadCleanup: (() => void) | null = null;
  if (options.dpad) {
    const dpad = options.dpad;
    const wrap = document.createElement("div");
    wrap.className = "fg-touch-dpad";
    wrap.dataset.side = dpad.side ?? "left";

    const defs: Array<{ dir: "up" | "left" | "right" | "down"; code: string; glyph: string; repeat: boolean }> = [
      { dir: "up", code: dpad.up, glyph: "▲", repeat: false },
      { dir: "left", code: dpad.left, glyph: "◀", repeat: true },
      { dir: "right", code: dpad.right, glyph: "▶", repeat: true },
      { dir: "down", code: dpad.down, glyph: "▼", repeat: true },
    ];
    const timers: number[] = [];
    const cleanups: Array<() => void> = [];

    for (const def of defs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `fg-touch-pad-btn fg-touch-pad-${def.dir}`;
      btn.textContent = def.glyph;
      btn.dataset.pressed = "0";
      let repeatTimer: number | null = null;
      const down = (event: PointerEvent) => {
        if (btn.dataset.pressed === "1") return;
        btn.dataset.pressed = "1";
        btn.setPointerCapture(event.pointerId);
        held.add(def.code);
        dispatchKey(def.code, true);
        if (def.repeat && dpad.repeat && dpad.repeat > 0) {
          repeatTimer = window.setInterval(() => dispatchKey(def.code, true), dpad.repeat);
          timers.push(repeatTimer);
        }
        event.preventDefault();
      };
      const up = () => {
        if (btn.dataset.pressed !== "1") return;
        btn.dataset.pressed = "0";
        if (repeatTimer !== null) {
          window.clearInterval(repeatTimer);
          repeatTimer = null;
        }
        held.delete(def.code);
        dispatchKey(def.code, false);
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
      btn.addEventListener("contextmenu", (event) => event.preventDefault());
      cleanups.push(() => {
        if (repeatTimer !== null) window.clearInterval(repeatTimer);
        up();
      });
      wrap.appendChild(btn);
    }
    layer.appendChild(wrap);
    dpadCleanup = () => {
      cleanups.forEach((fn) => fn());
      timers.length = 0;
    };
  }

  /* ---------------- 右下角动作按键 ---------------- */
  const buttonsWrap = document.createElement("div");
  buttonsWrap.className = "fg-touch-buttons";
  const buttonCleanups: Array<() => void> = [];

  const mountButtons = (buttons: TouchButtonDef[]) => {
    buttonCleanups.splice(0).forEach((fn) => fn());
    buttonsWrap.innerHTML = "";
    for (const def of buttons) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "fg-touch-btn";
      btn.dataset.size = def.size ?? "md";
      if (def.primary) btn.dataset.primary = "1";
      btn.dataset.pressed = "0";
      btn.textContent = def.label;
      let repeatTimer: number | null = null;
      const down = (event: PointerEvent) => {
        if (btn.dataset.pressed === "1") return;
        btn.dataset.pressed = "1";
        btn.setPointerCapture(event.pointerId);
        if (def.onDown) def.onDown();
        else if (def.key) {
          held.add(def.key);
          dispatchKey(def.key, true);
          if (def.repeat && def.repeat > 0) {
            repeatTimer = window.setInterval(() => dispatchKey(def.key!, true), def.repeat);
          }
        }
        event.preventDefault();
      };
      const up = () => {
        if (btn.dataset.pressed !== "1") return;
        btn.dataset.pressed = "0";
        if (repeatTimer !== null) {
          window.clearInterval(repeatTimer);
          repeatTimer = null;
        }
        if (def.onUp) def.onUp();
        else if (def.key) {
          held.delete(def.key);
          dispatchKey(def.key, false);
        }
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
      btn.addEventListener("contextmenu", (event) => event.preventDefault());
      buttonCleanups.push(() => {
        if (repeatTimer !== null) window.clearInterval(repeatTimer);
        up();
      });
      buttonsWrap.appendChild(btn);
    }
  };
  mountButtons(options.buttons ?? []);
  layer.appendChild(buttonsWrap);

  /* ---------------- 提示 ---------------- */
  let hintEl: HTMLDivElement | null = null;
  let hintTimer: number | null = null;
  if (options.hint) {
    hintEl = document.createElement("div");
    hintEl.className = "fg-touch-hint";
    hintEl.textContent = options.hint;
    layer.appendChild(hintEl);
    hintTimer = window.setTimeout(() => {
      if (hintEl) hintEl.dataset.fade = "1";
    }, 4200);
  }

  document.body.appendChild(layer);

  /* ---------------- 自动显隐：仅在游戏画面（画布）可见时展示，避免遮挡菜单 / 暂停 / 结算弹层 ---------------- */
  let destroyed = false;
  let hiddenByCaller = false;
  let lastVisible: boolean | null = null;
  let raf = 0;

  const isCanvasAtCenter = (): boolean => {
    const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.45);
    if (!el) return false;
    return el.tagName === "CANVAS" || el.closest?.("canvas") != null;
  };

  const syncVisibility = () => {
    if (destroyed) return;
    // 先临时隐藏自身（并忽略自身产生的 DOM 变更），再探测屏幕中心是否为游戏画布
    layer.style.display = "none";
    const onCanvas = isCanvasAtCenter();
    const visible = onCanvas && !hiddenByCaller;
    if (visible) layer.style.display = "";
    if (visible !== lastVisible) {
      lastVisible = visible;
      if (!visible) releaseAll();
    }
  };

  const scheduleSync = () => {
    if (raf || destroyed) return;
    raf = window.requestAnimationFrame(() => {
      raf = 0;
      syncVisibility();
    });
  };

  const observer =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver((records) => {
          for (const record of records) {
            if (layer.contains(record.target as Node)) continue;
            scheduleSync();
            break;
          }
        })
      : null;
  observer?.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style", "hidden"],
  });
  window.addEventListener("resize", scheduleSync);
  scheduleSync();

  const onBlur = () => releaseAll();
  const onVisibility = () => {
    if (document.hidden) releaseAll();
  };
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", onVisibility);

  return {
    active: true,
    setVisible(next: boolean) {
      hiddenByCaller = !next;
      if (!next) releaseAll();
      // 强制下一次同步重新计算显示状态
      lastVisible = null;
      syncVisibility();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (raf) window.cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleSync);
      releaseAll();
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      lookCleanup?.();
      stickCleanup?.();
      dpadCleanup?.();
      buttonCleanups.splice(0).forEach((fn) => fn());
      if (hintTimer !== null) window.clearTimeout(hintTimer);
      layer.remove();
      activeCount = Math.max(0, activeCount - 1);
      if (activeCount === 0) document.documentElement.classList.remove("fg-touch-root");
    },
  };
}
