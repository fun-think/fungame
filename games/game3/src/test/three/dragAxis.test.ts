import { describe, it, expect } from "vitest";
import { SHELL, type Board, create, set } from "../../game/board";
import { findMatches } from "../../game/match";
import { isSwapValid, makeSwap } from "../../game/moves";
import { swapCandidates } from "../../three/pickerLogic";
import type { Cand } from "../../three/dragAxis";
import {
  gatePointer,
  ndcToCssPx,
  pickSwapAxis,
  MIN_DRAG_PX,
  MIN_ALIGN,
  DEGENERATE_PX,
} from "../../three/dragAxis";

const O = { sx: 400, sy: 300 };
const right = { cell: 11, sx: 440, sy: 300 };
const up = { cell: 12, sx: 400, sy: 260 }; // 屏幕向上 = sy 减小
const back = { cell: 13, sx: 400, sy: 300 }; // 正沿视线方向：投影与原点重合 → 退化

describe("阈值常量", () => {
  it("与 spec 一致", () => {
    expect(MIN_DRAG_PX).toBe(14);
    expect(MIN_ALIGN).toBe(0.55);
    expect(DEGENERATE_PX).toBe(2);
  });
});

describe("pickSwapAxis 屏幕空间六向判定", () => {
  it("拖向哪边就选哪边；反向拖拽不选中任何候选", () => {
    expect(pickSwapAxis(O, [right, up], { dx: 30, dy: 0 })).toBe(11);
    expect(pickSwapAxis(O, [right, up], { dx: 0, dy: -30 })).toBe(12);
    expect(pickSwapAxis(O, [right], { dx: -30, dy: 0 })).toBeNull();
  });

  it("位移不足 14px 不触发", () => {
    expect(pickSwapAxis(O, [right], { dx: 13, dy: 0 })).toBeNull();
    expect(pickSwapAxis(O, [right], { dx: 14, dy: 0 })).toBe(11);
  });

  it("对角拖拽取更对齐的一边", () => {
    expect(pickSwapAxis(O, [right, up], { dx: 20, dy: -8 })).toBe(11);
    expect(pickSwapAxis(O, [right, up], { dx: 8, dy: -20 })).toBe(12);
  });

  it("没有候选时返回 null", () => {
    expect(pickSwapAxis(O, [], { dx: 40, dy: 0 })).toBeNull();
    expect(pickSwapAxis(O, [], { dx: 0, dy: 0 })).toBeNull(); // 没有候选且没过阈值，同样别抛
  });

  it("视线方向退化的候选被排除，且结果确定（Review Focus #1）", () => {
    expect(pickSwapAxis(O, [back], { dx: 40, dy: 3 })).toBeNull();
    for (let k = 0; k < 3; k++) {
      expect(pickSwapAxis(O, [back, right], { dx: 40, dy: 3 })).toBe(11);
    }
  });

  it("投影只差 1px 量级的退化候选不得靠方向噪声胜出（Review Focus #1）", () => {
    // wobble 与拖拽方向 (40,-30) 完全同向（对齐分 1.0），但屏幕投影离原点只有 1.5px。
    // 没有退化阈值它会盖掉真正分得清的 right（对齐分 0.8）—— 这才是视线退化的真实风险。
    const wobble = { cell: 13, sx: 401.2, sy: 299.1 };
    expect(pickSwapAxis(O, [wobble, right], { dx: 40, dy: -30 })).toBe(11);
    expect(pickSwapAxis(O, [right, wobble], { dx: 40, dy: -30 })).toBe(11); // 与候选顺序无关
    expect(pickSwapAxis(O, [wobble], { dx: 40, dy: -30 })).toBeNull();
  });

  it("退化阈值是 2 CSS 像素，判据不含 DPI", () => {
    expect(pickSwapAxis(O, [{ cell: 13, sx: 401.99, sy: 300 }], { dx: 40, dy: -30 })).toBeNull();
    expect(pickSwapAxis(O, [{ cell: 13, sx: 402, sy: 300 }], { dx: 40, dy: -30 })).toBe(13);
  });

  it("投影坏掉（非有限值）的候选不参与判定", () => {
    const broken = { cell: 99, sx: Number.POSITIVE_INFINITY, sy: 300 };
    expect(pickSwapAxis(O, [broken, right], { dx: 40, dy: 0 })).toBe(11);
    expect(pickSwapAxis(O, [broken], { dx: 40, dy: 0 })).toBeNull();
  });

  it("窗口尺寸与宽高比变化后判定不变（Review Focus #2）", () => {
    const at = (vw: number, vh: number) => {
      const o = ndcToCssPx({ x: 0, y: 0 }, vw, vh);
      const A = ndcToCssPx({ x: 0.1, y: 0.06 }, vw, vh);
      const B = ndcToCssPx({ x: 0.0, y: -0.08 }, vw, vh);
      return pickSwapAxis(
        o,
        [
          { cell: 1, sx: A.sx, sy: A.sy },
          { cell: 2, sx: B.sx, sy: B.sy },
        ],
        { dx: A.sx - o.sx, dy: A.sy - o.sy },
      );
    };
    expect(at(800, 600)).toBe(1);
    expect(at(1600, 900)).toBe(1);
    expect(at(1200, 1600)).toBe(1); // 竖屏、宽高比反转
    expect(ndcToCssPx({ x: 0, y: 0 }, 800, 600)).toEqual({ sx: 400, sy: 300 });
    expect(ndcToCssPx({ x: 1, y: 1 }, 800, 600)).toEqual({ sx: 800, sy: 0 }); // y 向下
  });

  it("完全重合的两个候选按 cell 索引小者胜出（确定性平局）", () => {
    const dup = [
      { cell: 21, sx: 440, sy: 300 },
      { cell: 20, sx: 440, sy: 300 },
    ];
    expect(pickSwapAxis(O, dup, { dx: 30, dy: 0 })).toBe(20);
    expect(pickSwapAxis(O, dup.slice().reverse(), { dx: 30, dy: 0 })).toBe(20);
  });

  it("3 个近似平局的候选：六种顺序都给同一个胜者（Review Focus #1）", () => {
    // 离选中格投影 100px，对齐分 = 1 - drop：相邻两步差 8e-10 < TIE_EPS，首尾跨 1.6e-9 > TIE_EPS。
    // 单遍实现选中平局时会把基线分下调成自己的分，链式走下来基线被拖下去，结果重新依赖顺序。
    const at = (cell: number, drop: number) => {
      const vx = 100 * (1 - drop);
      return { cell, sx: 400 + vx, sy: 300 - Math.sqrt(10000 - vx * vx) };
    };
    const near = [at(30, 0), at(20, 8e-10), at(10, 1.6e-9)];
    const drag = { dx: 40, dy: 0 };
    const orders = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    // 最大值 1（cell 30）与 1 - 8e-10（cell 20）同属一个平局窗口 → 取小 cell 20；
    // 1 - 1.6e-9（cell 10）在窗口之外，不该因为前面有平局就把它拉进来。
    expect(orders.map((p) => pickSwapAxis(O, p.map((i) => near[i]), drag))).toEqual([
      20, 20, 20, 20, 20, 20,
    ]);
  });

  it("对齐门限两侧各钉一个浮点精确的用例（0.55 不只是常量断言）", () => {
    // v = (24, -32) → len 恰为 40，对齐分 24/40 = 0.6 ≥ 0.55 → 选中
    expect(pickSwapAxis(O, [{ cell: 7, sx: 424, sy: 268 }], { dx: 40, dy: 0 })).toBe(7);
    // v = (16, -30) → Math.hypot(16, -30) 恰为 34，对齐分 16/34 ≈ 0.4706 < 0.55 → 不选
    expect(pickSwapAxis(O, [{ cell: 8, sx: 416, sy: 270 }], { dx: 40, dy: 0 })).toBeNull();
  });
});

