/** 输入：键盘 / 鼠标拖拽 / 触屏滑动与轻点 / 手柄轮询；所有操作统一转成 engine.action 或会话命令。 */
import { useEffect } from "react";
import { audio } from "./audio";
import { engine } from "./engine";
import { retryRun, setMuted, startRun, toMenu, togglePause, unlockAudio } from "./session";
import { useGameStore } from "./store";

function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest("button, a, input, select, textarea, .ui-no-swipe");
}

export function useControls(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const code = event.code;
      if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(code)) event.preventDefault();
      unlockAudio();
      if (event.repeat) return;
      const st = useGameStore.getState();
      const ph = st.phase;

      if (code === "KeyM") {
        setMuted(!st.muted);
        return;
      }
      if (code === "Escape" || code === "KeyP") {
        if (ph === "playing" || ph === "paused") togglePause();
        else if (ph === "over" && st.overReady) toMenu();
        return;
      }
      if (ph === "menu") {
        if (code === "Enter" || code === "Space") startRun();
        return;
      }
      if (ph === "over") {
        if (st.overReady && (code === "Enter" || code === "Space" || code === "KeyR")) retryRun();
        return;
      }
      if (ph === "paused") {
        if (code === "Enter" || code === "Space") togglePause();
        else if (code === "KeyR") retryRun();
        return;
      }
      // playing
      if (code === "ArrowLeft" || code === "KeyA") engine.action("left");
      else if (code === "ArrowRight" || code === "KeyD") engine.action("right");
      else if (code === "Space" || code === "ArrowUp" || code === "KeyW") engine.action("jump");
    };

    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let consumed = false;
    let startAt = 0;
    let maxMove = 0;
    let pointerType = "mouse";

    const onPointerDown = (event: PointerEvent) => {
      unlockAudio();
      if (isInteractive(event.target)) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      pointerId = event.pointerId;
      pointerType = event.pointerType || "mouse";
      startX = event.clientX;
      startY = event.clientY;
      startAt = performance.now();
      maxMove = 0;
      consumed = false;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      maxMove = Math.max(maxMove, Math.abs(dx), Math.abs(dy));
      if (consumed) return;
      if (useGameStore.getState().phase !== "playing") return;
      const threshold = pointerType === "mouse" ? 26 : 20;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
      consumed = true;
      if (Math.abs(dx) >= Math.abs(dy)) {
        engine.action(dx > 0 ? "right" : "left");
      } else if (dy < 0) {
        engine.action("jump");
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      pointerId = null;
      if (consumed) return;
      // 轻点 / 单击（几乎没移动）= 起跳
      if (useGameStore.getState().phase === "playing" && maxMove < 10 && performance.now() - startAt < 380) {
        engine.action("jump");
      }
    };

    const onPointerCancel = (event: PointerEvent) => {
      if (pointerId === event.pointerId) pointerId = null;
    };

    // 失焦自动暂停，避免后台继续撞障碍
    const autoPause = () => {
      if (useGameStore.getState().phase === "playing") togglePause();
    };
    const onVisibility = () => {
      if (document.hidden) autoPause();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("blur", autoPause);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("blur", autoPause);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // 手柄：左摇杆 / 十字键转向，A 起跳，Start 开始 / 暂停 / 重来
  useEffect(() => {
    const prev = { left: false, right: false, jump: false, up: false, start: false };
    const timer = window.setInterval(() => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (const p of pads) if (p && p.connected) { gp = p; break; }
      if (!gp) return;
      const st = useGameStore.getState();
      const ph = st.phase;
      const ax = gp.axes[0] ?? 0;
      const ay = gp.axes[1] ?? 0;
      const left = ax < -0.55 || !!gp.buttons[14]?.pressed;
      const right = ax > 0.55 || !!gp.buttons[15]?.pressed;
      const jump = !!gp.buttons[0]?.pressed || !!gp.buttons[12]?.pressed;
      const up = ay < -0.6;
      const start = !!gp.buttons[9]?.pressed;
      if (ph === "playing") {
        unlockAudio();
        if (right && !prev.right) engine.action("right");
        else if (left && !prev.left) engine.action("left");
        if ((jump && !prev.jump) || (up && !prev.up)) engine.action("jump");
      }
      if (start && !prev.start) {
        if (ph === "menu") startRun();
        else if (ph === "playing" || ph === "paused") togglePause();
        else if (ph === "over" && st.overReady) retryRun();
      }
      prev.left = left;
      prev.right = right;
      prev.jump = jump;
      prev.up = up;
      prev.start = start;
    }, 16);
    return () => window.clearInterval(timer);
  }, []);

  // 首次手势解锁音频并启动 BGM（菜单里也能听到热带循环曲）
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.startBgm();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
}
