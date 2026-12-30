/** AI Worker 客户端：优先后台线程，Worker 不可用（如 node 测试环境）时退回主线程同步计算。 */
import { findBestMove } from "./ai.ts";
import type { AiOptions, AiResult } from "./ai.ts";
import type { Difficulty, Side } from "./types.ts";
import type { AiRequest, AiResponse } from "./ai.worker.ts";

export type AiReply = AiResult & { id: number };

interface Pending {
  id: number;
  args: { board: Int8Array; side: Side; difficulty: Difficulty; options?: AiOptions };
  resolve: (reply: AiReply) => void;
}

class AiClient {
  private worker: Worker | null = null;
  private workerFailed = false;
  private pending: Pending | null = null;
  private currentId = 0;
  private nextId = 1;

  private ensureWorker(): Worker | null {
    if (this.worker || this.workerFailed) return this.worker;
    if (typeof Worker === "undefined") {
      this.workerFailed = true;
      return null;
    }
    try {
      const worker = new Worker(new URL("./ai.worker.ts", import.meta.url), {
        type: "module",
        name: "xiangqi-ai",
      });
      worker.onmessage = (ev: MessageEvent<AiResponse>) => {
        const data = ev.data;
        if (!data || data.id !== this.currentId || !this.pending) return;
        const p = this.pending;
        this.pending = null;
        p.resolve(data);
      };
      worker.onerror = (ev) => {
        console.warn("[xiangqi] AI worker 出错，退回主线程计算", ev.message);
        this.workerFailed = true;
        this.worker?.terminate();
        this.worker = null;
        const p = this.pending;
        this.pending = null;
        if (p && p.id === this.currentId) {
          const { board, side, difficulty, options } = p.args;
          p.resolve({ id: p.id, ...findBestMove(board, side, difficulty, options) });
        }
      };
      this.worker = worker;
      return worker;
    } catch (err) {
      console.warn("[xiangqi] 无法创建 AI worker，退回主线程计算", err);
      this.workerFailed = true;
      return null;
    }
  }

  /** 发起一次思考请求；旧请求会被自动作废（其 Promise 不再 resolve） */
  request(
    board: Int8Array,
    side: Side,
    difficulty: Difficulty,
    options?: AiOptions,
  ): Promise<AiReply> {
    const id = this.nextId++;
    this.currentId = id;
    const boardCopy = board.slice();
    const worker = this.ensureWorker();
    if (!worker) {
      return new Promise((resolve) => {
        globalThis.setTimeout(() => {
          if (this.currentId !== id) return;
          resolve({ id, ...findBestMove(boardCopy, side, difficulty, options) });
        }, 240);
      });
    }
    return new Promise((resolve) => {
      this.pending = { id, args: { board: boardCopy, side, difficulty, options }, resolve };
      const req: AiRequest = { id, board: boardCopy, side, difficulty, seed: options?.seed };
      worker.postMessage(req);
    });
  }

  /** 作废进行中的请求（悔棋 / 暂停 / 返回菜单） */
  cancel(): void {
    this.currentId = 0;
    this.pending = null;
  }
}

export const aiClient = new AiClient();
