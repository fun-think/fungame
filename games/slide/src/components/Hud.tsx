import { useEffect, useRef } from "react";
import { WORLD } from "../game/constants";
import { telemetry, type GameRuntime } from "../game/runtime";
import { useUI } from "../game/store";
import { formatInt } from "../game/util";
import { setTouchJump, setTouchSteer } from "../game/input";

export function Hud({ runtime }: { runtime: GameRuntime }) {
  const phase = useUI((s) => s.phase);
  const toast = useUI((s) => s.toast);
  const clearToast = useUI((s) => s.clearToast);
  const combo = useUI((s) => s.combo);
  const multiplier = useUI((s) => s.multiplier);
  const cameraMode = useUI((s) => s.camera);
  const muted = useUI((s) => s.muted);
  const best = useUI((s) => s.best);
  const paused = useUI((s) => s.paused);

  const speedRef = useRef<HTMLSpanElement>(null);
  const altRef = useRef<HTMLSpanElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const distRef = useRef<HTMLSpanElement>(null);
  const rackRef = useRef<HTMLSpanElement>(null);
  const gaugeRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const airRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const altitude = Math.max(0, telemetry.altitude - WORLD.groundLevel);
      if (speedRef.current) speedRef.current.textContent = String(Math.round(telemetry.speed * 3.6));
      if (altRef.current) altRef.current.textContent = formatInt(altitude);
      if (scoreRef.current) scoreRef.current.textContent = formatInt(telemetry.score);
      if (distRef.current) distRef.current.textContent = formatInt(telemetry.distance);
      if (rackRef.current)
        rackRef.current.textContent = `${String(Math.min(telemetry.rack + 1, telemetry.rackCount)).padStart(2, "0")} / ${telemetry.rackCount}`;
      if (gaugeRef.current) gaugeRef.current.style.height = `${Math.round((1 - telemetry.progress) * 100)}%`;
      if (progressRef.current)
        progressRef.current.style.width = `${Math.round(telemetry.progress * 100)}%`;
      if (jumpRef.current) jumpRef.current.classList.toggle("on", telemetry.jumpReady);
      if (airRef.current) airRef.current.classList.toggle("on", telemetry.air);
      if (fxRef.current) {
        const intensity = Math.max(0, Math.min(1, (telemetry.speed - 12) / 40));
        fxRef.current.style.setProperty("--speed", intensity.toFixed(3));
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(), 1900);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  return (
    <>
      <div className="hud" data-phase={phase} data-paused={paused || undefined}>
        <div className="hud-top">
          <div className="panel altitude-panel">
            <div className="altitude-bar">
              <div className="altitude-fill" ref={gaugeRef} />
              <div className="altitude-marks">
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="altitude-text">
              <span className="label">ALTITUDE</span>
              <span className="value">
                <span ref={altRef}>0</span>
                <em>m</em>
              </span>
              <span className="sub">玻璃球 · 雪山之上</span>
            </div>
          </div>

          <div className="panel center-panel">
            <div className="rack-line">
              <span className="label">RACK</span>
              <span className="rack-num" ref={rackRef}>
                01 / 12
              </span>
            </div>
            <div className="progress">
              <div className="progress-fill" ref={progressRef} />
            </div>
            <div className="center-stats">
              <span>
                <em ref={speedRef}>0</em> KM/H
              </span>
              <span className="air-indicator" ref={airRef}>
                AIRBORNE
              </span>
              <span>
                <em ref={distRef}>0</em> M
              </span>
            </div>
          </div>

          <div className="panel score-panel">
            <span className="label">SCORE</span>
            <span className="score" ref={scoreRef}>
              0
            </span>
            <span className="best">BEST {formatInt(best)}</span>
            <div className={"multiplier" + (multiplier > 1.05 ? " hot" : "")}>
              <strong>×{multiplier.toFixed(2)}</strong>
              <span>{combo > 0 ? `${combo} 连击` : "连击待机"}</span>
            </div>
          </div>
        </div>

        <div className="jump-cue" ref={jumpRef}>
          <span className="keycap">SPACE</span>
          <b>起跳</b>
          <small>在出口边缘起跳可额外腾空</small>
        </div>

        <div className="keys">
          <span>
            <b>A</b>
            <b>D</b> 转向 / 落点
          </span>
          <span>
            <b>SPACE</b> 跳
          </span>
          <span>
            <b>W</b>
            <b>S</b> 俯冲 / 拉平
          </span>
          <span>
            <b>C</b> {cameraMode === "first" ? "第一人称" : "第三人称"}
          </span>
          <span>
            <b>M</b> {muted ? "静音" : "音效"}
          </span>
        </div>

        <div className="touch-controls">
          <div className="touch-row">
            <button
              type="button"
              aria-label="左转"
              onPointerDown={() => setTouchSteer(-1)}
              onPointerUp={() => setTouchSteer(0)}
              onPointerLeave={() => setTouchSteer(0)}
            >
              ◀
            </button>
            <button
              type="button"
              className="jump"
              aria-label="跳跃"
              onPointerDown={() => setTouchJump(true)}
              onPointerUp={() => setTouchJump(false)}
            >
              JUMP
            </button>
            <button
              type="button"
              aria-label="右转"
              onPointerDown={() => setTouchSteer(1)}
              onPointerUp={() => setTouchSteer(0)}
              onPointerLeave={() => setTouchSteer(0)}
            >
              ▶
            </button>
          </div>
        </div>

        {toast ? (
          <div className={`toast toast-${toast.kind}`} key={toast.id}>
            <strong>{toast.title}</strong>
            <span>{toast.detail}</span>
          </div>
        ) : null}

        {paused && phase === "riding" ? (
          <div className="pause-badge">
            <b>PAUSED</b>
            <span>按 P 继续</span>
          </div>
        ) : null}
      </div>
      <div className="screen-fx" ref={fxRef} />
      <div className="runtime-tag">
        <span>SEED {runtime.course.seed.toString(16).toUpperCase()}</span>
        <span>R = 重开</span>
      </div>
    </>
  );
}
