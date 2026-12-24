import { describe, it, expect } from "vitest";
import { SHELL, type Board, EMPTY, create, idx } from "../../game/board";
import { MIN_DRAG_PX, pickSwapAxis } from "../../three/dragAxis";
import {
  orderHits,
  pickTarget,
  fadeLevels,
  isLiveCellHit,
  ownsPointer,
  swapCandidates,
  tapAction,
  toCandidates,
  trackDepthCursor,
  GHOST_FADE,
  REST_FADE,
  DEPTH_RESET_PX,
  type DepthTrack,
  type Hit,
  type ProjectedCell,
} from "../../three/pickerLogic";

const H = (cell: number, dist: number): Hit => ({ cell, dist });

describe("orderHits", () => {
  it("按距离升序并按格去重取最近", () => {
    expect(orderHits([H(9, 3), H(4, 1), H(9, 7)])).toEqual([4, 9]);
  });
  it("空输入给空数组", () => {
    expect(orderHits([])).toEqual([]);
  });
  it("距离相同的命中按 cell 升序，与入参顺序无关（确定性）", () => {
    expect(orderHits([H(7, 2), H(3, 2), H(5, 2)])).toEqual([3, 5, 7]);
    expect(orderHits([H(5, 2), H(3, 2), H(7, 2)])).toEqual([3, 5, 7]);
  });
  it("dist 为 NaN 时比较器仍是全序：非有限距离排最后，且与入参顺序无关", () => {
    expect(orderHits([H(6, 1), H(5, NaN), H(3, 2)])).toEqual([6, 3, 5]);
    expect(orderHits([H(3, 2), H(5, NaN), H(6, 1)])).toEqual([6, 3, 5]);
    expect(orderHits([H(9, Number.POSITIVE_INFINITY), H(4, Number.POSITIVE_INFINITY)])).toEqual([4, 9]);
  });
});

describe("pickTarget 深度游标", () => {
  const hits = [H(4, 1), H(9, 2), H(1, 3)];
  it("depth 依次取第 n 近的格，越界回绕", () => {
    expect([0, 1, 2, 3].map((d) => pickTarget(hits, d))).toEqual([4, 9, 1, 4]);
  });
  it("depth 远大于命中数时仍回绕（spec §7.1 第 4 条）", () => {
    expect(pickTarget(hits, 7)).toBe(9); // 7 % 3 === 1
    expect(pickTarget(hits, 30)).toBe(4); // 30 % 3 === 0
  });
  it("depth 为负或非整数也落在合法下标上，绝不返回 undefined", () => {
    expect(pickTarget(hits, -1)).toBe(1); // -1 → 最后一格
    expect(pickTarget(hits, 1.5)).toBe(9); // 向下取整
    expect(fadeLevels(hits, -2)).toEqual({ target: 9, ghosts: [4] });
  });
  it("空命中返回 null", () => {
    expect(pickTarget([], 0)).toBeNull();
  });
});

describe("fadeLevels", () => {
  const hits = [H(4, 1), H(9, 2), H(1, 3)];
  it("depth 0 时前方没有鬼影", () => {
    expect(fadeLevels(hits, 0)).toEqual({ target: 4, ghosts: [] });
  });
  it("depth 1 时比目标更近的格全变鬼影", () => {
    expect(fadeLevels(hits, 1)).toEqual({ target: 9, ghosts: [4] });
  });
  it("depth 2 时鬼影是两个", () => {
    expect(fadeLevels(hits, 2).ghosts).toEqual([4, 9]);
  });
  it("depth 回绕到最近格时前方没有鬼影", () => {
    expect(fadeLevels(hits, 3)).toEqual({ target: 4, ghosts: [] });
  });
  it("淡出常量与 spec 一致", () => {
    expect(GHOST_FADE).toBe(0.85);
    expect(REST_FADE).toBe(0.25);
  });
});

describe("常量", () => {
  it("深度游标的位移复位阈值与 spec 一致（§7.1 第 4 条：超过 8px 归零）", () => {
    expect(DEPTH_RESET_PX).toBe(8);
  });
});

/* ---------------------- Task 14 新增的三条缝（Picker 与判定之间） ---------------------- */

/** 3×1×3、全部填满的板：swapCandidates 只看空与壳，不看成线。 */
function slab(): Board {
  const b = create({ w: 3, h: 1, d: 3, typeCount: 2 });
  b.types.fill(0);
  return b;
}

