import { useEffect, useRef, useState } from "react";
import { setExternalStick } from "../game/input";
import { initAudio } from "../game/audio";
import { useGame } from "../game/store";

/**
 * Minimal on-screen joystick for touch devices. Pointer position inside the pad
 * maps to a normalised move vector; releasing recentres.
 */
export function TouchControls() {
  const [touch, setTouch] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pad = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const phase = useGame((s) => s.phase);

  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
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
      >
        <span className="touch-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <button
        className="touch-dash"
        onPointerDown={() => setExternalStick(0, 0, true)}
        aria-label="dash"
      >
        冲刺
      </button>
    </div>
  );
}
