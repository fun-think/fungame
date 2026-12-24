import { createGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";

/**
 * 斗地主 3D：对弈类游戏（不计分）。状态由 DdzGame 引擎驱动，
 * 由 App.tsx 在每次事件刷新后调用 syncPoker 转发状态。
 */
export const bridge = createGameBridge("poker");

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
      bridge.reportGameOver({ score: 0, extra });
    }
  } else {
    overReported = false;
  }
}