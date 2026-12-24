import { describe, expect, it } from "vitest";
import { CFG } from "../game/constants";
import { World, type WorldEvents } from "../game/world";

const DT = 1 / 60;

/** 事件计数器：比 mock 对象更直观，也不依赖 vitest 的 mock 类型定义。 */
interface Counters {
  start: number;
  flap: number;
  hit: number;
  settle: number;
  /** 每次 onScore 回调携带的总分，按发生顺序记录 */
  scores: number[];
}

function makeWorld(seed = 99): { world: World; c: Counters } {
  const c: Counters = { start: 0, flap: 0, hit: 0, settle: 0, scores: [] };
  const events: WorldEvents = {
    onStart: () => {
      c.start += 1;
    },
    onFlap: () => {
      c.flap += 1;
    },
    onScore: (total) => {
      c.scores.push(total);
    },
    onHit: () => {
      c.hit += 1;
    },
    onSettle: () => {
      c.settle += 1;
    },
  };
  return { world: new World(events, seed), c };
}

/** 推演若干秒，每帧先执行 before（模拟玩家输入）再推进世界。 */
function run(world: World, seconds: number, before?: (w: World) => void): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    before?.(world);
    world.update(DT);
  }
}

/** 一次拍翅理论上能爬升的最大高度：v² / 2g。 */
const PEAK = (CFG.flapV * CFG.flapV) / (2 * Math.abs(CFG.gravity));

/**
 * 小鸟还在「里面」或尚未通过的水管 = 当前该盯的那根。
 * 注意不能用 x > 0：水管穿过球心后仍有 ~2.4m 的水平重叠，
 * 过早切换目标会让控制器一头撞上刚穿过去的那根。
 */
const CLEAR = CFG.pipeR + CFG.birdR * CFG.forgiveness;

function current(world: World): World["pipes"][number] {
  let target = world.pipes[0];
  let found = false;
  for (const p of world.pipes) {
    if (p.x <= CFG.birdX - CLEAR) continue;
    if (!found || p.x < target.x) {
      target = p;
      found = true;
    }
  }
  return target;
}

/**
 * 一个「自动飞行员」：紧盯当前水管的间隙，只有「拍翅后的顶点仍留在间隙内」时才拍。
 * 它存在的意义是证明游戏可玩 —— 连这么笨的控制器都能飞很久，
 * 说明间隙 / 间距 / 重力这些参数之间没有互相矛盾。
 */
function autopilot(world: World): void {
  const target = current(world);
  const safe = target.gapH / 2 - CFG.birdR - 0.12;
  const ceiling = target.gapY + safe - PEAK;
  const aim = target.gapY - 0.1;
  if (world.birdY < Math.min(aim, ceiling)) world.flap();
}

interface LongRun {
  world: World;
  c: Counters;
  minY: number;
  maxY: number;
  minSpacing: number;
  died: boolean;
}

/** 120 秒长模拟只跑一次，多个断言共享同一结果。 */
function longRun(): LongRun {
  const { world, c } = makeWorld(2024);
  let minY = Infinity;
  let maxY = -Infinity;
  let minSpacing = Infinity;
  let died = false;

  world.input();
  const steps = Math.round(120 / DT);
  for (let i = 0; i < steps; i++) {
    const before = world.phase;
    autopilot(world);
    world.update(DT);
    if (world.phase === "dead" && before === "playing") died = true;

    if (
      !Number.isFinite(world.birdY) ||
      !Number.isFinite(world.vy) ||
      !Number.isFinite(world.speed) ||
      !Number.isFinite(world.pitch)
    ) {
      throw new Error(`非有限状态 @ step ${i}: y=${world.birdY} vy=${world.vy}`);
    }

    minY = Math.min(minY, world.birdY);
    maxY = Math.max(maxY, world.birdY);
    const xs = world.pipes.map((p) => p.x).sort((a, b) => a - b);
    for (let k = 1; k < xs.length; k++) minSpacing = Math.min(minSpacing, xs[k] - xs[k - 1]);
  }

  return { world, c, minY, maxY, minSpacing, died };
}

let cached: LongRun | null = null;
function sharedRun(): LongRun {
  if (!cached) cached = longRun();
  return cached;
}

