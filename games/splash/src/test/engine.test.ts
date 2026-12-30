import { describe, expect, it } from "vitest";
import { decideBot } from "../game/bot";
import {
  COMBO_WINDOW,
  INITIAL_SPEED,
  INVULN_TIME,
  JUMP_V,
  GRAVITY,
  LANE_XS,
  MAX_HEARTS,
  MAX_SPEED,
  MIN_SPEED,
  OBSTACLE_SPECS,
  SLIDE_DRAG,
  SLIDE_GRAVITY,
  SPEED_TIERS,
  STAR_POINTS,
  TIER_HYSTERESIS,
  comboMult,
  cruiseSpeedAt,
  tierForSpeed,
  tierProgress,
} from "../game/constants";
import { SplashEngine } from "../game/engine";
import { FULL_ROW_PATTERNS, generateRow, mulberry32 } from "../game/spawner";
import { BANK_MAX, TRACK_DROP, TRACK_PERIOD, bankAt, curveXAt, heightAt, slopeAt, slopeSinAt } from "../game/track";
import type { GameEvent, ObstacleEntity, PickupEntity } from "../game/types";

const TICK = 1 / 60;

function silence(e: SplashEngine): void {
  (e as unknown as { nextRowAt: number }).nextRowAt = 1e9;
  e.obstacles = [];
  e.pickups = [];
}

function obstacle(kind: ObstacleEntity["kind"], lane: number, z: number): ObstacleEntity {
  return { id: 900 + lane, kind, lane, x: LANE_XS[lane], z, hit: false, seed: 1 };
}

function pickup(kind: PickupEntity["kind"], lane: number, z: number, y = 1.02): PickupEntity {
  return { id: 800 + lane, kind, lane, x: LANE_XS[lane], y, z, taken: false, seed: 2 };
}

function run(e: SplashEngine, seconds: number, onTick?: (i: number) => void): void {
  const steps = Math.round(seconds / TICK);
  for (let i = 0; i < steps; i += 1) {
    onTick?.(i);
    e.update(TICK);
  }
}

