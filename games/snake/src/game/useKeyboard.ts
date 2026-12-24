import { useEffect } from "react";
import { type Cell } from "./constants";
import { useGame } from "./store";

/** 相机位于 +z 一侧,因此屏幕上方向对应 -z */
const DIRS: Record<string, Cell> = {
  ArrowUp: { x: 0, z: -1 },
  KeyW: { x: 0, z: -1 },
  ArrowDown: { x: 0, z: 1 },
  KeyS: { x: 0, z: 1 },
  ArrowLeft: { x: -1, z: 0 },
  KeyA: { x: -1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
  KeyD: { x: 1, z: 0 },
};

export function useKeyboard(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const game = useGame.getState();
      const dir = DIRS[e.code];

      if (dir) {
        e.preventDefault();
        if (game.status === "ready") game.start();
        useGame.getState().turn(dir);
        return;
      }
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (game.status === "ready" || game.status === "over") game.start();
        else game.togglePause();
        return;
      }
      if (e.code === "KeyP" || e.code === "Escape") {
        e.preventDefault();
        game.togglePause();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
