import { describe, it, expect, vi } from "vitest";
import { type Board, create, idx } from "../../game/board";
import { mulberry32 } from "../../game/rng";
import { resolveBoard } from "../../game/resolve";

/** 脚本化 refill：第 1 次 refill 填成一条线（制造第二层连锁），之后填互不相同的类型（确保收敛） */
const script = vi.hoisted(() => ({ calls: 0 }));

vi.mock("../../game/refill", async () => {
  const board = await import("../../game/board");
  return {
    refillFromTop: (b: Board) => {
      const out = board.clone(b);
      const spawns: { cell: number; spawnY: number; type: number }[] = [];
      script.calls++;
      let k = 0;
      for (let i = 0; i < out.types.length; i++) {
        if (out.types[i] !== board.EMPTY) continue;
        const type = script.calls === 1 ? 1 : 7 + (k % 3);
        out.types[i] = type;
        spawns.push({ cell: i, spawnY: b.h + k, type });
        k++;
      }
      return { board: out, spawns };
    },
  };
});

describe("resolveBoard 连锁", () => {
  it("塌落补块又成线 → 两层，chain 递增", () => {
    const b = create({ w: 3, h: 2, d: 1, typeCount: 8 });
    for (let x = 0; x < 3; x++) b.types[idx(b, x, 1, 0)] = 3; // y=1 行的现成线
    b.types[idx(b, 0, 0, 0)] = 5;
    b.types[idx(b, 1, 0, 0)] = 6;
    b.types[idx(b, 2, 0, 0)] = 5;
    script.calls = 0;

    const res = resolveBoard(b, mulberry32(1));
    expect(res.layers.map((l) => l.chain)).toEqual([1, 2]);
    expect(res.totalCleared).toBe(6);
    expect(res.layers[1].cleared.length).toBe(3);
    expect(res.board).toBe(res.layers[1].boardAfter);
  });
});