describe("swapCandidates 拖拽候选（spec §7.2「最多 6 个无壳、非空的邻格」）", () => {
  it("只给界内邻格，顺序就是 neighbors6 的顺序（y 两个方向出界 → 只剩 4 个）", () => {
    const b = slab();
    expect(swapCandidates(b, idx(b, 1, 0, 1))).toEqual([
      idx(b, 2, 0, 1),
      idx(b, 0, 0, 1),
      idx(b, 1, 0, 2),
      idx(b, 1, 0, 0),
    ]);
  });

  it("空格与盖壳的邻格都不是候选：换了是换空气 / 换壳", () => {
    const b = slab();
    b.types[idx(b, 0, 0, 1)] = EMPTY;
    b.shell[idx(b, 1, 0, 2)] = SHELL;
    expect(swapCandidates(b, idx(b, 1, 0, 1))).toEqual([idx(b, 2, 0, 1), idx(b, 1, 0, 0)]);
  });

  it("1×1×1 谁也没有邻格", () => {
    const b = create({ w: 1, h: 1, d: 1, typeCount: 2 });
    b.types.fill(0);
    expect(swapCandidates(b, 0)).toEqual([]);
  });
});

describe("tapAction 点选降级（spec §7.2 末尾那四条按顺序；第 2 条的出处是 §5.8）", () => {
  it("命中的就是选中格 → 深度游标前进，且优先于六邻那条", () => {
    expect(tapAction(5, 5, false)).toBe("depth");
    expect(tapAction(5, 5, true)).toBe("depth"); // 六邻判据再真也排在这条后面
  });
  it("已有选中且命中的是它的合法六邻 → 交换", () => {
    expect(tapAction(6, 5, true)).toBe("swap");
  });
  it("不是六邻、或者干脆没有选中 → 改选为命中的格", () => {
    expect(tapAction(6, 5, false)).toBe("select");
    expect(tapAction(6, null, true)).toBe("select"); // 没有选中格就谈不上六邻
  });

  // §5.8「点击线爆块格：清掉穿过该格…整条直线…消耗一步」。第四条参数缺省 = 老规则一字不变，
  // 所以上面三条不用改；传了 true 才可能出 detonate。
  it("命中格是线爆块 → 引爆，且优先于「六邻就交换」那条（spec §5.8）", () => {
    expect(tapAction(6, 5, true, true)).toBe("detonate");
    expect(tapAction(6, 5, false, true)).toBe("detonate");
    expect(tapAction(6, null, false, true)).toBe("detonate"); // 什么都没选中，单点它也炸
  });
  it("唯一还压着引爆的一条是「原地再点=深度循环」：那格必须是**已经选中着**的那一格", () => {
    expect(tapAction(5, 5, true, true)).toBe("depth");
    expect(tapAction(5, 5, false, true)).toBe("depth");
    // 而同一个格子在「没被选中」时就是引爆 —— 两条的分界正是 hit === selected
    expect(tapAction(5, null, false, true)).toBe("detonate");
    expect(tapAction(6, 5, false, false)).toBe("select"); // 第四参数为 false ⇒ 与老规则完全一致
  });
});

describe("isLiveCellHit 一次命中算不算数", () => {
  const types = Int16Array.from([0, 2, -1, 1]); // 下标 2 是空格
  it("有效格号且那一格真有宝石才算", () => {
    expect(isLiveCellHit(0, types)).toBe(true);
    expect(isLiveCellHit(3, types)).toBe(true);
  });
  it("空格不算（缩到 0 的 instance 被擦到一次，X-ray 不该盯住空气）", () => {
    expect(isLiveCellHit(2, types)).toBe(false);
  });
  it("反查失败（-1）与越界格号都不算", () => {
    expect(isLiveCellHit(-1, types)).toBe(false);
    expect(isLiveCellHit(4, types)).toBe(false);
    expect(isLiveCellHit(Number.NaN, types)).toBe(false);
  });
});

