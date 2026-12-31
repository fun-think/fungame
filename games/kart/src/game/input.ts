/** 键盘 / 手柄输入状态：持续按键 + 本帧边沿，由 session 采样成 DriveInput。 */

const PREVENT_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyQ", "KeyC", "KeyR",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight",
]);

class InputState {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  /** 触屏虚拟输入 */
  touchSteer = 0;
  touchDrift = false;
  touchItem = false;
  touchBrake = false;
  touchGas = false;

  handleKeyDown(code: string, repeat = false): void {
    if (!repeat && !this.keys.has(code)) this.pressed.add(code);
    this.keys.add(code);
  }

  handleKeyUp(code: string): void {
    this.keys.delete(code);
  }

  clear(): void {
    this.keys.clear();
    this.pressed.clear();
    this.touchSteer = 0;
    this.touchDrift = false;
    this.touchItem = false;
    this.touchBrake = false;
    this.touchGas = false;
  }

  clearPressed(): void {
    this.pressed.clear();
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  wasPressed(...codes: string[]): boolean {
    return codes.some((c) => this.pressed.has(c));
  }

  /** 左 / 右：A/D、方向键、手柄左摇杆/十字键 */
  steer(): number {
    let s = 0;
    if (this.isDown("KeyD", "ArrowRight")) s += 1;
    if (this.isDown("KeyA", "ArrowLeft")) s -= 1;
    const gp = this.gamepadSteer;
    if (Math.abs(gp) > Math.abs(s)) s = gp;
    if (Math.abs(this.touchSteer) > Math.abs(s)) s = this.touchSteer;
    return Math.max(-1, Math.min(1, s));
  }

  rawAccel(): boolean {
    return this.isDown("KeyW", "ArrowUp") || this.touchGas || this.gamepadThrottle;
  }

  rawBrake(): boolean {
    return this.isDown("KeyS", "ArrowDown") || this.touchBrake || this.gamepadBrake;
  }

  rawDrift(): boolean {
    return this.isDown("Space", "ShiftLeft", "ShiftRight") || this.touchDrift || this.gamepadDrift;
  }

  driftPressed(): boolean {
    return this.wasPressed("Space", "ShiftLeft", "ShiftRight") || this.touchDriftEdge || this.gamepadDriftEdge;
  }

  itemPressed(): boolean {
    return this.wasPressed("KeyE", "Enter", "KeyF", "ControlLeft") || this.touchItemEdge || this.gamepadItemEdge;
  }

  /* 触屏 / 手柄边沿（由 UI / session 写入，采样后清空） */
  touchDriftEdge = false;
  touchItemEdge = false;

  /* 手柄（每次轮询更新） */
  gamepadSteer = 0;
  gamepadThrottle = false;
  gamepadBrake = false;
  gamepadDrift = false;
  gamepadDriftEdge = false;
  gamepadItemEdge = false;
  private prevDriftBtn = false;
  private prevItemBtn = false;

  pollGamepad(): void {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return;
    let pad: Gamepad | null = null;
    try {
      for (const p of navigator.getGamepads()) {
        if (p && p.connected) {
          pad = p;
          break;
        }
      }
    } catch {
      pad = null;
    }
    if (!pad) {
      this.gamepadSteer = 0;
      this.gamepadThrottle = false;
      this.gamepadBrake = false;
      this.gamepadDrift = false;
      this.prevDriftBtn = false;
      this.prevItemBtn = false;
      return;
    }
    const ax = pad.axes[0] ?? 0;
    let steer = Math.abs(ax) > 0.16 ? (ax < 0 ? -1 : 1) * Math.min(1, (Math.abs(ax) - 0.12) / 0.8) : 0;
    if (pad.buttons[14]?.pressed) steer = -1;
    if (pad.buttons[15]?.pressed) steer = 1;
    this.gamepadSteer = steer;
    this.gamepadThrottle = !!pad.buttons[0]?.pressed || !!pad.buttons[7]?.pressed;
    this.gamepadBrake = !!pad.buttons[1]?.pressed || !!pad.buttons[6]?.pressed;
    const driftBtn = (pad.buttons[5]?.pressed ?? false) || (pad.buttons[2]?.pressed ?? false) || (pad.buttons[4]?.pressed ?? false);
    const itemBtn = (pad.buttons[3]?.pressed ?? false) || (pad.buttons[12]?.pressed ?? false);
    this.gamepadDriftEdge = driftBtn && !this.prevDriftBtn;
    this.gamepadItemEdge = itemBtn && !this.prevItemBtn;
    this.prevDriftBtn = driftBtn;
    this.prevItemBtn = itemBtn;
    this.gamepadDrift = driftBtn;
  }

  clearGamepadEdges(): void {
    this.gamepadDriftEdge = false;
    this.gamepadItemEdge = false;
  }
}

export const input = new InputState();
export { PREVENT_CODES };
