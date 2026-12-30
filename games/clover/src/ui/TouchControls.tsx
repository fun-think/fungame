/** 触屏虚拟按键（仅在触屏 / 细指针设备显示）：左 · 右 · 奔跑 · 跳跃。 */
import { useRef } from "react";
import { input } from "../game/session";
import { useGameStore } from "../game/store";

type Key = "left" | "right" | "run" | "jump";

function bind(key: Key) {
  return {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      input[key] = true;
    },
    onPointerUp: () => {
      input[key] = false;
    },
    onPointerCancel: () => {
      input[key] = false;
    },
    onLostPointerCapture: () => {
      input[key] = false;
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

function useShowTouch(): boolean {
  const phase = useGameStore((s) => s.phase);
  if (phase !== "playing" && phase !== "intro") return false;
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search);
  if (q.get("touch") === "1") return true;
  return window.matchMedia?.("(pointer: coarse)").matches ?? false;
}

export function TouchControls() {
  const show = useShowTouch();
  const ref = useRef<HTMLDivElement>(null);
  if (!show) return null;
  return (
    <div className="touch" ref={ref}>
      <div className="touch-left">
        <button type="button" className="tbtn" aria-label="向左" {...bind("left")}>
          ◀
        </button>
        <button type="button" className="tbtn" aria-label="向右" {...bind("right")}>
          ▶
        </button>
      </div>
      <div className="touch-right">
        <button type="button" className="tbtn small" aria-label="奔跑" {...bind("run")}>
          跑
        </button>
        <button type="button" className="tbtn jump" aria-label="跳跃" {...bind("jump")}>
          跳
        </button>
      </div>
    </div>
  );
}
