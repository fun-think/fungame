import { describe, it, expect } from "vitest";
import { type Board, EMPTY, LINE_NONE } from "../../game/board";
import { mulberry32 } from "../../game/rng";
import { findMatches } from "../../game/match";
import { findAnyMove } from "../../game/moves";
import { LEVELS } from "../../game/levels";
import { createBoard } from "../../game/create";

const shellCells = (b: Board) => {
  const out: number[] = [];
  for (let i = 0; i < b.shell.length; i++) if (b.shell[i] === 1) out.push(i);
  return out.sort((p, q) => p - q);
};

describe("createBoard 初始盘", () => {
  for (const level of LEVELS) {
    it(`第 ${level.id} 关：50 个种子都无现成线、有解、壳位正确`, () => {
      const want = new Set(level.shells ?? []);
      for (let seed = 0; seed < 50; seed++) {
        const b = createBoard(level, mulberry32(seed));
        expect([...b.types]).not.toContain(EMPTY);
        expect(findMatches(b)).toEqual([]);
        expect(findAnyMove(b)).not.toBeNull();
        expect(shellCells(b)).toEqual([...want].sort((p, q) => p - q));
        for (let i = 0; i < b.types.length; i++) {
          expect(b.types[i]).toBeGreaterThanOrEqual(0);
          expect(b.types[i]).toBeLessThan(level.typeCount);
          if (!want.has(i)) expect(b.special[i]).toBe(LINE_NONE);
        }
      }
    }, 30_000);
  }

  it("同种子两次结果逐元素相等", () => {
    for (const level of LEVELS) {
      const a = createBoard(level, mulberry32(8));
      const b = createBoard(level, mulberry32(8));
      expect([...a.types]).toEqual([...b.types]);
    }
  });

  it("不同种子大概率不同", () => {
    const level = LEVELS[5];
    let diff = 0;
    for (let s = 0; s < 100; s++) {
      const a = createBoard(level, mulberry32(s));
      const b = createBoard(level, mulberry32(s + 1000));
      if ([...a.types].join(",") !== [...b.types].join(",")) diff++;
    }
    expect(diff).toBeGreaterThanOrEqual(90);
  });
});
