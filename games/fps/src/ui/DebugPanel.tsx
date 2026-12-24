import { useEffect, useRef, useState } from "react";
import { debugFlags } from "../game/debug";
import { useDebugUi } from "../game/debugStore";
import { useGameStore } from "../game/store";

const WAVE_BUTTONS = Array.from({ length: 10 }, (_, i) => i + 1);

export function DebugPanel() {
  const open = useDebugUi((state) => state.open);
  const setOpen = useDebugUi((state) => state.setOpen);
  const showColliders = useDebugUi((state) => state.showColliders);
  const setShowColliders = useDebugUi((state) => state.setShowColliders);
  const showPaths = useDebugUi((state) => state.showPaths);
  const setShowPaths = useDebugUi((state) => state.setShowPaths);
  const phase = useGameStore((state) => state.phase);
  const wave = useGameStore((state) => state.wave);
  const health = useGameStore((state) => state.health);
  const enemies = useGameStore((state) => state.enemiesRemaining);
  const [godMode, setGodMode] = useState(debugFlags.godMode);
  const [fps, setFps] = useState(60);
  const frames = useRef(0);
  const lastTime = useRef(performance.now());

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Backquote" || event.repeat) return;
      const isOpen = useDebugUi.getState().open;
      if (!isOpen) {
        if (document.pointerLockElement) document.exitPointerLock();
        setOpen(true);
      } else {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  useEffect(() => {
    if (!open) return;
    let frame = 0;
    const tick = (now: number) => {
      frames.current += 1;
      if (now - lastTime.current >= 500) {
        setFps(Math.max(1, Math.round((frames.current * 1000) / (now - lastTime.current))));
        frames.current = 0;
        lastTime.current = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  if (!open) {
    return (
      <button className="debug-tab" onClick={() => setOpen(true)}>
        DEV
      </button>
    );
  }

  const jump = (target: number) => {
    (window as unknown as { __LS?: { jumpWave: (wave: number) => void } }).__LS?.jumpWave(target);
  };

  const clearWave = () => {
    (window as unknown as { __LS?: { clearWave: () => void } }).__LS?.clearWave();
  };

  const toggleGod = () => {
    const next = !godMode;
    setGodMode(next);
    debugFlags.godMode = next;
    (window as unknown as { __LS?: { setGodMode: (enabled: boolean) => void } }).__LS?.setGodMode(next);
  };

  return (
    <div className="debug-panel">
      <div className="debug-header">
        <span>DEV // LAST SHIFT</span>
        <span className="debug-fps">{fps} FPS</span>
        <button className="debug-close" onClick={() => setOpen(false)}>
          ×
        </button>
      </div>
      <div className="debug-state">
        <span>{phase}</span>
        <span>WAVE {wave}</span>
        <span>HP {Math.ceil(health)}</span>
        <span>ENEMY {enemies}</span>
      </div>
      <div className="debug-section">
        <div className="debug-label">JUMP TO WAVE</div>
        <div className="debug-wave-grid">
          {WAVE_BUTTONS.map((target) => (
            <button key={target} onClick={() => jump(target)}>
              {target}
            </button>
          ))}
          <button className="debug-clear" onClick={clearWave}>
            清波
          </button>
        </div>
      </div>
      <div className="debug-section debug-toggles">
        <label>
          <input type="checkbox" checked={godMode} onChange={toggleGod} />
          无敌
        </label>
        <label>
          <input
            type="checkbox"
            checked={showColliders}
            onChange={(event) => setShowColliders(event.target.checked)}
          />
          碰撞体
        </label>
        <label>
          <input
            type="checkbox"
            checked={showPaths}
            onChange={(event) => setShowPaths(event.target.checked)}
          />
          敌人路径
        </label>
      </div>
      <div className="debug-hint">按 ` 关闭 · 跳波后需继续游戏才会推进</div>
    </div>
  );
}