describe("spawner · 公平性与节奏", () => {
  it("前 3 行固定教学：圆环居中 → 浮标居中 → 路障右侧", () => {
    const rng = mulberry32(99);
    const r0 = generateRow({ rowIndex: 0, arrivalDistance: 46, speed: 16, rng });
    const r1 = generateRow({ rowIndex: 1, arrivalDistance: 62, speed: 16, rng });
    const r2 = generateRow({ rowIndex: 2, arrivalDistance: 77, speed: 16, rng });
    expect(r0.obstacles).toEqual([{ kind: "ring", lane: 1 }]);
    expect(r0.pickups.filter((p) => p.kind === "starfish").length).toBeGreaterThanOrEqual(5);
    expect(r0.pickups.every((p) => p.lane === 1)).toBe(true);
    expect(r1.obstacles).toEqual([{ kind: "buoy", lane: 1 }]);
    expect(r1.pickups.every((p) => p.lane === 0 && p.kind === "starfish")).toBe(true);
    expect(r2.obstacles).toEqual([{ kind: "barricade", lane: 2 }]);
    expect(r2.pickups.every((p) => p.lane === 0 && p.kind === "starfish")).toBe(true);
    for (const r of [r0, r1, r2]) expect(r.gap).toBeGreaterThanOrEqual(12.5);
  });

  it("任意一行都留有安全路线：至少一条车道为空或只有可跳过的圆环 / 路障", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = mulberry32(seed * 7919);
      let dist = 46;
      let speed = INITIAL_SPEED;
      let prev: string | undefined;
      for (let row = 0; row < 300; row += 1) {
        const r = generateRow({ rowIndex: row, arrivalDistance: dist, speed, rng, prevPattern: prev });
        const blocked = new Set(r.obstacles.filter((o) => o.kind === "buoy").map((o) => o.lane));
        // 三条道都被浮标封死是不可能的
        expect(blocked.size).toBeLessThan(3);
        // 若整行三车道都有障碍，允许；但至少存在一条道是空 / 低障碍
        const laneKinds: string[][] = [[], [], []];
        for (const o of r.obstacles) laneKinds[o.lane].push(o.kind);
        const safeLane = laneKinds.some((k) => k.length === 0 || (k.length === 1 && k[0] !== "buoy"));
        expect(safeLane).toBe(true);
        // 禁止连续两行强制起跳
        if (prev && FULL_ROW_PATTERNS.has(prev)) expect(FULL_ROW_PATTERNS.has(r.pattern)).toBe(false);
        // 地面海星轨迹不放在有障碍的车道
        for (const p of r.pickups) {
          if (p.kind === "duck" || p.y < 1.3) {
            const obstacleLanes = r.obstacles.filter((o) => o.lane === p.lane && Math.abs(p.zOff) < 6).map((o) => o.kind);
            if (!r.pickups.some((q) => q.zOff > 2 && Math.abs(q.zOff) < 4)) expect(obstacleLanes.length).toBe(0);
          }
        }
        // 行距随速度提高，仍保留最小反应空间
        expect(r.gap).toBeGreaterThanOrEqual(12.5);
        expect(r.gap / speed).toBeGreaterThan(0.5);
        // 收集物不会钻到下一行障碍身后（预留 2.5 m 余量）
        for (const p of r.pickups) expect(p.zOff).toBeGreaterThan(-r.gap + 2.4);
        dist += r.gap;
        speed = cruiseSpeedAt(dist);
        prev = r.pattern;
      }
    }
  });

  it("同一种子输出完全可复现", () => {
    const a = mulberry32(123456);
    const b = mulberry32(123456);
    for (let i = 0; i < 60; i += 1) {
      const ra = generateRow({ rowIndex: 3 + i, arrivalDistance: 100 + i * 16, speed: 20, rng: a, prevPattern: "single" });
      const rb = generateRow({ rowIndex: 3 + i, arrivalDistance: 100 + i * 16, speed: 20, rng: b, prevPattern: "single" });
      expect(ra).toEqual(rb);
    }
  });

  it("高距离会解锁全部组合并出现金鸭", () => {
    const patterns = new Set<string>();
    let ducks = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const rng = mulberry32(seed * 104729);
      let dist = 600;
      for (let i = 0; i < 120; i += 1) {
        const r = generateRow({ rowIndex: 50 + i, arrivalDistance: dist, speed: 26, rng });
        patterns.add(r.pattern);
        ducks += r.pickups.filter((p) => p.kind === "duck").length;
        dist += r.gap;
      }
    }
    for (const name of ["single", "doubleBuoys", "ringDuo", "mixedPair", "barricadeDouble", "ringCorridor", "ringRow", "jumpCorridor", "fullBarricade"]) {
      expect(patterns.has(name)).toBe(true);
    }
    expect(ducks).toBeGreaterThan(0);
  });
});

