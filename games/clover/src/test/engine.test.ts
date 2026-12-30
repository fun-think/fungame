import { describe, expect, it } from "vitest";
import { BUFFER_TICKS, COYOTE_TICKS, T_BRICK, T_DIRT, T_GRASS, T_PLATFORM, T_QUESTION, T_USED } from "../game/constants";
import { CloverEngine, type InputState } from "../game/engine";
import { Builder, LEVEL_COUNT, buildLevel, type LevelDef } from "../game/levels";

const IDLE: InputState = { left: false, right: false, jump: false, run: false };
const RIGHT: InputState = { left: false, right: true, jump: false, run: false };
const RIGHT_RUN: InputState = { left: false, right: true, jump: false, run: true };

function flat(extra?: (b: Builder) => void): LevelDef {
  const b = new Builder("t", "T", "T", "day", 60, 300);
  b.start = { x: 2.5, y: 4 };
  b.ground(0, 60, 4);
  extra?.(b);
  return b.build();
}

function settle(e: CloverEngine, ticks = 6): void {
  for (let i = 0; i < ticks; i++) e.step(IDLE);
}

/** 按住跳键起跳到落回地面的最大高度与到达顶点所用 tick */
function measureJump(e: CloverEngine, hold: (tick: number) => boolean): { h: number; apexTicks: number } {
  settle(e);
  const y0 = e.player.y;
  let maxY = y0;
  let apexTicks = 0;
  let t = 0;
  for (; t < 240; t++) {
    const jump = hold(t);
    e.step({ ...IDLE, jump });
    if (e.player.y > maxY) {
      maxY = e.player.y;
      apexTicks = t + 1;
    }
    if (t > 4 && e.player.onGround) break;
  }
  return { h: maxY - y0, apexTicks };
}

describe("跳跃手感（platformer skill 目标）", () => {
  it("满跳高度约 3.5 tile，0.37 s 到顶点", () => {
    const e = new CloverEngine(flat(), 0);
    const { h, apexTicks } = measureJump(e, () => true);
    expect(h).toBeGreaterThan(3.25);
    expect(h).toBeLessThan(3.8);
    expect(apexTicks).toBeGreaterThanOrEqual(20);
    expect(apexTicks).toBeLessThanOrEqual(26);
  });

  it("点按小跳约 3 成为满跳高度（松开切断上升速度）", () => {
    const e = new CloverEngine(flat(), 0);
    const tap = measureJump(e, (tick) => tick < 2);
    const e2 = new CloverEngine(flat(), 0);
    const full = measureJump(e2, () => true);
    expect(tap.h / full.h).toBeGreaterThan(0.18);
    expect(tap.h / full.h).toBeLessThan(0.45);
  });

  it("土狼时间：离地 6 tick 内仍可起跳，超过窗口不能起跳", () => {
    const make = () => {
      const e = new CloverEngine(flat((b) => { b.flag = { x: 55, y: 4 }; b.ground(0, 10, 4); for (let x = 10; x < 60; x++) for (let j = 0; j < 4; j++) b.set(x, j, 0); }), 0);
      e.player.x = 8.5;
      e.player.y = 4;
      settle(e, 4);
      return e;
    };
    // 先空跑找出离地那一 tick
    const dry = make();
    let leaveTick = -1;
    for (let i = 0; i < 60; i++) {
      dry.step(RIGHT_RUN);
      if (!dry.player.onGround) {
        leaveTick = dry.tick;
        break;
      }
    }
    expect(leaveTick).toBeGreaterThan(0);
    const jumpedWhenPressingAt = (offset: number): boolean => {
      const e = make();
      let jumped = false;
      for (let i = 0; i < 60; i++) {
        const willPress = e.tick + 1 === leaveTick + offset;
        const before = e.player.vy;
        e.step({ ...RIGHT_RUN, jump: willPress });
        if (willPress && e.player.vy > before + 8) jumped = true;
      }
      return jumped;
    };
    expect(COYOTE_TICKS).toBe(6);
    // 离地后第 6 tick 按下仍可起跳；第 7 tick 起失效
    expect(jumpedWhenPressingAt(6)).toBe(true);
    expect(jumpedWhenPressingAt(7)).toBe(false);
  });

  it("跳跃缓冲：落地前 4 tick 按跳，落地瞬间自动起跳", () => {
    const make = () => {
      const e = new CloverEngine(flat((b) => { b.flag = { x: 55, y: 4 }; }), 0);
      e.player.x = 3;
      e.player.y = 6;
      e.player.vy = -6;
      e.player.onGround = false;
      return e;
    };
    const dry = make();
    let landTick = -1;
    for (let i = 0; i < 80; i++) {
      dry.step(IDLE);
      if (dry.player.onGround) {
        landTick = dry.tick;
        break;
      }
    }
    expect(landTick).toBeGreaterThan(5);

    const run = (pressTick: number): { landed: number; rejumped: number } => {
      const e = make();
      let landed = -1;
      let rejumped = -1;
      for (let i = 0; i < 120; i++) {
        const press = e.tick + 1 === pressTick;
        e.step({ ...IDLE, jump: press });
        if (e.player.onGround && landed < 0) landed = e.tick;
        if (landed > 0 && !e.player.onGround && e.tick > landed && rejumped < 0) rejumped = e.tick;
        if (rejumped > 0) break;
      }
      return { landed, rejumped };
    };
    expect(BUFFER_TICKS).toBe(7);
    const ok = run(landTick - 4);
    expect(ok.landed).toBe(landTick);
    expect(ok.rejumped).toBeGreaterThan(0);
    expect(ok.rejumped - ok.landed).toBeLessThanOrEqual(2);
    const late = run(landTick - 12);
    expect(late.landed).toBe(landTick);
    expect(late.rejumped).toBe(-1);
  });
});

