/** 键盘 / 手柄输入采集：输出每位选手每帧的 InputFrame（动作键为边沿触发） */
import { emptyInput } from "./constants";
import type { InputFrame } from "./types";

const P1_KEYS: Record<string, keyof InputFrame> = {
  KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down",
  ShiftLeft: "guard", ShiftRight: "guard",
  KeyJ: "light", KeyK: "heavy", KeyL: "kick",
  Space: "special", KeyU: "uppercut", KeyI: "super",
};

const P2_KEYS: Record<string, keyof InputFrame> = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
  Numpad0: "guard",
  Numpad1: "light", Numpad2: "heavy", Numpad3: "kick",
  Numpad5: "special", Numpad4: "uppercut", Numpad6: "super",
};

const ACTION_FIELDS: (keyof InputFrame)[] = ["light", "heavy", "kick", "special", "uppercut", "super"];

interface PadState {
  prev: boolean[];
}

class InputManager {
  private down = new Set<string>();
  private justDown = new Set<string>();
  private padStates: PadState[] = [];
  private padStartEdge = false;

  handleKeyDown(code: string, repeat = false): void {
    if (!repeat && !this.down.has(code)) this.justDown.add(code);
    this.down.add(code);
  }

  handleKeyUp(code: string): void {
    this.down.delete(code);
  }

  clear(): void {
    this.down.clear();
    this.justDown.clear();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  consumePadStart(): boolean {
    const v = this.padStartEdge;
    this.padStartEdge = false;
    return v;
  }

  private buildKeyboardPlayer(map: Record<string, keyof InputFrame>): InputFrame {
    const out = emptyInput();
    for (const [code, field] of Object.entries(map)) {
      if (ACTION_FIELDS.includes(field)) {
        // 动作键只取按下沿；即使按下后立刻松开，也会保留到下一帧采样
        if (this.justDown.has(code)) out[field] = true;
      } else if (this.down.has(code) || this.justDown.has(code)) {
        // 方向 / 防御键在极快的轻点下也至少保持一帧，避免丢失跳跃或搓招
        out[field] = true;
      }
    }
    return out;
  }

  private readPad(index: number): { frame: InputFrame; start: boolean } | null {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    let gp: Gamepad | null = null;
    let count = 0;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (count === index) { gp = p; break; }
      count++;
    }
    if (!gp) return null;
    const b = (i: number) => !!gp!.buttons[i]?.pressed;
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    const left = ax < -0.38 || b(14);
    const right = ax > 0.38 || b(15);
    const up = ay < -0.5 || b(12);
    const down = ay > 0.5 || b(13);
    const buttons = [b(2), b(3), b(1), b(0), b(5), b(7), b(4) || b(6), b(12), b(13), b(14), b(15)];
    const prev = this.padStates[index]?.prev ?? [];
    const edge = (i: number) => buttons[i] && !prev[i];
    const frame = emptyInput();
    frame.left = left; frame.right = right; frame.up = up; frame.down = down;
    frame.guard = b(4) || b(6);
    frame.light = edge(0); frame.heavy = edge(1); frame.kick = edge(2);
    frame.special = edge(3); frame.uppercut = edge(4); frame.super = edge(5);
    const start = b(9) && !prev[9];
    this.padStates[index] = { prev: buttons };
    return { frame, start };
  }

  /** 每帧采样一次：P1（键盘 + 手柄 0），P2（2P 时键盘 2 + 手柄 1） */
  sample(twoPlayer: boolean): { p1: InputFrame; p2: InputFrame } {
    const p1 = this.buildKeyboardPlayer(P1_KEYS);
    const pad0 = this.readPad(0);
    if (pad0) {
      mergePad(p1, pad0.frame);
      if (pad0.start) this.padStartEdge = true;
    }
    let p2 = emptyInput();
    if (twoPlayer) {
      p2 = this.buildKeyboardPlayer(P2_KEYS);
      const pad1 = this.readPad(1);
      if (pad1) {
        mergePad(p2, pad1.frame);
        if (pad1.start) this.padStartEdge = true;
      }
    } else {
      // keep pad 1 state fresh so switching modes does not create stale edges
      this.readPad(1);
    }
    // consume one-shot presses (even if released before the next sample)
    this.justDown.clear();
    return { p1, p2 };
  }
}

function mergePad(target: InputFrame, pad: InputFrame): void {
  target.left = target.left || pad.left;
  target.right = target.right || pad.right;
  target.up = target.up || pad.up;
  target.down = target.down || pad.down;
  target.guard = target.guard || pad.guard;
  target.light = target.light || pad.light;
  target.heavy = target.heavy || pad.heavy;
  target.kick = target.kick || pad.kick;
  target.special = target.special || pad.special;
  target.uppercut = target.uppercut || pad.uppercut;
  target.super = target.super || pad.super;
}

export const input = new InputManager();
