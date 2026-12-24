import { describe, expect, it } from "vitest";
import { BALL_R, HEAD_X, TABLE } from "../game/config.ts";
import {
  cuePlacementValid,
  ghostPosition,
  predictShot,
  rayCircle,
  rayCushion,
  segmentBlocked,
} from "../game/geometry.ts";
import { rackPositions } from "../game/rack.ts";
import { groupOf, resolveShot, type RuleState } from "../game/rules.ts";

const open: RuleState = { pocketed: [], groups: [null, null], isBreak: false, open: true };
const grouped: RuleState = {
  pocketed: [],
  groups: ["solids", "stripes"],
  isBreak: false,
  open: false,
};
const cleared: RuleState = {
  pocketed: [1, 2, 3, 4, 5, 6, 7],
  groups: ["solids", "stripes"],
  isBreak: false,
  open: false,
};
const clearedStripes: RuleState = {
  pocketed: [9, 10, 11, 12, 13, 14, 15],
  groups: ["solids", "stripes"],
  isBreak: false,
  open: false,
};
const breakState: RuleState = { ...open, isBreak: true };

describe("resolveShot 开球", () => {
  it("开球没人进球：重摆并交换发球权", () => {
    const r = resolveShot(0, breakState, { firstContact: 1, pocketed: [], railOrPot: true });
    expect(r.rerack).toBe(true);
    expect(r.continuation).toBe(false);
    expect(r.foul).toBe(false);
    expect(r.ballInHand).toBe(false);
  });

  it("开球直接落 8：重摆而非判负", () => {
    const r = resolveShot(0, breakState, { firstContact: 1, pocketed: [8], railOrPot: true });
    expect(r.rerack).toBe(true);
    expect(r.gameOver).toBe(false);
    expect(r.winner).toBeNull();
  });

  it("开球进球：继续击球但球局保持开放", () => {
    const r = resolveShot(0, breakState, { firstContact: 1, pocketed: [1], railOrPot: true });
    expect(r.groups[0]).toBeNull();
    expect(r.open).toBe(true);
    expect(r.continuation).toBe(true);
    expect(r.rerack).toBe(false);
    expect(r.pocketed).toEqual([1]);
  });
});

describe("resolveShot 常规球", () => {
  it("已分组后先撞对方球：犯规自由球", () => {
    const r = resolveShot(0, grouped, { firstContact: 9, pocketed: [], railOrPot: true });
    expect(r.foul).toBe(true);
    expect(r.ballInHand).toBe(true);
    expect(r.continuation).toBe(false);
  });

  it("空杆：犯规", () => {
    const r = resolveShot(1, grouped, { firstContact: null, pocketed: [], railOrPot: false });
    expect(r.foul).toBe(true);
    expect(r.message).toContain("空杆");
  });

  it("碰球后既没进球也没碰库：犯规", () => {
    const r = resolveShot(1, grouped, { firstContact: 9, pocketed: [], railOrPot: false });
    expect(r.foul).toBe(true);
    expect(r.message).toContain("未碰库");
  });

  it("开放台面先碰 8：犯规", () => {
    const r = resolveShot(0, open, { firstContact: 8, pocketed: [], railOrPot: true });
    expect(r.foul).toBe(true);
  });

  it("合法进球：继续且累计落袋", () => {
    const r = resolveShot(0, grouped, { firstContact: 2, pocketed: [2], railOrPot: true });
    expect(r.continuation).toBe(true);
    expect(r.foul).toBe(false);
    expect(r.pocketed).toEqual([2]);
  });

  it("母球落袋：犯规但其他落袋照常记账", () => {
    const r = resolveShot(0, grouped, { firstContact: 2, pocketed: [3, 0], railOrPot: true });
    expect(r.foul).toBe(true);
    expect(r.ballInHand).toBe(true);
    expect(r.continuation).toBe(false);
    expect(r.pocketed).toEqual([3]);
  });
});

describe("resolveShot 开放台面定组", () => {
  it("开球后第一杆进球：按第一颗进球定组并保持开放结束", () => {
    const r = resolveShot(0, open, { firstContact: 1, pocketed: [1], railOrPot: true });
    expect(r.groups).toEqual(["solids", "stripes"]);
    expect(r.open).toBe(false);
    expect(r.continuation).toBe(true);
  });

  it("第二玩家定组时分组反向", () => {
    const r = resolveShot(1, open, { firstContact: 11, pocketed: [11], railOrPot: true });
    expect(r.groups).toEqual(["solids", "stripes"]);
    expect(r.continuation).toBe(true);
  });

  it("开放台面未进球：换手且仍然开放", () => {
    const r = resolveShot(0, open, { firstContact: 3, pocketed: [], railOrPot: true });
    expect(r.groups).toEqual([null, null]);
    expect(r.open).toBe(true);
    expect(r.continuation).toBe(false);
  });
});

