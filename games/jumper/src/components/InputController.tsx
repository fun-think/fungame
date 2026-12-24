import { useEffect } from "react";
import { useGame } from "../game/store";

function isUiTarget(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(target.closest("[data-ui]"))
  );
}

/**
 * 全局输入：按住屏幕/鼠标蓄力，松手起跳；空格是等价键位。
 * 所有按钮和面板都标了 data-ui，不会误触发蓄力。
 */
export function InputController() {
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (isUiTarget(event.target)) return;
      const state = useGame.getState();
      if (state.phase !== "playing") return;
      event.preventDefault();
      state.beginCharge();
    };

    const onPointerUp = () => {
      const state = useGame.getState();
      if (state.phase === "charging") state.releaseCharge();
    };

    const onPointerCancel = () => {
      const state = useGame.getState();
      if (state.phase === "charging") state.cancelCharge();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      const state = useGame.getState();
      if (state.phase === "ready" || state.phase === "gameover") {
        event.preventDefault();
        if (!event.repeat) state.startGame();
        return;
      }
      if (event.repeat) return;
      event.preventDefault();
      if (state.phase === "playing") state.beginCharge();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      const state = useGame.getState();
      if (state.phase === "charging") {
        event.preventDefault();
        state.releaseCharge();
      }
    };

    const onBlur = () => {
      const state = useGame.getState();
      if (state.phase === "charging") state.cancelCharge();
    };

    const onVisibilityChange = () => {
      if (!document.hidden) return;
      const state = useGame.getState();
      if (state.phase === "charging") state.cancelCharge();
    };

    window.addEventListener("pointerdown", onPointerDown, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return null;
}
