import { useEffect } from "react";
import { engine } from "./engine.ts";
import { useGameStore } from "./store.ts";

const SWIPE_THRESHOLD = 24;

export function useControls() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const state = useGameStore.getState();

      if (event.code === "Space" || event.code === "Enter") {
        event.preventDefault();
        if (state.status === "menu" || state.status === "over") {
          state.start();
        } else {
          engine.action("jump");
        }
        return;
      }

      if (state.status !== "playing") return;

      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        event.preventDefault();
        engine.action("left");
      } else if (event.code === "ArrowRight" || event.code === "KeyD") {
        event.preventDefault();
        engine.action("right");
      } else if (event.code === "ArrowUp" || event.code === "KeyW") {
        event.preventDefault();
        engine.action("jump");
      } else if (event.code === "ArrowDown" || event.code === "KeyS") {
        event.preventDefault();
        engine.action("roll");
      }
    };

    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onPointerDown = (event: PointerEvent) => {
      tracking = true;
      startX = event.clientX;
      startY = event.clientY;
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!tracking) return;
      tracking = false;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.hypot(dx, dy) < SWIPE_THRESHOLD) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        engine.action(dx > 0 ? "right" : "left");
      } else {
        engine.action(dy > 0 ? "roll" : "jump");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);
}