describe("World 状态机", () => {
  it("初始为 ready：小鸟悬浮、不计分、事件全静默", () => {
    const { world, c } = makeWorld();
    expect(world.phase).toBe("ready");
    run(world, 3);
    expect(world.score).toBe(0);
    expect(world.settled).toBe(false);
    expect(c.hit).toBe(0);
    expect(c.scores.length).toBe(0);
    expect(world.birdY).toBeGreaterThan(CFG.groundY);
    expect(world.birdY).toBeLessThan(CFG.ceilingY);
  });

  it("ready 的第一下输入直接开局并给一次拍翅速度", () => {
    const { world, c } = makeWorld();
    world.input();
    expect(world.phase).toBe("playing");
    expect(world.vy).toBeCloseTo(CFG.flapV, 6);
    // onStart 只在开局那一下触发，UI 靠它切到计分状态；拍翅不算开局
    expect(c.start).toBe(1);
    expect(c.flap).toBe(1);
    world.input();
    world.input();
    expect(c.start).toBe(1);
    expect(c.flap).toBe(3);
  });

  it("死亡后不会再触发 onStart", () => {
    const { world, c } = makeWorld();
    world.input();
    run(world, 5);
    expect(world.phase).toBe("dead");
    world.input();
    expect(c.start).toBe(1);
    // 重开后才会再来一次
    world.reset();
    world.input();
    expect(c.start).toBe(2);
  });

  it("不拍翅会撞地死亡并立即结算", () => {
    const { world, c } = makeWorld();
    world.input();
    run(world, 5);
    expect(world.phase).toBe("dead");
    expect(c.hit).toBe(1);
    expect(c.settle).toBe(1);
    expect(world.settled).toBe(true);
    expect(world.birdY).toBeGreaterThanOrEqual(CFG.groundY);
  });

  it("低空强穿会撞上下水管", () => {
    const { world, c } = makeWorld(5);
    world.input();
    run(world, 6, (w) => {
      w.birdY = 1.0; // 明显低于任何间隙下缘
      w.vy = 0;
    });
    expect(world.phase).toBe("dead");
    expect(c.hit).toBe(1);
  });

  it("dead 阶段世界停止滚动，尸体停在地面上", () => {
    const { world } = makeWorld();
    world.input();
    run(world, 4);
    const scroll = world.scroll;
    run(world, 2);
    expect(world.speed).toBe(0);
    expect(world.scroll).toBeCloseTo(scroll, 9);
    expect(world.birdY).toBeGreaterThanOrEqual(CFG.groundY - 1e-6);
    expect(world.settled).toBe(true);
  });

  it("dead 阶段的额外输入不会复活", () => {
    const { world } = makeWorld();
    world.input();
    run(world, 4);
    const flaps = world.phase;
    world.input();
    world.input();
    expect(world.phase).toBe(flaps);
    expect(world.phase).toBe("dead");
  });

  it("reset 回到干净的 ready 状态并重新铺水管", () => {
    const { world } = makeWorld();
    world.input();
    run(world, 6, autopilot);
    world.reset();
    expect(world.phase).toBe("ready");
    expect(world.score).toBe(0);
    expect(world.settled).toBe(false);
    expect(world.shake).toBe(0);
    expect(world.pipes).toHaveLength(CFG.pipeCount);
    const xs = world.pipes.map((p) => p.x);
    expect(Math.min(...xs)).toBeGreaterThan(CFG.birdX);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo((CFG.pipeCount - 1) * CFG.spacing, 6);
  });
});

