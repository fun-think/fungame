/// <reference lib="webworker" />
/** AI Web Worker：把搜索放到后台线程，避免「国手」难度思考时卡住动画与点击。 */
import { findBestMove } from "./ai.ts";
import type { AiOptions, AiResult } from "./ai.ts";
import type { Difficulty, Side } from "./types.ts";

export interface AiRequest {
  id: number;
  board: Int8Array;
  side: Side;
  difficulty: Difficulty;
  seed?: number;
}

export interface AiResponse extends AiResult {
  id: number;
  fallback?: boolean;
}

const scope = self as unknown as {
  onmessage: ((ev: MessageEvent<AiRequest>) => void) | null;
  postMessage(message: AiResponse): void;
};

scope.onmessage = (ev: MessageEvent<AiRequest>) => {
  const { id, board, side, difficulty, seed } = ev.data;
  const options: AiOptions = seed === undefined ? {} : { seed };
  const res = findBestMove(board, side, difficulty, options);
  scope.postMessage({ id, ...res });
};
