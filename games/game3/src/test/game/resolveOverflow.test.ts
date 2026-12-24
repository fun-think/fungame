import { describe, it, expect, vi } from "vitest";
import { type Board, create } from "../../game/board";
import { mulberry32 } from "../../game/rng";
import { resolveBoard } from "../../game/resolve";

/** 永远把空洞填成同一种类型 → 连锁永不收敛，用来验证 MAX_CHAIN 守卫 */
vi.mock("../../game/refill", async () => {
  const board = await import("../../game/board");
  return {
    refillFromTop: (b: Board) => {
      const out = board.clone(b);
      for (let i = 0; i < out.types.length; i++) {
        if (out.types[i] === board.EMPTY) out.types[i] = 0;
      }
      return { board: out, spawns: [] };
    },
  };
});

describe("resolveBoard 守卫", () => {
  it("连锁超过 MAX_CHAIN 抛错而非死循环", () => {
    const b = create({ w: 3, h: 1, d: 1, typeCount: 8 });
    b.types.set([1, 1, 1]);
    expect(() => resolveBoard(b, mulberry32(1))).toThrow(/chain overflow/);
  });
});
