/** 输入监听：键盘（WASD / 空格 / Shift / R / Q / E / V / M / Esc / P / 1-3）、指针锁定鼠标视角与左右键、滚轮切枪。 */
import { useEffect } from "react";
import { audio } from "./audio";
import { input, queueWheel, clearInput, setKey } from "./input";
import {
  applyLook,
  chooseChip,
  chooseEventOption,
  handlePointerLockChange,
  isPointerLocked,
  nextFloor,
  pauseRun,
  requestPointerLock,
  resumeRun,
  retryRun,
  setMuted,
  startFromMenu,
  toMenu,
  toggleCameraMode,
} from "./session";
import { useGameStore } from "./store";

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
}

export function useControls(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isFormTarget(event.target)) return;
      if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Tab"].includes(event.code)) event.preventDefault();
      audio.unlock();
      const st = useGameStore.getState();
      const code = event.code;

      // 选芯片：1 / 2 / 3
      if (st.phase === "playing" && st.chipOptions) {
        if (!event.repeat && (code === "Digit1" || code === "Digit2" || code === "Digit3")) {
          const idx = Number(code.slice(-1)) - 1;
          const chip = st.chipOptions[idx];
          if (chip) chooseChip(chip);
        }
        return;
      }
      // 事件房间：1 / 2
      if (st.phase === "playing" && st.event) {
        if (!event.repeat && (code === "Digit1" || code === "Digit2")) chooseEventOption(Number(code.slice(-1)) - 1);
        return;
      }
      // 层末过渡：Enter / Space 进入下一层
      if (st.phase === "playing" && st.floorClear !== null) {
        if (!event.repeat && (code === "Enter" || code === "Space")) nextFloor();
        return;
      }

      if (code === "KeyM" && !event.repeat) {
        setMuted(!st.muted);
        return;
      }
      if (code === "Escape" || code === "KeyP") {
        if (event.repeat) return;
        if (st.phase === "playing") pauseRun();
        else if (st.phase === "paused") resumeRun();
        return;
      }
      if (st.phase === "menu") {
        if (!event.repeat && (code === "Enter" || code === "Space")) startFromMenu();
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
      if (code === "KeyV" && !event.repeat) {
        toggleCameraMode();
        return;
      }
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
      if (st.phase !== "playing" || st.chipOptions || st.event || st.floorClear !== null) return;
      if (isFormTarget(event.target)) return;
      if (!isPointerLocked()) {
        // 没锁定时点击画面 → 重新锁定鼠标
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
      if (st.phase !== "playing" || st.chipOptions || st.event || st.floorClear !== null) return;
      if (Math.abs(event.deltaY) < 4) return;
      queueWheel();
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
}