describe("resolveShot 黑八", () => {
  it("本方清完后合法落 8：获胜", () => {
    const r = resolveShot(0, cleared, { firstContact: 8, pocketed: [8], railOrPot: true });
    expect(r.gameOver).toBe(true);
    expect(r.winner).toBe(0);
  });

  it("本方未清完就落 8：判负", () => {
    const r = resolveShot(0, grouped, { firstContact: 8, pocketed: [8], railOrPot: true });
    expect(r.gameOver).toBe(true);
    expect(r.winner).toBe(1);
  });

  it("决胜 8 与母球同落：判负", () => {
    const r = resolveShot(0, cleared, { firstContact: 8, pocketed: [8, 0], railOrPot: true });
    expect(r.gameOver).toBe(true);
    expect(r.winner).toBe(1);
  });

  it("本方清完前误碰 8：犯规而非结束", () => {
    const r = resolveShot(0, grouped, { firstContact: 8, pocketed: [], railOrPot: true });
    expect(r.foul).toBe(true);
    expect(r.gameOver).toBe(false);
  });

  it("P2 清完花色后落 8：P2 获胜", () => {
    const r = resolveShot(1, clearedStripes, { firstContact: 8, pocketed: [8], railOrPot: true });
    expect(r.gameOver).toBe(true);
    expect(r.winner).toBe(1);
  });

  it("P2 未清完就落 8：判 P1 胜", () => {
    const r = resolveShot(1, grouped, { firstContact: 8, pocketed: [8], railOrPot: true });
    expect(r.gameOver).toBe(true);
    expect(r.winner).toBe(0);
  });
});

describe("rackPositions", () => {
  const spots = rackPositions(7);

  it("15 颗球互不重叠", () => {
    expect(spots).toHaveLength(15);
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const d = Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z);
        expect(d).toBeGreaterThanOrEqual(BALL_R * 2 * 1.0005);
      }
    }
  });

  it("1 号在顶端、8 号在中心", () => {
    expect(spots[0].id).toBe(1);
    expect(spots[4].id).toBe(8);
  });

  it("最后一排两个底角一单一花", () => {
    expect(groupOf(spots[10].id)).not.toBe(groupOf(spots[14].id));
  });

  it("不同种子结果稳定", () => {
    expect(rackPositions(3)).toEqual(rackPositions(3));
  });
});

describe("geometry", () => {
  const pose = (id: number, x: number, z: number, alive = true) => ({ id, x, z, alive });

  it("ghost ball 在目标球与袋口连线的反侧", () => {
    const ghost = ghostPosition({ x: 1, z: 0 }, { x: 1, z: 1 });
    expect(ghost.x).toBeCloseTo(1, 6);
    expect(ghost.z).toBeCloseTo(-BALL_R * 2, 6);
  });

  it("rayCircle 命中点与目标球心相距一颗直径", () => {
    const t = rayCircle({ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0.6, z: 0.02 }, BALL_R * 2);
    expect(t).not.toBeNull();
    expect(Math.hypot(t! - 0.6, -0.02)).toBeCloseTo(BALL_R * 2, 6);
  });

  it("rayCircle 打偏返回 null", () => {
    expect(rayCircle({ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0.6, z: 0.2 }, BALL_R * 2)).toBeNull();
  });

  it("segmentBlocked 挡住时返回第一颗球 id", () => {
    const blocker = pose(5, 0.3, 0);
    expect(segmentBlocked({ x: 0, z: 0 }, { x: 1, z: 0 }, [blocker], [1])).toBe(5);
    expect(segmentBlocked({ x: 0, z: 0 }, { x: 1, z: 0 }, [blocker], [5])).toBeNull();
  });

  it("直线击球：预测到目标球且没有分离角", () => {
    const p = predictShot({ x: 0, z: 0 }, { x: 1, z: 0 }, [pose(3, 0.5, 0)]);
    expect(p.kind).toBe("ball");
    expect(p.hitBallId).toBe(3);
    expect(p.targetDir?.x).toBeCloseTo(1, 5);
    expect(p.cueDir).toBeNull();
  });

  it("线路上没有球时预测撞库", () => {
    const p = predictShot({ x: 0, z: 0 }, { x: 1, z: 0 }, []);
    expect(p.kind).toBe("cushion");
    expect(p.contact.x).toBeCloseTo(TABLE.halfLength - BALL_R, 4);
  });

  it("rayCushion 落在库边内侧", () => {
    const t = rayCushion({ x: 0, z: 0 }, { x: 0, z: 1 }, BALL_R);
    expect(t).toBeCloseTo(TABLE.halfWidth - BALL_R, 6);
  });
});

describe("cuePlacementValid", () => {
  const balls = [{ id: 3, x: 0.1, z: 0, alive: true }];

  it("空格可放，压球不可放", () => {
    expect(cuePlacementValid({ x: -0.5, z: 0.2 }, balls, [-TABLE.halfLength, TABLE.halfLength])).toBe(
      true,
    );
    expect(cuePlacementValid({ x: 0.1, z: 0 }, balls, [-TABLE.halfLength, TABLE.halfLength])).toBe(
      false,
    );
  });

  it("开球只能放在头线左侧", () => {
    const kitchen: readonly [number, number] = [-TABLE.halfLength, HEAD_X];
    expect(cuePlacementValid({ x: 0.2, z: 0 }, [], kitchen)).toBe(false);
    expect(cuePlacementValid({ x: HEAD_X - 0.1, z: 0 }, [], kitchen)).toBe(true);
  });
});