describe("敌人交互", () => {
  it("踩芽芽怪：击杀 + 反弹 + 100 分", () => {
    const e = new CloverEngine(flat((b) => b.enemy("sprout", 6, 4)), 0);
    const en = e.enemies[0];
    e.player.x = en.x;
    e.player.y = en.y + en.h + 0.4;
    e.player.vy = -4;
    e.player.onGround = false;
    const score0 = e.score;
    for (let i = 0; i < 30 && en.state === "walk"; i++) e.step(IDLE);
    expect(en.state).toBe("dead");
    expect(e.player.vy).toBeGreaterThan(8);
    expect(e.score).toBe(score0 + 100);
    expect(e.status).toBe("playing");
  });

  it("侧面碰到芽芽怪：小个子直接倒地，失去一条命并重生", () => {
    const e = new CloverEngine(flat((b) => b.enemy("sprout", 6, 4)), 0);
    e.player.x = 4.6;
    e.player.y = 4;
    settle(e, 4);
    let steps = 0;
    while (e.status === "playing" && steps < 200) {
      e.step({ ...RIGHT, run: false });
      steps++;
    }
    expect(e.status).toBe("dying");
    expect(e.lives).toBe(2);
    for (let i = 0; i < 120; i++) e.step(IDLE);
    expect(e.status).toBe("playing");
    expect(e.player.x).toBeCloseTo(e.checkpoint.x, 1);
  });

  it("大个子受伤变成小个子并获得无敌时间，而不是掉命", () => {
    const e = new CloverEngine(flat((b) => b.enemy("sprout", 6, 4)), 0, { big: true });
    expect(e.player.big).toBe(true);
    e.player.x = 4.6;
    e.player.y = 4;
    settle(e, 4);
    for (let i = 0; i < 200 && e.player.invuln === 0; i++) e.step(RIGHT);
    expect(e.status).toBe("playing");
    expect(e.player.big).toBe(false);
    expect(e.player.invuln).toBeGreaterThan(0.5);
    expect(e.lives).toBe(3);
  });

  it("刺刺球踩不得：从上方落下也会受伤", () => {
    const e = new CloverEngine(flat((b) => b.enemy("spiky", 6, 4)), 0);
    const en = e.enemies[0];
    e.player.x = en.x;
    e.player.y = en.y + en.h + 0.3;
    e.player.vy = -4;
    e.player.onGround = false;
    for (let i = 0; i < 20 && e.status === "playing"; i++) e.step(IDLE);
    expect(e.status).toBe("dying");
  });

  it("铁壳虫：踩一下缩壳，撞上去把壳踢飞，滑壳撞飞其它敌人", () => {
    const e = new CloverEngine(flat((b) => { b.enemy("shellbug", 6, 4); b.enemy("sprout", 14, 4); }), 0);
    const bug = e.enemies[0];
    const sprout = e.enemies[1];
    // 踩
    e.player.x = 6;
    e.player.y = bug.y + bug.h + 0.4;
    e.player.vy = -4;
    e.player.onGround = false;
    for (let i = 0; i < 30 && bug.state === "walk"; i++) e.step(IDLE);
    expect(bug.state).toBe("shell");
    // 落地后从左边撞壳 → 踢向右边
    for (let i = 0; i < 40; i++) e.step(IDLE);
    e.player.x = bug.x - 1.1;
    e.player.y = 4;
    e.player.vx = 0;
    settle(e, 3);
    for (let i = 0; i < 40 && bug.state === "shell"; i++) e.step(RIGHT);
    expect(bug.state).toBe("shellMove");
    expect(bug.dir).toBe(1);
    for (let i = 0; i < 90 && sprout.state === "walk"; i++) e.step(IDLE);
    expect(sprout.state === "flip" || sprout.state === "dead").toBe(true);
  });

  it("弹簧把人弹得比满跳更高", () => {
    const e = new CloverEngine(flat((b) => b.spring(5, 4)), 0);
    e.player.x = 5.5;
    e.player.y = 6;
    e.player.vy = -2;
    e.player.onGround = false;
    let maxY = 0;
    for (let i = 0; i < 160; i++) {
      e.step(IDLE);
      maxY = Math.max(maxY, e.player.y);
    }
    expect(maxY).toBeGreaterThan(9.0);
  });
});