describe("World 不变量（自动飞行员跑 120 秒）", () => {
  it("自动飞行员全程没死 —— 游戏确实可玩", () => {
    const { died, world } = sharedRun();
    expect(died).toBe(false);
    expect(world.phase).toBe("playing");
    // 120s ≈ 100 根水管的通过节奏，能拿到其中大部分分才算真的能玩
    expect(world.score).toBeGreaterThan(60);
  });

  it("小鸟高度全程落在世界范围内", () => {
    const { minY, maxY } = sharedRun();
    expect(minY).toBeGreaterThan(CFG.groundY);
    expect(maxY).toBeLessThanOrEqual(CFG.ceilingY + 1e-6);
  });

  it("水管池大小恒定且从不重叠", () => {
    const { world, minSpacing } = sharedRun();
    expect(world.pipes).toHaveLength(CFG.pipeCount);
    expect(minSpacing).toBeGreaterThanOrEqual(CFG.spacing - 1e-6);
  });

  it("水管始终待在 [despawnX, 重生上界] 内", () => {
    const { world } = sharedRun();
    const upper = CFG.spawnX + CFG.spacing * CFG.pipeCount;
    for (const p of world.pipes) {
      expect(p.x).toBeGreaterThanOrEqual(CFG.despawnX - 1e-6);
      expect(p.x).toBeLessThanOrEqual(upper);
    }
  });

  it("回收出的间隙合法：不贴地、不穿天花板", () => {
    const { world } = sharedRun();
    for (const p of world.pipes) {
      expect(p.gapY - p.gapH / 2).toBeGreaterThan(CFG.groundY);
      expect(p.gapY + p.gapH / 2).toBeLessThan(CFG.ceilingY);
    }
  });

  it("难度随分数上升并被封顶", () => {
    const { world } = sharedRun();
    expect(world.speed).toBeGreaterThan(CFG.speed0);
    expect(world.speed).toBeLessThanOrEqual(CFG.speedMax);
    for (const p of world.pipes) expect(p.gapH).toBeLessThanOrEqual(CFG.gap0 + 1e-9);
  });

  it("计分事件与总分一一对应，恰好是 1..N", () => {
    const { world, c } = sharedRun();
    expect(c.scores.length).toBe(world.score);
    expect(c.scores).toEqual(c.scores.map((_, i) => i + 1));
  });

  it("把小鸟钉在间隙中心穿 20 秒同样安全", () => {
    const { world, c } = makeWorld(31);
    world.input();
    run(world, 20, (w) => {
      w.birdY = current(w).gapY;
      w.vy = 0;
    });
    expect(world.phase).toBe("playing");
    expect(world.score).toBeGreaterThan(0);
    expect(c.hit).toBe(0);
    expect(c.scores.length).toBe(world.score);
  });

  it("相邻水管的间隙高度差永远可达", () => {
    const { world } = makeWorld(2024);
    world.input();
    const seen: number[][] = [];
    run(world, 90, (w) => {
      const sorted = [...w.pipes].sort((a, b) => a.x - b.x);
      seen.push(sorted.map((p) => p.gapY));
    });
    for (const row of seen) {
      for (let i = 1; i < row.length; i++) {
        expect(Math.abs(row[i] - row[i - 1])).toBeLessThanOrEqual(CFG.maxGapJump + 1e-9);
      }
    }
  });
});

describe("World 确定性", () => {
  it("同 seed + 同输入 → 逐位相同的结果", () => {
    const record = () => {
      const { world } = makeWorld(7);
      world.input();
      run(world, 25, autopilot);
      return {
        score: world.score,
        y: world.birdY,
        vy: world.vy,
        pipes: world.pipes.map((p) => [p.x, p.gapY, p.gapH, p.scored]),
      };
    };
    expect(record()).toStrictEqual(record());
  });

  it("不同 seed → 间隙布局不同", () => {
    const a = makeWorld(1).world;
    const b = makeWorld(2).world;
    expect(a.pipes.map((p) => p.gapY)).not.toStrictEqual(b.pipes.map((p) => p.gapY));
  });

  it("大 dt 被钳制，切后台回来不会一帧穿管", () => {
    const { world, c } = makeWorld(17);
    world.input();
    const y0 = world.birdY;
    world.update(10);
    expect(Math.abs(world.birdY - y0)).toBeLessThan(1);
    expect(world.phase).toBe("playing");
    expect(c.hit).toBe(0);
  });

  it("天花板是钳制而不是死亡", () => {
    const { world, c } = makeWorld(23);
    world.input();
    // 连拍爬升，在第一根水管到达（约 2.4s）之前顶到天花板
    run(world, 1.5, (w) => w.flap());
    expect(world.birdY).toBeCloseTo(CFG.ceilingY, 6);
    expect(world.vy).toBeLessThanOrEqual(0);
    expect(world.phase).toBe("playing");
    expect(c.hit).toBe(0);
  });
});