describe("gatePointer 指针门", () => {
  it("捕获期间的其它手指被忽略（Review Focus #3）", () => {
    expect(gatePointer(null, 1, true)).toBe("capture");
    expect(gatePointer(null, 1, false)).toBe("orbit");
    expect(gatePointer(1, 1, true)).toBe("capture");
    expect(gatePointer(1, 2, true)).toBe("ignore");
    expect(gatePointer(1, 2, false)).toBe("ignore");
  });

  it("已捕获的那根手指拖出宝石后仍归它（不能中途掉给 OrbitControls）", () => {
    expect(gatePointer(1, 1, false)).toBe("capture");
  });

  it("pointerId 0（某些浏览器给鼠标）不算「还没有主人」—— 判据必须是 === null", () => {
    expect(gatePointer(0, 0, false)).toBe("capture"); // 主人拖出宝石仍归它
    expect(gatePointer(0, 1, true)).toBe("ignore"); // 另一根手指不能抢走
  });
});

/* --------------------------------------------------------------------------
 * Task 14 的接线契约：屏幕空间选出来的胜者，喂给规则引擎必须换得动、而且真的成线。
 * 上面那些用例全部只比数字坐标，换错格与否在这里才第一次和 moves.ts 对上话。
 * ------------------------------------------------------------------------ */

