import { describe, it, expect } from "vitest";
import {
  type Board,
  LINE_NONE,
  LINE_X,
  LINE_Y,
  LINE_Z,
  create,
  fromGrid,
  idx,
  unidx,
} from "../../game/board";
import { type ClearLayer } from "../../game/resolve";
import { type MatchLine } from "../../game/match";
import { specialAxis, maybeSpawnSpecial, lineClearCells } from "../../game/special";

const dummyBoard = (): Board => create({ w: 1, h: 1, d: 1, typeCount: 1 });
const mkLine = (axis: "x" | "y" | "z", cells: number[], type = 1): MatchLine => ({
  axis,
  lineIndex: 0,
  cells,
  type,
  length: cells.length,
});
const layerOf = (lines: MatchLine[]): ClearLayer => ({
  chain: 1,
  lines,
  cleared: lines.flatMap((l) => l.cells),
  clearedTypes: lines.flatMap((l) => l.cells.map(() => l.type)),
  brokenShells: [],
  spawns: [],
  boardAfter: dummyBoard(),
});

describe("specialAxis", () => {
  it("1/2/3 映射到 x/y/z，其余为 null", () => {
    expect(specialAxis(LINE_X)).toBe("x");
    expect(specialAxis(LINE_Y)).toBe("y");
    expect(specialAxis(LINE_Z)).toBe("z");
    for (const bad of [LINE_NONE, 4, -1, 255]) expect(specialAxis(bad)).toBeNull();
  });
});

describe("maybeSpawnSpecial", () => {
  const b5 = (): Board => fromGrid({ w: 5, h: 1, d: 1, typeCount: 4 }, [1, 1, 1, 1, 0]);

  it("4 连且 swapCell 在其上 → 该格写入这条线的轴向", () => {
    const b = b5();
    const out = maybeSpawnSpecial(b, layerOf([mkLine("x", [0, 1, 2, 3])]), 2);
    expect(out.special[2]).toBe(LINE_X);
    expect(b.special[2]).toBe(LINE_NONE); // 不改原盘
  });

  it("只有 3 连的层 → 棋盘等价不变", () => {
    const b = fromGrid({ w: 4, h: 1, d: 1, typeCount: 4 }, [1, 1, 1, 0]);
    const out = maybeSpawnSpecial(b, layerOf([mkLine("x", [0, 1, 2])]), 1);
    expect([...out.types]).toEqual([...b.types]);
    expect([...out.special]).toEqual([...b.special]);
  });

  it("多条 4 连时只在 swapCell 上生成一个", () => {
    const b = fromGrid({ w: 4, h: 4, d: 1, typeCount: 4 }, new Array(16).fill(1));
    const layer = layerOf([mkLine("x", [0, 1, 2, 3]), mkLine("y", [0, 4, 8, 12])]);
    const out = maybeSpawnSpecial(b, layer, 1);
    const marked: number[] = [];
    for (let i = 0; i < out.special.length; i++) if (out.special[i] !== LINE_NONE) marked.push(i);
    expect(marked).toEqual([1]);
    expect(out.special[1]).toBe(LINE_X);
  });

  it("swapCell 不在任何 4 连上 → 不生成", () => {
    const b = b5();
    const out = maybeSpawnSpecial(b, layerOf([mkLine("x", [0, 1, 2, 3])]), 4);
    expect([...out.special]).toEqual([LINE_NONE, LINE_NONE, LINE_NONE, LINE_NONE, LINE_NONE]);
  });
});

describe("lineClearCells", () => {
  const board = (): Board => {
    const b = create({ w: 5, h: 5, d: 5, typeCount: 4 });
    for (let i = 0; i < b.types.length; i++) b.types[i] = i % 4;
    return b;
  };

  const along = (axis: "x" | "y" | "z"): number[] => {
    const b = board();
    const c = idx(b, 2, 2, 2);
    b.special[c] = axis === "x" ? LINE_X : axis === "y" ? LINE_Y : LINE_Z;
    return lineClearCells(b, c);
  };

  it("LINE_X 清整行", () => {
    const b = board();
    const cells = along("x");
    expect(cells).toEqual([0, 1, 2, 3, 4].map((x) => idx(b, x, 2, 2)));
    expect(cells).toContain(idx(b, 2, 2, 2));
    expect([...cells].sort((p, q) => p - q)).toEqual(cells);
  });

  it("LINE_Y 清整列、LINE_Z 清整深道", () => {
    const b = board();
    expect(along("y")).toEqual([0, 1, 2, 3, 4].map((y) => idx(b, 2, y, 2)));
    expect(along("z")).toEqual([0, 1, 2, 3, 4].map((z) => idx(b, 2, 2, z)));
  });

  it("普通格返回空数组", () => {
    const b = board();
    expect(lineClearCells(b, idx(b, 2, 2, 2))).toEqual([]);
  });

  it("挡在直线上的封锁壳也在清除范围内", () => {
    const b = board();
    const c = idx(b, 2, 2, 2);
    b.special[c] = LINE_X;
    b.shell[idx(b, 4, 2, 2)] = 1;
    expect(lineClearCells(b, c)).toContain(idx(b, 4, 2, 2));
  });

  it("角落格的直线只有它自己那一维的长度", () => {
    const b = create({ w: 3, h: 2, d: 4, typeCount: 2 });
    for (let i = 0; i < b.types.length; i++) b.types[i] = 0;
    const c = idx(b, 0, 0, 0);
    b.special[c] = LINE_Z;
    const cells = lineClearCells(b, c);
    expect(cells.length).toBe(4);
    expect(cells.every((i) => unidx(b, i)[0] === 0 && unidx(b, i)[1] === 0)).toBe(true);
  });
});
