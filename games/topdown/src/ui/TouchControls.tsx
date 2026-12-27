import { useEffect, useRef, useState } from "react";
import { queueDash, setExternalStick } from "../game/input";
import { initAudio } from "../game/audio";
import { useGame } from "../game/store";

/**
 * 触屏虚拟摇杆：在左侧圆盘内按下拖动映射为方向向量，松手回中；
 * 右侧按钮触发冲刺并显示冷却进度。
 */
export function TouchControls() {
  const [touch, setTouch] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pad = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const phase = useGame((s) => s.phase);
  const dash = useGame((s) => s.dash);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get("touch");
    if (forced === "1") {
      setTouch(true);
    } else if (forced === "0") {
      setTouch(false);
    } else {
      // 触屏判定：主指针为粗指针（手机/平板）；带触摸屏的桌面（鼠标为主）不显示
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const noHover = window.matchMedia("(hover: none)").matches;
      setTouch(coarse && (navigator.maxTouchPoints > 0 || noHover));
    }
  }, []);

  if (!touch) return null;

  const RADIUS = 52;

  const handle = (clientX: number, clientY: number) => {
    const el = pad.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(1, len / RADIUS);
    dx = (dx / len) * clamped;
    dy = (dy / len) * clamped;
    setKnob({ x: dx * RADIUS, y: dy * RADIUS });
    setExternalStick(dx, dy);
  };

  const end = () => {
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    setExternalStick(0, 0);
  };

  if (phase === "title") return null;

  const dashReady = dash >= 0.999;

  return (
    <div className="touch-ui">
      <div
        ref={pad}
        className="touch-pad"
        onPointerDown={(e) => {
          initAudio();
          pointerId.current = e.pointerId;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          handle(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerId.current === e.pointerId) handle(e.clientX, e.clientY);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="touch-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <button
        className={`touch-dash ${dashReady ? "ready" : ""}`}
        style={{ ["--dash" as string]: `${Math.min(1, dash) * 360}deg` }}
        onPointerDown={(e) => {
          e.preventDefault();
          initAudio();
          queueDash();
        }}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="dash"
      >
        <span>冲刺</span>
      </button>
    </div>
  );
}