const W = 4;
const H = 3;
const D = 3;

/**
 * 4×3×3 的棋盘。`types = (x + 2y + 4z) % 3`：沿任何轴走一格类型都变 → **盘上没有任何现成三连**；
 * 再把 (0,1,1) 与 (3,1,1) 改成 1，于是 y=1,z=1 那条 x 线是 [1,1,2,1]，
 * 交换 (2,1,1)↔(3,1,1) 得到 [1,1,1,2] 是一条**新**成的线。
 * 这条前提是测试的一部分：盘上若本来就有线，`isSwapValid` 对任何交换都为真，断言就成了空断言。
 */
function board433(shelled: readonly number[] = []): Board {
  const b = create({ w: W, h: H, d: D, typeCount: 3 });
  for (let z = 0; z < D; z++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) set(b, x, y, z, (x + 2 * y + 4 * z) % 3);
    }
  }
  set(b, 0, 1, 1, 1);
  set(b, 3, 1, 1, 1);
  for (const i of shelled) b.shell[i] = SHELL;
  return b;
}

interface PtLike {
  sx: number;
  sy: number;
}

/** pickSwapAxis 的第三个参数（拖拽向量，CSS 像素）。 */
type Drag = { dx: number; dy: number };

// 被拖的格 (2,1,1) 在盘子内部，六个邻格全在界内：19=+x 17=-x 22=+y 14=-y 30=+z 6=-z
const ORIGIN = 18;
const RIGHT = 19;
/** 假装镜头正对 -z 轴时的投影表：±z 那两个邻格与选中格重合（屏幕上是同一个点）。 */
const SCREEN: Record<number, PtLike> = {
  [ORIGIN]: { sx: 400, sy: 300 },
  [RIGHT]: { sx: 440, sy: 300 }, // 往右
  17: { sx: 360, sy: 300 }, // 往左
  22: { sx: 400, sy: 260 }, // 往上（屏幕 y 减小）
  14: { sx: 400, sy: 340 }, // 往下
  30: { sx: 400, sy: 300 }, // 正对视线：投影与选中格重合
  6: { sx: 400, sy: 300 }, // 同上（背向镜头）
};

/** 候选 = swapCandidates（无壳、非空的六邻），屏幕位置取自上面那张投影表。 */
function candsFor(b: Board, from: number): Cand[] {
  return swapCandidates(b, from).map((cell) => ({ cell, ...SCREEN[cell] }));
}

