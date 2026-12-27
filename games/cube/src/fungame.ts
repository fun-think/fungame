import { createGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";

/**
 * CUBEFALL · 3D 魔方：游戏状态在 App.tsx 的局部 state 中，
 * 这里用低层 bridge 暴露同步函数，由 App 在状态变化时调用。
 */
export const bridge = createGameBridge("cube");
// 通知宿主已就绪（否则大厅会一直停留在加载遮罩）
bridge.ready();

type CubePhase = "idle" | "playing" | "solved";

let lastState: PlayState | null = null;
let lastPhase: CubePhase | null = null;
let restartHandler: (() => void) | null = null;

export function syncCube(phase: CubePhase, timeMs: number, extra: Record<string, number> = {}): void {
  const state: PlayState = phase === "idle" ? "menu" : phase === "playing" ? "playing" : "over";
  if (state !== lastState) {
    lastState = state;
    bridge.setState(state);
  }
  if (phase === "solved" && lastPhase !== "solved") {
    const score = Math.round(timeMs);
    bridge.reportScore(score, undefined, extra);
    bridge.reportGameOver({ score, extra });
  }
  lastPhase = phase;
}

export function setCubeRestartHandler(handler: (() => void) | null): void {
  restartHandler = handler;
}

bridge.onCommand((command) => {
  if (command.type === "restart") restartHandler?.();
});