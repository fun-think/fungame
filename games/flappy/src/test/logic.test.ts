import { describe, expect, it } from "vitest";
import { CFG } from "../game/constants";
import { mulberry32 } from "../game/rng";
import {
  clamp,
  crossed,
  effectiveRadius,
  gapBounds,
  gapFor,
  hitsPipe,
  makePipe,
  medalFor,
  onGround,
  speedFor,
  stepBird,
  type PipeState,
} from "../game/logic";

const DT = 1 / 60;

function pipe(over: Partial<PipeState> = {}): PipeState {
  return { x: 0, gapY: 6, gapH: 4.6, scored: false, ...over };
}

describe("难度曲线", () => {
  it("速度随分数单调递增且封顶", () => {
    expect(speedFor(0)).toBeCloseTo(CFG.speed0, 6);
    expect(speedFor(5)).toBeGreaterThan(speedFor(0));
    expect(speedFor(40)).toBeGreaterThan(speedFor(20));
    expect(speedFor(10_000)).toBeCloseTo(CFG.speedMax, 6);
  });

  it("间隙随分数收窄且有下限", () => {
    expect(gapFor(0)).toBeCloseTo(CFG.gap0, 6);
    expect(gapFor(10)).toBeLessThan(gapFor(0));
    expect(gapFor(10_000)).toBeCloseTo(CFG.gapMin, 6);
  });

  it("间隙中心合法范围始终位于地面留白与天花板留白之间", () => {
    for (const score of [0, 5, 20, 80, 5000]) {
      const g = gapFor(score);
      const [lo, hi] = gapBounds(g);
      expect(lo).toBeGreaterThanOrEqual(CFG.floorClear + g / 2 - 1e-9);
      expect(hi).toBeLessThanOrEqual(CFG.ceilingY - CFG.ceilingPad - g / 2 + 1e-9);
      expect(hi).toBeGreaterThanOrEqual(lo);
    }
  });
});

describe("makePipe", () => {
  it("生成的间隙中心始终合法（用 5000 次抽样覆盖 RNG 全域）", () => {
    const rng = mulberry32(1234);
    for (let i = 0; i < 5000; i++) {
      const score = i % 90;
      const p = makePipe(30, score, rng);
      const [lo, hi] = gapBounds(p.gapH);
      expect(p.gapY).toBeGreaterThanOrEqual(lo);
      expect(p.gapY).toBeLessThanOrEqual(hi);
      expect(p.gapY - p.gapH / 2).toBeGreaterThan(CFG.groundY);
      expect(p.scored).toBe(false);
    }
  });
});

describe("stepBird", () => {
  it("只受重力时做加速下落，并遵守终端速度", () => {
    let y = 8;
    let vy = 0;
    for (let i = 0; i < 200; i++) {
      [y, vy] = stepBird(y, vy, DT);
    }
    expect(vy).toBeCloseTo(CFG.maxFall, 4);
    expect(y).toBeLessThan(0);
  });

  it("dt=0 时状态不变", () => {
    const [y, vy] = stepBird(5, -3, 0);
    expect(y).toBe(5);
    expect(vy).toBeCloseTo(-3, 9);
  });

  it("积分方向正确：向上速度会让高度先上升", () => {
    const [y1] = stepBird(5, CFG.flapV, DT);
    expect(y1).toBeGreaterThan(5);
  });
});

describe("hitsPipe", () => {
  const r = effectiveRadius();

  it("水平不相邻时永不命中", () => {
    expect(hitsPipe(0, 6, r, pipe({ x: CFG.pipeR + r + 0.01 }))).toBe(false);
  });

  it("水平相邻但仍在间隙内 → 不命中", () => {
    expect(hitsPipe(0, 6, r, pipe({ x: CFG.pipeR + r - 1e-6 }))).toBe(false);
  });

  it("水平相邻且高度越界 → 命中", () => {
    expect(hitsPipe(0, 2, r, pipe({ x: CFG.pipeR + r - 1e-6 }))).toBe(true);
  });

  it("间隙正中不命中，上下缘命中", () => {
    expect(hitsPipe(0, 6, r, pipe())).toBe(false);
    expect(hitsPipe(0, 6 - 2.3, r, pipe())).toBe(true); // 撞下管口
    expect(hitsPipe(0, 6 + 2.3, r, pipe())).toBe(true); // 撞上管口
  });

  it("判定半径小于视觉半径（宽容判定）", () => {
    expect(r).toBeLessThan(CFG.birdR);
    // 刚好落在宽容区里的高度：按 birdR 判会撞，按实际判定半径不撞
    const borderline = 6 - 4.6 / 2 + r;
    expect(hitsPipe(0, borderline, CFG.birdR, pipe())).toBe(true);
    expect(hitsPipe(0, borderline, r, pipe())).toBe(false);
  });
});