describe("pickSwapAxis 与规则引擎的联动（Task 14 的落点）", () => {
  it("前提：这块盘上原本一条线都没有，isSwapValid 才算得出真话", () => {
    const b = board433();
    expect(findMatches(b)).toHaveLength(0);
    expect(swapCandidates(b, ORIGIN)).toHaveLength(6);
    // 六个邻格里恰好三个换得成线（19 / 22 / 6 —— 它们的类型正好补满那条 x 线），三个换不成。
    // 有真也有假，下面那句 isSwapValid(true) 才是句有信息量的话，而不是恒真的空断言。
    expect([19, 17, 22, 14, 30, 6].map((n) => isSwapValid(b, makeSwap(b, ORIGIN, n)))).toEqual([
      true,
      false,
      true,
      false,
      false,
      true,
    ]);
  });

  it("往右拖 → 胜者是 +x 邻格，makeSwap 认账且真的成线", () => {
    const b = board433();
    const winner = pickSwapAxis(SCREEN[ORIGIN], candsFor(b, ORIGIN), { dx: 26, dy: 4 });
    expect(winner).toBe(RIGHT);
    if (winner === null) throw new Error("不该是 null"); // 让下面两行拿到非 null 的 winner
    const swap = makeSwap(b, ORIGIN, winner);
    expect(swap).not.toBeNull();
    expect(isSwapValid(b, swap)).toBe(true);
  });

  it("六个方向挨个拖：胜者就是拖过去的那个邻格，且每个都换得动（Step 7 的六向逐拖）", () => {
    const b = board433();
    const cands = candsFor(b, ORIGIN);
    const table: [Drag, number][] = [
      [{ dx: 26, dy: 4 }, RIGHT], // 右 → +x
      [{ dx: -26, dy: 4 }, 17], // 左 → -x
      [{ dx: -4, dy: -30 }, 22], // 上 → +y
      [{ dx: -4, dy: 30 }, 14], // 下 → -y
      [{ dx: 20, dy: -20 }, RIGHT], // 右上对角：与 +x / +y 同样对齐 → 平局取小 cell
      [{ dx: 10, dy: 28 }, 14], // 几乎正下 → -y（+x 只有 0.34 分，够不着 0.55）
    ];
    for (const [drag, expected] of table) {
      const w = pickSwapAxis(SCREEN[ORIGIN], cands, drag);
      expect(w).toBe(expected);
      if (w === null) continue;
      expect(makeSwap(b, ORIGIN, w)).not.toBeNull(); // 屏幕胜者永远是能喂进 makeSwap 的六邻
    }
  });

  it("+x 邻格被壳盖住 → 往右拖什么都不换，而不是换错一格（Review Focus #1 / Step 7）", () => {
    const b = board433([RIGHT]);
    const cands = candsFor(b, ORIGIN);
    expect(cands.map((c) => c.cell)).not.toContain(RIGHT); // 壳格根本进不了候选
    expect(pickSwapAxis(SCREEN[ORIGIN], cands, { dx: 26, dy: 4 })).toBeNull();
  });

  it("沿视线方向那两个邻格（投影与锚点格重合）永远不会被选中", () => {
    const b = board433();
    const cands = candsFor(b, ORIGIN);
    const table: [Drag, number][] = [
      [{ dx: 30, dy: 0 }, RIGHT],
      [{ dx: -30, dy: 0 }, 17],
      [{ dx: 0, dy: 30 }, 14],
      [{ dx: 0, dy: -30 }, 22],
    ];
    for (const [drag, expected] of table) {
      const w = pickSwapAxis(SCREEN[ORIGIN], cands, drag);
      expect([30, 6]).not.toContain(w ?? -1); // 那两个退化候选永远不胜出
      expect(w).toBe(expected); // 而且每次都落在真正分得清的那一格上（不是一句「不是它」的空话）
    }
  });
});
