/** 输入监听：键盘、指针锁定鼠标视角与左右键、滚轮切枪、触屏控件。 */
import { useEffect } from "react";
import { audio } from "./audio";
import { useT } from "./i18n";
import { addEdge, clearInput, input, queueSelect, queueWheelStep, setKey, setTouchMove } from "./input";
import {
  applyLook,
  choosePerk,
  handlePointerLockChange,
  isPointerLocked,
  pauseRun,
  requestPointerLock,
  resumeRun,
  retryRun,
  setMuted,
  startRun,
  toMenu,
} from "./session";
import { useGameStore } from "./store";
import { installTouchControls, isTouchDevice } from "@fungame/game-sdk";

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
}

export function useControls(): void {
  const { t, locale } = useT();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isFormTarget(event.target)) return;
      if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Tab"].includes(event.code)) event.preventDefault();
      audio.unlock();
      const st = useGameStore.getState();
      const code = event.code;

      // 升级三选一
      if (st.phase === "playing" && st.perkOptions) {
        if (!event.repeat && (code === "Digit1" || code === "Digit2" || code === "Digit3")) {
          const perk = st.perkOptions[Number(code.slice(-1)) - 1];
          if (perk) choosePerk(perk);
        }
        return;
      }
      if (code === "KeyM" && !event.repeat) {
        setMuted(!st.muted);
        return;
      }
      if (code === "Escape" || code === "KeyP") {
        if (event.repeat) return;
        if (st.phase === "playing") {
          if (!st.revivePrompt) pauseRun();
        } else if (st.phase === "paused") resumeRun();
        else if (st.phase === "over") toMenu();
        return;
      }
      if (st.phase === "menu") {
        if (!event.repeat && (code === "Enter" || code === "Space")) startRun();
        return;
      }
      if (st.phase === "over") {
        if (event.repeat) return;
        if (code === "Enter" || code === "KeyR") retryRun();
        else if (code === "Space") toMenu();
        return;
      }
      if (st.phase === "paused") {
        if (event.repeat) return;
        if (code === "Enter" || code === "Space") resumeRun();
        else if (code === "KeyR") retryRun();
        return;
      }
      // playing
      if (st.revivePrompt) return;
      if (!event.repeat && code.startsWith("Digit")) {
        const n = Number(code.slice(-1));
        if (n >= 1 && n <= 5) queueSelect(n - 1);
      }
      if (!event.repeat && code === "Tab") return;
      setKey(code, true, event.repeat);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      setKey(event.code, false);
    };
    const onBlur = () => clearInput();

    const onMouseMove = (event: MouseEvent) => {
      const st = useGameStore.getState();
      if (st.phase !== "playing" || !isPointerLocked()) return;
      applyLook(event.movementX || 0, event.movementY || 0);
    };

    const onMouseDown = (event: MouseEvent) => {
      audio.unlock();
      const st = useGameStore.getState();
      if (st.phase !== "playing" || st.perkOptions || st.revivePrompt) return;
      if (isFormTarget(event.target)) return;
      if (isTouchDevice()) return;
      if (!isPointerLocked()) {
        if (event.target instanceof HTMLCanvasElement) requestPointerLock();
        return;
      }
      if (event.button === 0) input.fire = true;
      else if (event.button === 2) input.ads = true;
    };

    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 0) input.fire = false;
      else if (event.button === 2) input.ads = false;
    };

    const onWheel = (event: WheelEvent) => {
      const st = useGameStore.getState();
      if (st.phase !== "playing" || st.perkOptions || st.revivePrompt) return;
      if (Math.abs(event.deltaY) < 4) return;
      queueWheelStep();
    };

    const onLockChange = () => handlePointerLockChange(isPointerLocked());
    const onContextMenu = (event: Event) => event.preventDefault();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("pointerlockchange", onLockChange);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("wheel", onWheel);
      document.removeEventListener("pointerlockchange", onLockChange);
      document.removeEventListener("contextmenu", onContextMenu);
      clearInput();
    };
  }, []);

  // 触屏控件（仅触屏设备或 ?touch=1）
  useEffect(() => {
    if (!isTouchDevice()) return;
    const touch = installTouchControls({
      joystick: {
        onAxis: (x, y) => setTouchMove(x, y),
        size: 128,
      },
      onLook: (dx, dy) => applyLook(dx * 1.25, dy * 1.25, 1),
      buttons: [
        { label: t("touch.fire"), size: "lg", primary: true, onDown: () => { input.fire = true; }, onUp: () => { input.fire = false; } },
        { label: t("touch.ads"), size: "md", onDown: () => { input.ads = true; }, onUp: () => { input.ads = false; } },
        { label: t("touch.reload"), size: "sm", onDown: () => addEdge("KeyR") },
        { label: t("touch.interact"), size: "md", onDown: () => addEdge("KeyE") },
        { label: t("touch.crouch"), size: "sm", onDown: () => { input.padCrouch = true; }, onUp: () => { input.padCrouch = false; } },
        { label: t("touch.jump"), size: "sm", onDown: () => addEdge("Space") },
        { label: t("touch.throw"), size: "sm", onDown: () => addEdge("KeyG") },
        { label: t("touch.heal"), size: "sm", onDown: () => addEdge("KeyH") },
      ],
      hint: t("touch.hint"),
    });
    return () => {
      touch?.destroy();
      input.fire = false;
      input.ads = false;
      input.padCrouch = false;
    };
  }, [t, locale]);

  // 触屏层仅在游玩时显示
  const phase = useGameStore((s) => s.phase);
  const overlayOpen = useGameStore((s) => s.perkOptions !== null || s.revivePrompt);
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".fg-touch-layer");
    if (el) el.dataset.hidden = phase === "playing" && !overlayOpen ? "0" : "1";
  }, [phase, overlayOpen]);
}
