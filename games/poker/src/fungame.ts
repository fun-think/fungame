import { createGameBridge, type PlayState } from "@fungame/game-sdk";

/**
 * 斗地主 3D：对弈类游戏（不计分）。状态由 DdzGame 引擎驱动，
 * 由 App.tsx 在每次事件刷新后调用 syncPoker 转发状态。
 */
export const bridge = createGameBridge("poker");
// 通知宿主已就绪（否则大厅会一直停留在加载遮罩）
bridge.ready();

let lastState: PlayState | null = null;
let overReported = false;

export function syncPoker(phase: string, extra: Record<string, number> = {}): void {
  const state: PlayState = phase === "idle" ? "menu" : phase === "over" ? "over" : "playing";
  if (state !== lastState) {
    lastState = state;
    bridge.setState(state);
  }
  if (state === "over") {
    if (!overReported) {
      overReported = true;
      bridge.reportGameOver({ score: 0, isRecord: false, extra });
    }
  } else {
    overReported = false;
  }
}
