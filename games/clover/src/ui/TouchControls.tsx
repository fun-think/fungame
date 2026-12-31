/** 触屏虚拟按键（仅在触屏 / 细指针设备显示）：左 · 右 · 奔跑 · 跳跃。 */
import { useRef } from "react";
import { useT } from "../game/i18n";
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
  const { t } = useT();
  const show = useShowTouch();
  const ref = useRef<HTMLDivElement>(null);
  if (!show) return null;
  return (
    <div className="touch" ref={ref}>
      <div className="touch-left">
        <button type="button" className="tbtn" aria-label={t("touch.left")} {...bind("left")}>
          ◀
        </button>
        <button type="button" className="tbtn" aria-label={t("touch.right")} {...bind("right")}>
          ▶
        </button>
      </div>
      <div className="touch-right">
        <button type="button" className="tbtn small" aria-label={t("touch.run")} {...bind("run")}>
          {t("touch.runShort")}
        </button>
        <button type="button" className="tbtn jump" aria-label={t("touch.jump")} {...bind("jump")}>
          {t("touch.jumpShort")}
        </button>
      </div>
    </div>
  );
}