describe("onGround / crossed / clamp", () => {
  it("擦地判定", () => {
    expect(onGround(CFG.groundY + 1, 0.5)).toBe(false);
    expect(onGround(CFG.groundY + 0.4, 0.5)).toBe(true);
  });

  it("只在跨过小鸟的那一帧计分一次", () => {
    expect(crossed(0, 1, 0.2)).toBe(false);
    expect(crossed(0, 0.2, -0.1)).toBe(true);
    expect(crossed(0, -0.1, -0.4)).toBe(false);
  });

  it("clamp 行为", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });
});

describe("medalFor", () => {
  it("门槛按 10/20/30/50 分级", () => {
    expect(medalFor(0)).toBe("none");
    expect(medalFor(9)).toBe("none");
    expect(medalFor(10)).toBe("bronze");
    expect(medalFor(19)).toBe("bronze");
    expect(medalFor(20)).toBe("silver");
    expect(medalFor(29)).toBe("silver");
    expect(medalFor(30)).toBe("gold");
    expect(medalFor(49)).toBe("gold");
    expect(medalFor(50)).toBe("platinum");
    expect(medalFor(999)).toBe("platinum");
  });
});

describe("常量自检", () => {
  it("世界尺寸自洽", () => {
    // 初始间隙必须能塞进地面与天花板之间
    const [lo, hi] = gapBounds(gapFor(0));
    expect(hi).toBeGreaterThan(lo);
    // 首根水管必须生成在视野之外，且间距大于两根水管判定宽度
    expect(CFG.firstPipeX).toBeGreaterThan(12);
    expect(CFG.spacing).toBeGreaterThan(CFG.pipeR * 2);
    // 回收点必须在重生点左侧，否则水管会瞬间穿帮
    expect(CFG.despawnX).toBeLessThan(CFG.spawnX - CFG.spacing);
    // 拍翅至少能顶住一次重力积分，否则游戏不可玩
    expect(CFG.flapV).toBeGreaterThan(Math.abs(CFG.gravity) * DT * 3);
  });
});

/**
 * 难度参数的公平性包络。
 * 这些断言比「AI 能不能活」更本质：它们直接检查参数之间有没有
 * 物理上互相矛盾的组合 —— 一旦出现，玩家会死得毫无道理。
 */
describe("难度参数可达性（公平性包络）", () => {
  const g = Math.abs(CFG.gravity);

  it("最快时也有足够的时间完成相邻水管的最大高度差修正", () => {
    const window = CFG.spacing / CFG.speedMax; // 相邻水管的通过间隔
    const need = CFG.maxGapJump;
    const climbCap = CFG.flapV * window; // 连续拍翅近似匀速上升
    const diveCap = Math.min(0.5 * g * window * window, Math.abs(CFG.maxFall) * window);
    expect(climbCap).toBeGreaterThan(need * 1.4);
    expect(diveCap).toBeGreaterThan(need * 1.4);
  });

  it("间隙相对小鸟足够宽，球心总有可活动带", () => {
    const birdDiameter = CFG.birdR * 2;
    expect(CFG.gapMin / birdDiameter).toBeGreaterThanOrEqual(3.5);
    expect(CFG.gapMin / 2 - effectiveRadius()).toBeGreaterThanOrEqual(1.2);
  });

  it("开局到第一根水管留有反应时间", () => {
    expect(CFG.firstPipeX / CFG.speed0).toBeGreaterThanOrEqual(2);
  });

  it("难度封顶后才继续加分，曲线不会无限变难", () => {
    expect(speedFor(1000)).toBe(speedFor(2000));
    expect(gapFor(1000)).toBe(gapFor(2000));
    // 封顶值仍然可达
    const window = CFG.spacing / speedFor(1000);
    expect(CFG.flapV * window).toBeGreaterThan(CFG.maxGapJump);
  });
});
