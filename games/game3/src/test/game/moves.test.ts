import { describe, it, expect } from "vitest";
import {
  type Board,
  type BoardSpec,
  fromGrid,
  create,
  idx,
  unidx,
  set,
  neighbors6,
  EMPTY,
  SHELL,
} from "../../game/board";
import { mulberry32 } from "../../game/rng";
import { findMatches } from "../../game/match";
import { makeSwap, applySwap, isSwapValid, allMoves, findAnyMove } from "../../game/moves";

const spec = (w: number, h: number, d: number, typeCount = 4): BoardSpec => ({ w, h, d, typeCount });
/** 死局盘：2×3×1，两列各 3 格，任何交换都无法让任一列同色 */
const DEADLOCK = () => fromGrid(spec(2, 3, 1, 2), [0, 0, 0, 1, 1, 1]);
const pairKey = (s: { a: number; b: number }) => `${Math.min(s.a, s.b)},${Math.max(s.a, s.b)}`;

describe("makeSwap", () => {
  it("相邻两格给出轴向与方向", () => {
    const b = fromGrid(spec(3, 3, 3, 4), new Array(27).fill(1));
    expect(makeSwap(b, idx(b, 1, 1, 1), idx(b, 2, 1, 1))).toEqual({ a: idx(b, 1, 1, 1), b: idx(b, 2, 1, 1), axis: "x", dir: 1 });
    expect(makeSwap(b, idx(b, 1, 1, 1), idx(b, 1, 0, 1))!.dir).toBe(-1);
    expect(makeSwap(b, idx(b, 1, 1, 1), idx(b, 1, 1, 2))!.axis).toBe("z");
  });

  it("非六邻接、同格、带壳、空格都返回 null", () => {
    const b = fromGrid(spec(5, 5, 5, 4), new Array(125).fill(1));
    const c = idx(b, 2, 2, 2);
    expect(makeSwap(b, c, idx(b, 3, 3, 2))).toBeNull(); // 对角
    expect(makeSwap(b, c, idx(b, 0, 2, 2))).toBeNull(); // 同轴但跨了两格
    expect(makeSwap(b, c, c)).toBeNull(); // 同格
    b.shell[idx(b, 3, 2, 2)] = SHELL;
    expect(makeSwap(b, c, idx(b, 3, 2, 2))).toBeNull();
    b.shell[idx(b, 3, 2, 2)] = 0;
    b.types[idx(b, 2, 3, 2)] = EMPTY;
    expect(makeSwap(b, c, idx(b, 2, 3, 2))).toBeNull();
  });
});

describe("applySwap", () => {
  it("交换 types/shell/special 三张表且不改原盘", () => {
    const b = fromGrid(spec(2, 1, 1, 4), [1, 2]);
    b.special[0] = 3;
    const s = makeSwap(b, 0, 1)!;
    const out = applySwap(b, s);
    expect([...out.types]).toEqual([2, 1]);
    expect(out.special[1]).toBe(3);
    expect([...b.types]).toEqual([1, 2]);
    expect(b.special[0]).toBe(3);
  });
});

describe("isSwapValid", () => {
  it("换一下就能成线 → true", () => {
    //      1 1 2
    //      3 2 1     ← 交换 (2,0) 与 (2,1) 让首行变成 1 1 1
    const b = fromGrid(spec(3, 2, 1, 4), [1, 1, 2, 3, 2, 1]);
    expect(findMatches(b)).toEqual([]);
    expect(isSwapValid(b, makeSwap(b, idx(b, 2, 0, 0), idx(b, 2, 1, 0))!)).toBe(true);
  });

  it("换了不成线 → false", () => {
    const b = fromGrid(spec(3, 2, 1, 4), [1, 1, 2, 3, 2, 1]);
    expect(isSwapValid(b, makeSwap(b, idx(b, 0, 0, 0), idx(b, 0, 1, 0))!)).toBe(false);
  });
});

describe("allMoves", () => {
  it("与暴力枚举结果一致（200 个随机盘）", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const s = spec(4, 4, 2, 4);
      const b = create(s);
      for (let i = 0; i < b.types.length; i++) b.types[i] = rng.int(4);
      const brute = new Set<string>();
      for (let i = 0; i < b.types.length; i++) {
        for (const j of neighbors6(b, i)) {
          const swapped = fromGrid(s, [...b.types]);
          [swapped.types[i], swapped.types[j]] = [swapped.types[j], swapped.types[i]];
          if (findMatches(swapped).length > 0) brute.add(`${Math.min(i, j)},${Math.max(i, j)}`);
        }
      }
      const mine = new Set(allMoves(b).map(pairKey));
      expect([...mine].sort()).toEqual([...brute].sort());
    }
  });

  it("无重复对", () => {
    const b = fromGrid(spec(4, 4, 4, 3), Array.from({ length: 64 }, (_, i) => i % 3));
    const keys = allMoves(b).map(pairKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("死局盘没有合法步", () => {
    expect(allMoves(DEADLOCK())).toEqual([]);
    expect(findAnyMove(DEADLOCK())).toBeNull();
  });
});

describe("findAnyMove", () => {
  /** 5×5×3，底纹 (x+2y+3z)%4 三轴都无 3 连；再埋一处「换一下就成线」 */
  const planted = (): Board => {
    const b = create(spec(5, 5, 3, 4));
    for (let z = 0; z < 3; z++)
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 5; x++) b.types[idx(b, x, y, z)] = (x + 2 * y + 3 * z) % 4;
    set(b, 0, 0, 0, 1);
    set(b, 1, 0, 0, 1);
    set(b, 2, 0, 0, 3); // ← 与 (2,1,0) 的 1 交换即成 1 1 1
    set(b, 2, 1, 0, 1);
    expect(findMatches(b)).toEqual([]); // 埋点没顺手造出现成线
    return b;
  };

  it("返回的 lines 就是交换后的成线结果", () => {
    const b = planted();
    const found = findAnyMove(b);
    expect(found).not.toBeNull();
    expect(found!.lines).toEqual(findMatches(applySwap(b, found!.swap)));
    expect(found!.lines.length).toBeGreaterThan(0);
  });

  it("每个返回的 swap 都是六邻接", () => {
    const b = planted();
    const f = findAnyMove(b)!;
    const [ax, ay, az] = unidx(b, f.swap.a);
    const [bx, by, bz] = unidx(b, f.swap.b);
    const dist = Math.abs(ax - bx) + Math.abs(ay - by) + Math.abs(az - bz);
    expect(dist).toBe(1);
  });
});
