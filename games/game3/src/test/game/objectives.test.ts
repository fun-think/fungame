import { describe, it, expect } from "vitest";
import { create } from "../../game/board";
import { type ClearLayer } from "../../game/resolve";
import { type MatchLine } from "../../game/match";
import { type Objective } from "../../game/levels";
import { lineScore } from "../../game/score";
import {
  type RunTally,
  emptyTally,
  tallyFrom,
  progressOf,
  targetsMet,
  starsOf,
} from "../../game/objectives";

const dummy = create({ w: 1, h: 1, d: 1, typeCount: 1 });
const line = (length: number, type: number): MatchLine => ({
  axis: "x",
  lineIndex: 0,
  cells: [],
  type,
  length,
});
const layer = (
  cleared: number[],
  clearedTypes: number[],
  extra: Partial<ClearLayer> = {},
): ClearLayer => ({
  chain: 1,
  lines: [],
  cleared,
  clearedTypes,
  brokenShells: [],
  spawns: [],
  boardAfter: dummy,
  ...extra,
});

describe("emptyTally", () => {
  it("按种类数建计数器，其余归零", () => {
    expect(emptyTally(4)).toEqual({ clearedByType: [0, 0, 0, 0], clearedAny: 0, brokenShells: 0, score: 0 });
  });
});

describe("tallyFrom", () => {
  it("跨层累加：消除数、按颜色数、破壳数、分数", () => {
    const layers = [
      layer([0, 1, 2], [0, 0, 1], { lines: [line(3, 0), line(3, 1)], brokenShells: [7] }),
      layer([3, 4], [2, 2], { chain: 2, lines: [line(3, 2)] }),
    ];
    const t = tallyFrom(layers, emptyTally(4), 1);
    expect(t.clearedAny).toBe(5);
    expect(t.clearedByType).toEqual([2, 1, 2, 0]);
    expect(t.brokenShells).toBe(1);
    expect(t.score).toBe(
      lineScore(3, 1, 1) + lineScore(3, 1, 1) + lineScore(3, 2, 1),
    );
  });

  it("不修改传入的 tally", () => {
    const base = emptyTally(3);
    tallyFrom([layer([0], [0])], base, 1);
    expect(base).toEqual(emptyTally(3));
  });

  it("同一层内两线共用的格只计一次（cleared 已由 resolve 去重）", () => {
    const t = tallyFrom([layer([1, 3, 4, 5, 7], [5, 5, 5, 5, 5], { lines: [line(3, 5), line(3, 5)] })], emptyTally(6), 1);
    expect(t.clearedAny).toBe(5);
    expect(t.clearedByType[5]).toBe(5);
  });
});

describe("progressOf", () => {
  const t = (over: Partial<RunTally>): RunTally => ({ ...emptyTally(4), ...over });

  it("clearAny / clearType / shells / score 的未达、半达与夹紧", () => {
    expect(progressOf({ kind: "clearAny", n: 20 }, t({ clearedAny: 0 }))).toBe(0);
    expect(progressOf({ kind: "clearAny", n: 20 }, t({ clearedAny: 10 }))).toBe(0.5);
    expect(progressOf({ kind: "clearAny", n: 20 }, t({ clearedAny: 999 }))).toBe(1);
    expect(progressOf({ kind: "clearType", type: 2, n: 10 }, t({ clearedByType: [0, 0, 5, 0] }))).toBe(0.5);
    expect(progressOf({ kind: "shells", n: 8 }, t({ brokenShells: 4 }))).toBe(0.5);
    expect(progressOf({ kind: "score", n: 1000 }, t({ score: 250 }))).toBe(0.25);
  });

  it("clearEach 取最慢那一型", () => {
    const obj: Objective = { kind: "clearEach", types: [0, 1, 2], n: 20 };
    expect(progressOf(obj, t({ clearedByType: [20, 20, 10] }))).toBe(0.5);
    expect(progressOf(obj, t({ clearedByType: [20, 20, 20] }))).toBe(1);
  });
});

describe("targetsMet", () => {
  const done = { clearedByType: [30, 30, 0, 0], clearedAny: 60, brokenShells: 6, score: 9999 };
  it("全部达成才为 true", () => {
    const objs: Objective[] = [
      { kind: "clearType", type: 0, n: 30 },
      { kind: "shells", n: 6 },
    ];
    expect(targetsMet(objs, { ...emptyTally(4), ...done })).toBe(true);
    expect(targetsMet([...objs, { kind: "clearEach", types: [0, 1, 2], n: 20 }], { ...emptyTally(4), ...done })).toBe(false);
  });
});

describe("starsOf", () => {
  it("未达成 0 星", () => {
    expect(starsOf(false, 20, 20, 99999, 1)).toBe(0);
  });
  it("达成 1 星；剩余步数刚好够 2 星门槛", () => {
    expect(starsOf(true, 4, 20, 0, 9999)).toBe(1);
    expect(starsOf(true, 5, 20, 0, 9999)).toBe(2); // ceil(20*0.25) = 5
  });
  it("分数恰好等于门标算达成 3 星，少 1 分留在 2 星", () => {
    expect(starsOf(true, 10, 20, 6500, 6500)).toBe(3);
    expect(starsOf(true, 10, 20, 6499, 6500)).toBe(2);
  });
  it("分数门标达成即 3 星，即使剩余步数不足 2 星门槛", () => {
    expect(starsOf(true, 0, 20, 7000, 6500)).toBe(3);
  });
});