describe("trackDepthCursor 深度游标的锚点状态机（spec §7.1 第 4 条）", () => {
  const at = (sx: number, sy: number) => ({ sx, sy });
  const anchor = at(500, 400);
  const see = (point: { sx: number; sy: number }, depth: number): DepthTrack =>
    trackDepthCursor(point, anchor, depth, 0); // lastDepth = 0：游标刚被别人推进过

  it("游标被推进过（depth ≠ lastDepth）→ repin，哪怕指针一步都没走", () => {
    // 这条必须排在位移判定前面，否则按完 T 再动一下鼠标就会被当成「拖了 8px」立刻打回去
    expect(see(at(500, 400), 2)).toBe("repin");
  });
  it("游标在 0 时走多远都是 keep（没什么可复位的，也别白写 store）", () => {
    expect(trackDepthCursor(at(9000, 400), anchor, 0, 0)).toBe("keep");
  });
  it("位移恰好等于阈值不复位，超过才复位", () => {
    expect(trackDepthCursor(at(508, 400), anchor, 1, 1)).toBe("keep"); // 8px，判据是 > 8
    expect(trackDepthCursor(at(508, 401), anchor, 1, 1)).toBe("reset"); // √65 > 8
    expect(trackDepthCursor(at(500, 391.99), anchor, 1, 1)).toBe("reset"); // 向上 8.01px
    expect(trackDepthCursor(at(500, 392), anchor, 1, 1)).toBe("keep"); // 正好 8px 仍不复位
  });
  it("裁定 3：DEPTH_RESET_PX(8) < MIN_DRAG_PX(14) —— 9–13px 的抖动既归零游标、又落在点选分支里", () => {
    expect(DEPTH_RESET_PX).toBeLessThan(MIN_DRAG_PX);
    // 游标已经推进过一位（锚点也重钉好了：lastDepth 与 depth 相同），接下来这几 px 才是「抖一下」
    for (const px of [9, 11, 13]) {
      expect(trackDepthCursor(at(500 + px, 400), anchor, 1, 1)).toBe("reset"); // pointermove 上：游标归零
      // 同一个位移量在拖拽判定里还不够远 → pickSwapAxis 不判，pointerup 于是按点选走（点选再把游标推进一位）
      expect(pickSwapAxis(at(0, 0), [{ cell: 7, sx: 40, sy: 0 }], { dx: px, dy: 0 })).toBeNull();
    }
    expect(pickSwapAxis(at(0, 0), [{ cell: 7, sx: 40, sy: 0 }], { dx: MIN_DRAG_PX, dy: 0 })).toBe(7);
  });
});

describe("ownsPointer 拖拽期间的事件归属（Review Focus #3）", () => {
  it("没有拖拽时任何指针都走悬停路径", () => {
    expect(ownsPointer(null, 1)).toBe("free");
    expect(ownsPointer(null, 0)).toBe("free");
  });
  it("主人的事件继续，别人的事件一律不算", () => {
    expect(ownsPointer(1, 1)).toBe("owner");
    expect(ownsPointer(1, 2)).toBe("foreign");
  });
  it("pointerId 0 是合法主人（有些浏览器给鼠标发 0），判据必须是 === null", () => {
    expect(ownsPointer(0, 0)).toBe("owner");
    expect(ownsPointer(0, 1)).toBe("foreign");
  });
});

describe("toCandidates NDC → pickSwapAxis 的候选表", () => {
  const P = (cell: number, x: number, y: number, z = 0): ProjectedCell => ({ cell, x, y, z });

  it("NDC 翻成 CSS 像素：x 向左到右，y 向下", () => {
    expect(toCandidates([P(1, -1, 1), P(2, 1, -1)], 800, 600)).toEqual([
      { cell: 1, sx: 0, sy: 0 },
      { cell: 2, sx: 800, sy: 600 },
    ]);
  });

  it("投影深度出界（落在相机背后 / 坏成 NaN）的候选被剔除，屏幕位置不可信", () => {
    const kept = toCandidates(
      [P(1, 0.2, 0.1, 1.4), P(2, 0.2, 0.1, -1.0001), P(3, 0.2, 0.1, 0.999), P(4, 0.2, 0.1, NaN)],
      800,
      600,
    ).map((c) => c.cell);
    expect(kept).toEqual([3]);
  });

  it("空输入给空数组；视口坏成 0×0 时所有点落在原点（由退化阈值兜住）", () => {
    expect(toCandidates([], 800, 600)).toEqual([]);
    expect(toCandidates([P(1, 0, 0)], 0, 0)).toEqual([{ cell: 1, sx: 0, sy: 0 }]);
  });
});

/*
 * 线爆块那条支路的**接线**机检（`case "detonate"` 真的落到 `activateSpecial`、判据没漏进事件层、
 * store 那两条支路的形状）住在 `src/test/wiring.test.ts` —— 那是本仓库给跨层接线机检定的家
 * （Task 20 评审 I2 立的规矩，文件头写着同一个故事）。本文件只管 `tapAction` 本身的判据与顺序。
 */