describe("track · 弯道与坡度", () => {
  it("坡度始终向下，一个周期后高度精确下降 TRACK_DROP 且全程严格下降", () => {
    for (let s = 0; s <= TRACK_PERIOD; s += 1) expect(slopeAt(s)).toBeGreaterThan(0.03);
    expect(heightAt(0)).toBeCloseTo(0, 6);
    expect(heightAt(TRACK_PERIOD)).toBeCloseTo(-TRACK_DROP, 6);
    expect(heightAt(TRACK_PERIOD + 73.5) - heightAt(73.5)).toBeCloseTo(-TRACK_DROP, 6);
    let prev = heightAt(0);
    for (let s = 2; s <= 720; s += 2) {
      const h = heightAt(s);
      expect(h).toBeLessThan(prev);
      prev = h;
    }
  });

  it("中心线、坡度与弯道倾斜以 TRACK_PERIOD 为周期；弯道左右摆动并双向倾斜", () => {
    for (const s of [0, 37, 111.1, 200.5]) {
      expect(curveXAt(s + TRACK_PERIOD)).toBeCloseTo(curveXAt(s), 6);
      expect(slopeAt(s + TRACK_PERIOD)).toBeCloseTo(slopeAt(s), 6);
      expect(bankAt(s + TRACK_PERIOD)).toBeCloseTo(bankAt(s), 6);
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;
    for (let s = 0; s < TRACK_PERIOD; s += 1) {
      minX = Math.min(minX, curveXAt(s));
      maxX = Math.max(maxX, curveXAt(s));
      minB = Math.min(minB, bankAt(s));
      maxB = Math.max(maxB, bankAt(s));
    }
    // 明显的左右弯道（横向摆幅 > 25 m）与左右两个方向的压弯倾斜
    expect(maxX - minX).toBeGreaterThan(25);
    expect(minB).toBeLessThan(-0.1);
    expect(maxB).toBeGreaterThan(0.1);
    expect(Math.max(Math.abs(minB), Math.abs(maxB))).toBeLessThanOrEqual(BANK_MAX + 1e-9);
  });
});

describe("constants · 重力速度与连击倍率", () => {
  it("重力滑行：陡坡加速、缓坡减速并守住上下限", () => {
    // 一圈里约 192 m 处最陡（> 0.28），约 320 m 处最缓（< 0.05）
    expect(slopeAt(192)).toBeGreaterThan(0.28);
    expect(slopeAt(320)).toBeLessThan(0.05);
    // 陡坡：从 MIN_SPEED 出发 2 秒加速到 24 m/s 以上
    let v = MIN_SPEED;
    for (let i = 0; i < 120; i += 1) {
      v = Math.max(MIN_SPEED, Math.min(MAX_SPEED, v + (SLIDE_GRAVITY * slopeSinAt(192) - SLIDE_DRAG * (v - MIN_SPEED)) * (1 / 60)));
    }
    expect(v).toBeGreaterThan(24);
    expect(v).toBeLessThanOrEqual(MAX_SPEED);
    // 缓坡：从 30 m/s 出发 4 秒回落到 22 m/s 以下，但不低于 MIN_SPEED
    let w = 30;
    for (let i = 0; i < 240; i += 1) {
      w = Math.max(MIN_SPEED, Math.min(MAX_SPEED, w + (SLIDE_GRAVITY * slopeSinAt(320) - SLIDE_DRAG * (w - MIN_SPEED)) * (1 / 60)));
    }
    expect(w).toBeLessThan(22);
    expect(w).toBeGreaterThanOrEqual(MIN_SPEED - 1e-9);
    // 终端速度估计：陡坡高、缓坡低、不超过上限
    expect(cruiseSpeedAt(192)).toBeGreaterThan(cruiseSpeedAt(320));
    expect(cruiseSpeedAt(192)).toBeLessThanOrEqual(MAX_SPEED);
  });

  it("速度档按瞬时速度带滞回升降，进度单调", () => {
    expect(tierForSpeed(0)).toBe(0);
    expect(tierForSpeed(SPEED_TIERS[1].at - 0.01)).toBe(0);
    expect(tierForSpeed(SPEED_TIERS[1].at)).toBe(1);
    expect(tierForSpeed(SPEED_TIERS[3].at + 99)).toBe(3);
    // 滞回：略低于阈值仍保持档位，跌破阈值 − HYSTERESIS 才降档
    expect(tierForSpeed(SPEED_TIERS[2].at - 0.3, 2)).toBe(2);
    expect(tierForSpeed(SPEED_TIERS[2].at - TIER_HYSTERESIS - 0.01, 2)).toBeLessThan(2);
    expect(tierProgress(SPEED_TIERS[1].at, 1)).toBe(0);
    expect(tierProgress(SPEED_TIERS[2].at, 1)).toBe(1);
    expect(tierProgress(SPEED_TIERS[3].at + 10, 3)).toBe(1);
    expect(tierProgress((SPEED_TIERS[1].at + SPEED_TIERS[2].at) / 2, 1)).toBeCloseTo(0.5, 5);
  });

  it("连击倍率 1 → 1.5 → 2 → 2.5 → 3", () => {
    expect(comboMult(0)).toBe(1);
    expect(comboMult(2)).toBe(1);
    expect(comboMult(3)).toBe(1.5);
    expect(comboMult(6)).toBe(2);
    expect(comboMult(10)).toBe(2.5);
    expect(comboMult(15)).toBe(3);
    expect(comboMult(99)).toBe(3);
  });
});

describe("engine · 基础操作", () => {
  it("初始菜单态，start 后进入游戏并重置所有计数", () => {
    const e = new SplashEngine(1);
    expect(e.status).toBe("menu");
    expect(e.update(TICK)).toBeUndefined();
    e.start(42);
    expect(e.status).toBe("playing");
    expect(e.hearts).toBe(MAX_HEARTS);
    expect(e.score).toBe(0);
    expect(e.distance).toBe(0);
    expect(e.snapshot().seed).toBe(42);
    expect(e.obstacles.length).toBeGreaterThan(0);
    expect(e.pickups.length).toBeGreaterThan(0);
    expect(e.pickups[0].z).toBeLessThan(-40);
  });

  it("左右变道在边界处被拒绝，空中也可以转向", () => {
    const e = new SplashEngine(1);
    e.start(1);
    silence(e);
    expect(e.action("left")).toBe(true);
    expect(e.player.lane).toBe(0);
    expect(e.action("left")).toBe(false);
    expect(e.player.lane).toBe(0);
    e.action("jump");
    expect(e.action("right")).toBe(true);
    expect(e.player.lane).toBe(1);
    expect(e.action("right")).toBe(true);
    expect(e.player.lane).toBe(2);
    expect(e.action("right")).toBe(false);
    expect(e.player.grounded).toBe(false);
  });

  it("单次跳跃顶点约 1.92 m、滞空约 0.8 s，并发出 jump / land 事件", () => {
    const e = new SplashEngine(1);
    const events: GameEvent[] = [];
    e.subscribe((ev) => events.push(ev));
    e.start(1);
    silence(e);
    e.action("jump");
    let apex = 0;
    let air = 0;
    while (!e.player.grounded && air < 2) {
      e.update(TICK);
      air += TICK;
      apex = Math.max(apex, e.player.y);
    }
    expect(apex).toBeGreaterThan(1.86);
    expect(apex).toBeLessThan(1.98);
    expect(air).toBeGreaterThan(0.74);
    expect(air).toBeLessThan(0.86);
    expect((JUMP_V * JUMP_V) / (2 * GRAVITY)).toBeCloseTo(1.92, 5);
    expect(events.some((ev) => ev.type === "jump")).toBe(true);
    const land = events.find((ev) => ev.type === "land");
    expect(land && land.type === "land" ? land.heavy : false).toBe(true);
  });

  it("空中提前按跳进入缓冲，落地瞬间自动二段起跳", () => {
    const e = new SplashEngine(1);
    const events: GameEvent[] = [];
    e.subscribe((ev) => events.push(ev));
    e.start(1);
    silence(e);
    e.action("jump");
    // 接近落地时（约 0.7 s 后）按跳
    run(e, 0.7);
    expect(e.player.grounded).toBe(false);
    e.action("jump");
    run(e, 0.5);
    expect(events.filter((ev) => ev.type === "jump").length).toBe(2);
    expect(events.filter((ev) => ev.type === "land").length).toBe(1);
  });
});

describe("engine · 收集、碰撞与计分", () => {
  it("地面海星沿路收集并升级倍率", () => {
    const e = new SplashEngine(1);
    const events: GameEvent[] = [];
    e.subscribe((ev) => events.push(ev));
    e.start(1);
    silence(e);
    e.pickups = [pickup("starfish", 1, -3), pickup("starfish", 1, -2), pickup("starfish", 1, -1)];
    run(e, 0.5);
    expect(e.starfish).toBe(3);
    expect(e.combo).toBe(3);
    expect(e.maxCombo).toBe(3);
    expect(e.comboTimer).toBeGreaterThan(0);
    expect(e.comboTimer).toBeLessThanOrEqual(COMBO_WINDOW);
    expect(e.pickupScore).toBe(STAR_POINTS + STAR_POINTS + Math.round(STAR_POINTS * 1.5));
    expect(e.score).toBe(Math.floor(e.distance) + e.pickupScore);
    const collects = events.filter((ev) => ev.type === "collect");
    expect(collects.length).toBe(3);
    const last = collects[2];
    expect(last.type === "collect" && last.mult === 1.5 && last.points === 15).toBe(true);
  });

  it("连击窗口超时后连击清零并发出 combo-lost", () => {
    const e = new SplashEngine(1);
    const events: GameEvent[] = [];
    e.subscribe((ev) => events.push(ev));
    e.start(1);
    silence(e);
    e.pickups = [pickup("starfish", 1, -1.5)];
    run(e, 0.2);
    expect(e.combo).toBe(1);
    run(e, COMBO_WINDOW + 0.2);
    expect(e.combo).toBe(0);
    expect(events.some((ev) => ev.type === "combo-lost")).toBe(true);
  });

  it("金鸭 +100 分并恢复 1 颗爱心（不超过 3 颗）", () => {
    const e = new SplashEngine(1);
    e.start(1);
    silence(e);
    e.hearts = 1;
    e.pickups = [pickup("duck", 1, -2, 1.12)];
    run(e, 0.25);
    expect(e.hearts).toBe(2);
    expect(e.ducks).toBe(1);
    expect(e.pickupScore).toBe(100);
    silence(e);
    e.hearts = 3;
    e.pickups = [pickup("duck", 1, -2, 1.12)];
    run(e, 0.25);
    expect(e.hearts).toBe(3);
    expect(e.ducks).toBe(2);
    expect(e.pickupScore).toBe(200);
  });

  it("撞上浮标扣 1 心、清空连击并进入无敌；同一障碍不再重复扣血", () => {
    const e = new SplashEngine(1);
    const events: GameEvent[] = [];
    e.subscribe((ev) => events.push(ev));
    e.start(1);
    silence(e);
    e.combo = 7;
    e.comboTimer = 2;
    e.obstacles = [obstacle("buoy", 1, -3)];
    run(e, 0.4);
    expect(e.hearts).toBe(2);
    expect(e.combo).toBe(0);
    expect(e.player.invuln).toBeGreaterThan(0);
    expect(e.player.invuln).toBeLessThanOrEqual(INVULN_TIME);
    expect(e.obstacles[0].hit).toBe(true);
    expect(events.filter((ev) => ev.type === "hit").length).toBe(1);
    // 待在原地也不应再掉血
    run(e, 2.0);
    expect(e.hearts).toBe(2);
    expect(e.player.invuln).toBe(0);
  });

  it("在无敌时间内穿过另一枚浮标不扣血", () => {
    const e = new SplashEngine(1);
    e.start(1);
    silence(e);
    e.obstacles = [obstacle("buoy", 1, -2), obstacle("buoy", 1, -14)];
    run(e, 0.25);
    expect(e.hearts).toBe(2);
    e.obstacles.push(obstacle("buoy", 1, -2));
    run(e, 0.3);
    expect(e.hearts).toBe(2);
  });

  it("起跳可以越过圆环与路障（不扣血）", () => {
    for (const kind of ["ring", "barricade"] as const) {
      const e = new SplashEngine(1);
      e.start(1);
      silence(e);
      e.obstacles = [obstacle(kind, 1, -5)];
      // 跑到离圆环中心约 0.42 s 路程时起跳
      let jumped = false;
      run(e, 0.7, () => {
        const o = e.obstacles[0];
        if (o && !jumped && -o.z / e.speed <= 0.42) {
          e.action("jump");
          jumped = true;
        }
      });
      expect(jumped).toBe(true);
      expect(e.hearts).toBe(MAX_HEARTS);
    }
  });

  it("跳得够高时极限越过浮标，站着不动则撞上", () => {
    const ok = new SplashEngine(1);
    ok.start(1);
    silence(ok);
    ok.obstacles = [obstacle("buoy", 1, -5)];
    run(ok, 0.7, () => {
      const o = ok.obstacles[0];
      if (o && ok.player.grounded && !o.hit && -o.z / ok.speed <= 0.42) ok.action("jump");
    });
    expect(ok.hearts).toBe(MAX_HEARTS);

    const bad = new SplashEngine(1);
    bad.start(1);
    silence(bad);
    bad.obstacles = [obstacle("buoy", 1, -3)];
    run(bad, 0.4);
    expect(bad.hearts).toBe(2);
  });

  it("心数归零进入 over、触发 onGameOver，慢动作期间世界继续滑行", () => {
    const e = new SplashEngine(1);
    let overCalls = 0;
    let lastScore = -1;
    e.onGameOver = (snap) => {
      overCalls += 1;
      lastScore = snap.score;
    };
    const events: GameEvent[] = [];
    e.subscribe((ev) => events.push(ev));
    e.start(1);
    silence(e);
    e.hearts = 1;
    e.obstacles = [obstacle("barricade", 1, -3)];
    run(e, 0.5);
    expect(e.status).toBe("over");
    expect(e.hearts).toBe(0);
    expect(overCalls).toBe(1);
    expect(lastScore).toBe(e.score);
    expect(events.some((ev) => ev.type === "crash")).toBe(true);
    const z0 = e.obstacles[0].z;
    const travel0 = e.travel;
    run(e, 0.1);
    expect(e.obstacles[0].z).toBeGreaterThan(z0);
    expect(e.travel).toBeGreaterThan(travel0);
    // 结算后不接受输入
    const laneBefore = e.player.lane;
    expect(e.action("left")).toBe(false);
    expect(e.player.lane).toBe(laneBefore);
    expect(overCalls).toBe(1);
  });

  it("缓坡起步慢慢加速，陡坡段重力冲刺提升速度档；上缓坡后降档但保留最高档", () => {
    const e = new SplashEngine(1);
    const events: GameEvent[] = [];
    e.subscribe((ev) => events.push(ev));
    e.start(1);
    silence(e);
    expect(e.speed).toBe(INITIAL_SPEED);
    run(e, 2.5);
    // 起步缓坡：比初始快，但还没到最高档
    expect(e.speed).toBeGreaterThan(INITIAL_SPEED + 2);
    expect(e.maxSpeedTier).toBeLessThan(3);
    expect(events.filter((ev) => ev.type === "speedup").length).toBeGreaterThanOrEqual(1);
    // 切到陡坡段（约 192 m 处）：重力冲刺到 28 m/s 以上，速度档升到最高档
    e.distance = 176;
    e.speed = 21;
    run(e, 3);
    expect(e.speed).toBeGreaterThan(SPEED_TIERS[3].at);
    expect(e.speed).toBeLessThanOrEqual(MAX_SPEED);
    expect(e.speedTier).toBe(3);
    expect(e.maxSpeedTier).toBe(3);
    const names = events.filter((ev) => ev.type === "speedup").map((ev) => (ev.type === "speedup" ? ev.name : ""));
    expect(names[names.length - 1]).toBe(SPEED_TIERS[3].name);
    // 切到缓坡段（约 320 m 处）：速度回落、速度档带滞回下降，但最高档保留
    e.distance = 300;
    e.speed = 26;
    e.speedTier = 2;
    run(e, 4);
    expect(e.speed).toBeLessThan(23);
    expect(e.speedTier).toBeLessThan(2);
    expect(e.maxSpeedTier).toBe(3);
  });
});

describe("bot · 长局自动试玩", () => {
  it("自动试玩机器人能靠转向与起跳存活 240 秒以上（多种子）", () => {
    for (const seed of [1, 7, 2026, 88421]) {
      const e = new SplashEngine(seed);
      e.start(seed);
      let events = 0;
      e.subscribe(() => {
        events += 1;
      });
      const seen = { speedups: 0, jumps: 0, hits: 0, collects: 0 };
      e.subscribe((ev) => {
        if (ev.type === "speedup") seen.speedups += 1;
        else if (ev.type === "jump") seen.jumps += 1;
        else if (ev.type === "hit") seen.hits += 1;
        else if (ev.type === "collect") seen.collects += 1;
      });
      let time = 0;
      while (e.status === "playing" && time < 240) {
        const act = decideBot(e);
        if (act) e.action(act);
        e.update(TICK);
        time += TICK;
      }
      // 机器人应当至少跑完 3000 m（240 s 平均 20+ m/s），拿到大量海星，并触发速度档
      expect(e.status, `seed ${seed} died at ${time.toFixed(1)}s distance ${e.distance.toFixed(0)}`).toBe("playing");
      expect(e.distance).toBeGreaterThan(2800);
      expect(e.starfish).toBeGreaterThan(100);
      expect(e.maxCombo).toBeGreaterThan(30);
      expect(seen.speedups).toBeGreaterThanOrEqual(3);
      expect(seen.jumps).toBeGreaterThan(20);
      expect(seen.hits).toBe(0);
      expect(events).toBeGreaterThan(100);
      expect(e.score).toBeGreaterThan(e.distance);
    }
  });

  it("机器人面对强制起跳走廊（浮标-圆环-浮标）会变道到中路并起跳通过", () => {
    const e = new SplashEngine(3);
    e.start(3);
    silence(e);
    e.player.lane = 0;
    e.player.x = LANE_XS[0];
    e.obstacles = [obstacle("buoy", 0, -14), obstacle("ring", 1, -14), obstacle("buoy", 2, -14)];
    run(e, 1.2, () => {
      const act = decideBot(e);
      if (act) e.action(act);
    });
    expect(e.hearts).toBe(MAX_HEARTS);
    expect(e.player.lane).toBe(1);
    expect(OBSTACLE_SPECS.ring.height).toBeLessThan(OBSTACLE_SPECS.buoy.height);
  });
});
