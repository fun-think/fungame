import { describe, expect, it } from "vitest";
import { findBestMove } from "../game/ai.ts";
import { applyMove, createInitialBoard, getStatus, legalMoves } from "../game/engine.ts";
import { BLACK, CHARIOT, KING, RED, SQUARES, sq } from "../game/types.ts";

function emptyBoard(): Int8Array {
  return new Int8Array(SQUARES);
}

function put(board: Int8Array, x: number, y: number, piece: number): Int8Array {
  board[sq(x, y)] = piece;
  return board;
}

describe("AI 着法合法性", () => {
  it("三档难度在初始局面都返回合法着法", () => {
    for (const diff of ["easy", "normal", "hard"] as const) {
      const b = createInitialBoard();
      const legal = legalMoves(b, RED);
      for (const seed of [1, 2, 3]) {
        const res = findBestMove(b, RED, diff, { seed, timeMs: diff === "hard" ? 900 : undefined });
        expect(res.move).not.toBeNull();
        expect(
          legal.some((m) => m.from === res.move!.from && m.to === res.move!.to),
          `${diff} seed ${seed}`,
        ).toBe(true);
      }
    }
  });

  it("无合法着法时返回 null", () => {
    const m = emptyBoard();
    put(m, 4, 0, KING);
    put(m, 3, 1, -CHARIOT);
    put(m, 4, 1, -CHARIOT); // 将
    put(m, 5, 1, -CHARIOT);
    put(m, 0, 9, -KING);
    // 红帅 (4,0) 被 (4,1) 车将：吃 (4,1) 仍被两侧横车攻击；平 (3,0)/(5,0) 被竖车攻击；无其他子。
    expect(findBestMove(m, RED, "normal", { seed: 1 }).move).toBeNull();
  });
});

describe("AI 战术", () => {
  it("能发现一步杀（双车错：底车护住沉底车）", () => {
    const b = emptyBoard();
    put(b, 5, 0, KING);
    put(b, 0, 8, CHARIOT);
    put(b, 8, 5, CHARIOT);
    put(b, 4, 9, -KING);
    put(b, 3, 9, -3); // 黑象堵住九宫两侧
    put(b, 5, 9, -3);
    const res = findBestMove(b, RED, "normal", { seed: 7, timeMs: 1200 });
    expect(res.move).not.toBeNull();
    expect(res.move!.from).toBe(sq(8, 5));
    expect(res.move!.to).toBe(sq(4, 5));
    expect(res.score).toBeGreaterThan(90000);
  });

  it("能吃掉无保护的车", () => {
    const b = emptyBoard();
    put(b, 5, 0, KING);
    put(b, 0, 5, CHARIOT);
    put(b, 0, 9, -CHARIOT);
    put(b, 3, 9, -KING);
    const res = findBestMove(b, RED, "normal", { seed: 3, timeMs: 1200 });
    expect(res.move).not.toBeNull();
    expect(res.move!.from).toBe(sq(0, 5));
    expect(res.move!.to).toBe(sq(0, 9));
  });

  it("黑方同样会吃掉白送的红车", () => {
    const c = emptyBoard();
    put(c, 3, 9, -KING);
    put(c, 8, 4, -CHARIOT);
    put(c, 8, 0, CHARIOT);
    put(c, 4, 0, KING);
    const res = findBestMove(c, BLACK, "normal", { seed: 5, timeMs: 1200 });
    expect(res.move).not.toBeNull();
    expect(res.move!.from).toBe(sq(8, 4));
    expect(res.move!.to).toBe(sq(8, 0));
  });
});

describe("AI 自对弈", () => {
  it("红黑双方各走 20 步均合法（normal，60ms/步）", () => {
    let board = createInitialBoard();
    let turn: 1 | -1 = RED;
    let plies = 0;
    for (let i = 0; i < 40; i++) {
      const status = getStatus(board, turn);
      if (status.over) break;
      const res = findBestMove(board, turn, "normal", { timeMs: 60, seed: 100 + i });
      expect(res.move).not.toBeNull();
      expect(
        status.moves.some((m) => m.from === res.move!.from && m.to === res.move!.to),
        `ply ${i}`,
      ).toBe(true);
      board = applyMove(board, res.move!);
      turn = turn === RED ? BLACK : RED;
      plies++;
    }
    const end = getStatus(board, turn);
    console.log(`[ai] self-play ${plies} plies, terminal=${end.over}, inCheck=${end.inCheck}`);
    expect(plies).toBeGreaterThan(10);
  });
});

describe("AI 性能预算", () => {
  it("normal/hard 在时间上限附近返回，hard 达到至少 3 层", () => {
    const b = createInitialBoard();
    const t0 = Date.now();
    const normal = findBestMove(b, RED, "normal", { seed: 11 });
    const normalMs = Date.now() - t0;
    expect(normal.depth).toBeGreaterThanOrEqual(2);
    expect(normalMs).toBeLessThan(2500);

    const t1 = Date.now();
    const hard = findBestMove(b, RED, "hard", { seed: 11 });
    const hardMs = Date.now() - t1;
    expect(hard.depth).toBeGreaterThanOrEqual(3);
    expect(hardMs).toBeLessThan(3500);
    // 在测试输出里留一行可观测数据
    console.log(
      `[ai] normal depth=${normal.depth} nodes=${normal.nodes} ms=${normal.ms} | hard depth=${hard.depth} nodes=${hard.nodes} ms=${hard.ms}`,
    );
  });
});