describe("砖块与道具", () => {
  it("顶问号砖：变成空砖、金币 +1、分数 +200", () => {
    const e = new CloverEngine(flat((b) => b.q(5, 8, "coin")), 0);
    e.player.x = 5.5;
    e.player.y = 4;
    settle(e, 4);
    let sawPop = false;
    for (let i = 0; i < 60; i++) {
      e.step({ ...IDLE, jump: true });
      if (e.items.some((it) => it.kind === "coinPop")) sawPop = true;
    }
    expect(e.tileAt(5, 8)).toBe(T_USED);
    expect(e.coinCount).toBe(1);
    expect(e.score).toBe(200);
    expect(sawPop).toBe(true);
  });

  it("大个子顶碎砖块；小个子只能顶一下", () => {
    const small = new CloverEngine(flat((b) => b.brick(5, 6, 8)), 0);
    small.player.x = 5.5;
    small.player.y = 4;
    settle(small, 4);
    let sawBump = false;
    for (let i = 0; i < 50; i++) {
      small.step({ ...IDLE, jump: true });
      if (small.bumps.size > 0) sawBump = true;
    }
    expect(small.tileAt(5, 8)).toBe(T_BRICK);
    expect(sawBump).toBe(true);

    const big = new CloverEngine(flat((b) => b.brick(5, 6, 8)), 0, { big: true });
    big.player.x = 5.5;
    big.player.y = 4;
    settle(big, 4);
    for (let i = 0; i < 50; i++) big.step({ ...IDLE, jump: true });
    expect(big.tileAt(5, 8)).toBe(0);
    expect(big.score).toBe(50);
  });

  it("顶砖能把站在上面的敌人掀翻", () => {
    const e = new CloverEngine(flat((b) => { b.q(5, 8, "coin"); b.enemy("sprout", 5, 9); }), 0);
    const en = e.enemies[0];
    expect(en.y).toBe(9);
    e.player.x = 5.5;
    e.player.y = 4;
    settle(e, 4);
    for (let i = 0; i < 50 && en.state === "walk"; i++) e.step({ ...IDLE, jump: true });
    expect(en.state === "flip" || en.state === "dead").toBe(true);
  });

  it("星苹果：从小变大 +1000 分；星铃：进入无敌并撞飞敌人", () => {
    const e = new CloverEngine(flat((b) => { b.q(5, 8, "fruit"); b.enemy("sprout", 12, 4); }), 0);
    e.player.x = 5.5;
    e.player.y = 4;
    settle(e, 4);
    for (let i = 0; i < 60; i++) e.step({ ...IDLE, jump: true });
    const fruit = e.items.find((it) => it.kind === "fruit");
    expect(fruit).toBeTruthy();
    // 走过去吃掉
    let got = false;
    for (let i = 0; i < 240 && !got; i++) {
      e.step(e.player.x < fruit!.x ? RIGHT : IDLE);
      if (e.player.big) got = true;
    }
    expect(e.player.big).toBe(true);
    expect(e.score).toBeGreaterThanOrEqual(1000);

    const e2 = new CloverEngine(flat((b) => { b.q(5, 8, "bell"); b.enemy("sprout", 10, 4); }), 0);
    e2.player.x = 5.5;
    e2.player.y = 4;
    settle(e2, 4);
    for (let i = 0; i < 60; i++) e2.step({ ...IDLE, jump: true });
    const bell = e2.items.find((it) => it.kind === "bell");
    expect(bell).toBeTruthy();
    // 直接用状态验证：拾取后 star > 0
    let starred = false;
    for (let i = 0; i < 400 && !starred; i++) {
      const dir = Math.sign((bell?.x ?? 0) - e2.player.x);
      e2.step({ ...IDLE, left: dir < 0, right: dir > 0, jump: false });
      if (e2.player.star > 0) starred = true;
    }
    expect(starred).toBe(true);
  });
});

describe("关卡流程", () => {
  it("碰到旗杆过关：加分、进入 clear，动画结束后 clearDone", () => {
    const e = new CloverEngine(flat((b) => { b.flag = { x: 12, y: 4 }; }), 0);
    for (let i = 0; i < 400 && e.status === "playing"; i++) e.step(RIGHT_RUN);
    expect(e.status).toBe("clear");
    expect(e.flagBonus).toBeGreaterThanOrEqual(1000);
    expect(e.timeBonus).toBeGreaterThan(0);
    for (let i = 0; i < 140; i++) e.step(IDLE);
    expect(e.clearDone).toBe(true);
  });

  it("掉坑：掉一条命并在检查点重生", () => {
    const e = new CloverEngine(
      flat((b) => {
        for (let x = 12; x < 16; x++) for (let j = 0; j < 4; j++) b.set(x, j, 0);
        b.checkpoint(8, 4);
        b.flag = { x: 55, y: 4 };
      }),
      0,
    );
    for (let i = 0; i < 240 && e.status === "playing"; i++) e.step(RIGHT_RUN);
    expect(e.status).toBe("dying");
    expect(e.lives).toBe(2);
    for (let i = 0; i < 120; i++) e.step(IDLE);
    expect(e.status).toBe("playing");
    expect(e.player.x).toBeCloseTo(8.5, 1);
  });

  it("移动平台会带着站在上面的玩家走", () => {
    const e = new CloverEngine(flat((b) => { b.mover(6, 6, 3, 4, 0, 4); b.flag = { x: 55, y: 4 }; }), 0);
    e.player.x = 6;
    e.player.y = 6.1;
    e.player.vy = 0;
    e.player.onGround = false;
    settle(e, 10);
    expect(e.player.onGround).toBe(true);
    const x0 = e.player.x;
    for (let i = 0; i < 100; i++) e.step(IDLE);
    expect(e.player.x).toBeGreaterThan(x0 + 1.5);
    expect(e.player.y).toBeGreaterThan(5.9);
  });

  it("三关关卡数据完整：起点 / 终点有地面，金币与旗杆在界内", () => {
    expect(LEVEL_COUNT).toBe(3);
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const lv = buildLevel(i);
      expect(lv.flag.x).toBeLessThan(lv.width);
      expect(lv.tiles[(lv.flag.y - 1) * lv.width + lv.flag.x]).not.toBe(0);
      expect(lv.tiles[(Math.floor(lv.start.y) - 1) * lv.width + Math.floor(lv.start.x)]).not.toBe(0);
      for (const c of lv.coins) {
        expect(c.x).toBeGreaterThan(0);
        expect(c.x).toBeLessThan(lv.width);
      }
      for (const s of lv.spawns) {
        expect(s.x).toBeGreaterThan(0);
        expect(s.x).toBeLessThan(lv.width);
      }
      // 草地顶面存在
      expect(Array.from(lv.tiles).some((t) => t === T_GRASS)).toBe(true);
      expect(Array.from(lv.tiles).some((t) => t === T_DIRT)).toBe(true);
      expect(Array.from(lv.tiles).filter((t) => t === T_QUESTION).length).toBeGreaterThan(3);
      // 机关落地：弹簧 / 检查点 / 地刺正下方必须是实心方块（不能悬空在坑上）
      for (const s of lv.springs) expect(lv.tiles[Math.floor(s.y - 0.01) * lv.width + Math.floor(s.x)], `spring ${lv.id} @${s.x}`).not.toBe(0);
      for (const c of lv.checkpoints) expect(lv.tiles[Math.floor(c.y - 0.01) * lv.width + Math.floor(c.x)], `checkpoint ${lv.id} @${c.x}`).not.toBe(0);
      for (const s of lv.spikes) expect(lv.tiles[Math.floor(s.y - 0.01) * lv.width + Math.floor(s.x)], `spike ${lv.id} @${s.x}`).not.toBe(0);
    }
  });

  it("方块行必须是整数格（小数行会被 Uint8Array 静默丢弃）；1-3 修复过的浮台确实存在", () => {
    const b = new Builder("t", "T", "T", "day", 10, 300);
    expect(() => b.plat(2, 4, 7.5)).toThrow();
    const lv = buildLevel(2);
    for (const [x, j] of [[14, 6], [18, 8], [19, 8], [22, 9], [90, 11], [94, 12], [95, 12], [98, 11]] as const) {
      expect(lv.tiles[j * lv.width + x], `1-3 platform tile (${x}, ${j})`).toBe(T_PLATFORM);
    }
  });
});

/** 从 (x, y) 落地站好后只按右（行走）出发，被弹簧弹起，返回最终站立位置或 null（掉落） */
function springRide(levelIndex: number, x: number, y: number): { x: number; y: number } | null {
  const e = new CloverEngine(buildLevel(levelIndex), levelIndex);
  e.player.x = x;
  e.player.y = y;
  e.player.onGround = false;
  for (let i = 0; i < 20; i++) e.step(IDLE);
  expect(e.player.onGround).toBe(true);
  let leftGround = false;
  for (let i = 0; i < 240; i++) {
    e.step(RIGHT);
    if (e.player.vy > 10) leftGround = true;
    if (leftGround && e.player.onGround) return { x: e.player.x, y: e.player.y };
    if (e.player.y < -2) return null;
  }
  return null;
}

describe("关卡可达性回归", () => {
  it("1-1 地面延伸到弹簧下方：行走踩弹簧能落上高砖台 (132..139, 顶面 y=10)", () => {
    const land = springRide(0, 129.6, 4);
    expect(land).not.toBeNull();
    expect(land!.y).toBe(10);
    expect(land!.x).toBeGreaterThan(132);
    expect(land!.x).toBeLessThan(140);
  });

  it("1-2 行走踩弹簧 (75) 能落上高台 (79..84, 顶面 y=10)", () => {
    const land = springRide(1, 74.6, 4);
    expect(land).not.toBeNull();
    expect(land!.y).toBe(10);
    expect(land!.x).toBeGreaterThan(78.5);
    expect(land!.x).toBeLessThan(85);
  });

  it("1-3 行走踩弹簧 (77) 能落上高台 (81..84, 顶面 y=9)", () => {
    const land = springRide(2, 76.6, 6);
    expect(land).not.toBeNull();
    expect(land!.y).toBe(9);
    expect(land!.x).toBeGreaterThan(80.5);
    expect(land!.x).toBeLessThan(85);
  });
});
