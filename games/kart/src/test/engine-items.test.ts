import { describe, expect, it } from "vitest";
import { RaceEngine, engineResultRows } from "../game/engine";
import { PLACE_POINTS } from "../game/data";
import type { DriveInput, SimEvent } from "../game/physics";
import { getTrackRuntime } from "../game/runtime";
import type { ItemId } from "../game/items";

function makeEngine(track = "sunny-meadow", cc: 50 | 100 | 150 = 100): RaceEngine {
  const tr = getTrackRuntime(track);
  const e = new RaceEngine({ tr, cc, playerCharId: "fox", seed: 4242, aiSkill: 0.8 });
  e.start();
  return e;
}

function drive(over: Partial<DriveInput> = {}): DriveInput {
  return { throttle: 1, brake: false, steer: 0, drift: false, driftPressed: false, itemPressed: false, ...over };
}

function tick(e: RaceEngine, n = 1, input: DriveInput = drive()): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < n; i++) {
    e.update(1 / 60, i === 0 ? input : { ...input, itemPressed: false, driftPressed: false });
    all.push(...e.drainEvents());
  }
  return all;
}

function give(e: RaceEngine, item: ItemId, count = 1): void {
  const p = e.racers[0];
  p.item = item;
  p.itemCount = item === "triple" ? count : 1;
  p.itemUseCool = 0;
  p.roulette = 0;
  p.rollItem = null;
}

function useItem(e: RaceEngine, item: ItemId, count = 1): SimEvent[] {
  give(e, item, count);
  return tick(e, 1, drive({ itemPressed: true }));
}

describe("比赛引擎：拾取物与赛道机关", () => {
  it("穿过道具箱进入轮盘并抽到道具", () => {
    const e = makeEngine();
    const tr = e.tr;
    const box = tr.boxes[0];
    const p = e.racers[0];
    p.dist = box.s - 2.2;
    p.x = box.x;
    p.speed = 30;
    const ev1 = tick(e, 6);
    expect(ev1.some((x) => x.type === "box" && x.racer === 0)).toBe(true);
    expect(e.boxT[0]).toBeGreaterThan(0);
    expect(p.roulette).toBeGreaterThan(0);
    expect(p.item).toBeNull();
    const ev2 = tick(e, 70);
    expect(ev2.some((x) => x.type === "itemGet" && x.racer === 0)).toBe(true);
    expect(p.item).not.toBeNull();
    expect(p.itemCount).toBe(p.item === "triple" ? 3 : 1);
    tick(e, 90);
    expect(e.boxT[0]).toBeLessThanOrEqual(0); // 2.4 秒后重生
  });

  it("已有道具时穿过道具箱不再抽新道具", () => {
    const e = makeEngine();
    const box = e.tr.boxes[1];
    const p = e.racers[0];
    give(e, "mushroom");
    p.dist = box.s - 1.5;
    p.x = box.x;
    p.speed = 30;
    tick(e, 6);
    expect(p.item).toBe("mushroom");
    expect(p.roulette).toBe(0);
  });

  it("拾取金币增加金币数并进入 9 秒冷却", () => {
    const e = makeEngine();
    const tr = e.tr;
    const coin = tr.coins[3];
    const p = e.racers[0];
    p.dist = coin.s - 1.8;
    p.x = coin.x;
    p.speed = 30;
    const ev = tick(e, 8);
    expect(ev.some((x) => x.type === "coin" && x.racer === 0)).toBe(true);
    expect(p.coins).toBe(1);
    expect(e.coinOn[3]).toBe(false);
    expect(e.coinT[3]).toBeGreaterThan(7);
    tick(e, 60 * 9 + 10);
    expect(e.coinOn[3]).toBe(true);
  });

  it("金币上限为 10，超出不再增加", () => {
    const e = makeEngine();
    const tr = e.tr;
    const p = e.racers[0];
    p.coins = 10;
    const coin = tr.coins[10];
    p.dist = coin.s - 1.8;
    p.x = coin.x;
    p.speed = 30;
    tick(e, 8);
    expect(p.coins).toBe(10);
    expect(p.coinsTotal).toBe(1);
  });

  it("踩中加速带触发涡轮", () => {
    const e = makeEngine();
    const b = e.tr.boosts[0];
    const p = e.racers[0];
    p.dist = b.s - 2.0;
    p.x = b.x;
    p.speed = 22;
    const ev = tick(e, 8);
    expect(ev.some((x) => x.type === "boostPad" && x.racer === 0)).toBe(true);
    expect(p.boostTime).toBeGreaterThan(0.8);
  });

  it("加速带只在横向范围内生效", () => {
    const e = makeEngine();
    const b = e.tr.boosts[0];
    const p = e.racers[0];
    const side = b.x > 0 ? -1 : 1;
    p.dist = b.s - 2.0;
    p.x = b.x + side * 4.5;
    p.speed = 22;
    const ev = tick(e, 8);
    expect(ev.some((x) => x.type === "boostPad" && x.racer === 0)).toBe(false);
  });

  it("穿过跳台腾空并（滑翔跳台）展开滑翔翼", () => {
    const e = makeEngine();
    const ramp = e.tr.ramps.find((r) => r.glider)!;
    const p = e.racers[0];
    p.dist = ramp.s - 2.0;
    p.x = 0;
    p.speed = 30;
    const ev = tick(e, 6);
    expect(ev.some((x) => x.type === "ramp" && x.racer === 0 && x.glider)).toBe(true);
    expect(p.airborne).toBe(true);
    tick(e, 50);
    expect(p.glider).toBe(true);
    expect(p.yOff).toBeGreaterThan(0.3);
  });
});

describe("比赛引擎：道具效果", () => {
  it("涡轮菇立即加速并消耗", () => {
    const e = makeEngine();
    const p = e.racers[0];
    p.speed = 25;
    const ev = useItem(e, "mushroom");
    expect(ev.some((x) => x.type === "itemUse" && x.racer === 0 && x.item === "mushroom")).toBe(true);
    expect(p.item).toBeNull();
    expect(p.boostTime).toBeGreaterThan(1.0);
    expect(p.speed).toBeGreaterThan(25);
  });

  it("三连涡轮分三次使用，全部用完才清空", () => {
    const e = makeEngine();
    const p = e.racers[0];
    give(e, "triple", 3);
    tick(e, 1, drive({ itemPressed: true }));
    expect(p.item).toBe("triple");
    expect(p.itemCount).toBe(2);
    expect(p.boostTime).toBeGreaterThan(0.8);
    // 冷却中再按无效
    tick(e, 1, drive({ itemPressed: true }));
    expect(p.itemCount).toBe(2);
    tick(e, 30);
    tick(e, 1, drive({ itemPressed: true }));
    expect(p.itemCount).toBe(1);
    tick(e, 35);
    tick(e, 1, drive({ itemPressed: true }));
    expect(p.item).toBeNull();
    expect(p.itemCount).toBe(0);
  });

  it("无敌星提供加速、无敌并保护玩家不受陷阱与落雷影响", () => {
    const e = makeEngine();
    const p = e.racers[0];
    p.speed = 25;
    const ev = useItem(e, "star");
    expect(ev.some((x) => x.type === "starStart" && x.racer === 0)).toBe(true);
    expect(p.starTime).toBeGreaterThan(7);
    expect(p.boostTime).toBeGreaterThan(0.3);
    // 在脚下放一个已激活的果冻陷阱
    const hz = { id: 999, owner: 1, dist: p.dist + 0.3, x: p.x, life: 20, arm: 0 };
    e.hazards.push(hz);
    tick(e, 5);
    expect(p.spinTime).toBe(0);
    expect(e.hazards.length).toBe(1);
    // 其他车手的落雷也不会命中
    const other = e.racers[2];
    give(e, "bolt");
    // 解除玩家星状态前先确认：让 2 号车手使用闪电（直接调用引擎更新，它按自己顺序释放）
    other.item = "bolt";
    other.itemUseCool = 0;
    other.aiItemT = -10;
    p.starTime = 5;
    tick(e, 3);
    expect(p.spinTime).toBe(0);
  });

  it("闪电风暴击中其余全部车手：转圈、触电、掉落道具", () => {
    const e = makeEngine();
    e.racers[1].item = "mushroom";
    e.racers[2].item = "star";
    e.racers[3].coins = 5;
    const ev = useItem(e, "bolt");
    const strikes = ev.filter((x) => x.type === "boltStrike");
    expect(strikes.length).toBe(7);
    expect(strikes.every((x) => x.other === 0)).toBe(true);
    for (let i = 1; i < e.racers.length; i++) {
      const r = e.racers[i];
      expect(r.spinTime).toBeGreaterThan(0.5);
      expect(r.shockTime).toBeGreaterThan(2);
      expect(r.item).toBeNull();
    }
    expect(e.racers[0].spinTime).toBe(0);
    expect(e.racers[0].item).toBeNull();
    expect(e.racers[3].coins).toBe(2);
  });

  it("超级喇叭震飞附近对手并清除附近陷阱与飞行道具", () => {
    const e = makeEngine();
    const p = e.racers[0];
    const near = e.racers[1];
    const far = e.racers[2];
    near.dist = p.dist + 4;
    near.x = p.x;
    near.invuln = 0;
    near.starTime = 0;
    far.dist = p.dist + 40;
    far.x = 0;
    e.hazards.push({ id: 901, owner: 1, dist: p.dist + 5, x: p.x, life: 20, arm: 1 });
    e.hazards.push({ id: 902, owner: 1, dist: p.dist + 60, x: 0, life: 20, arm: 1 });
    e.projectiles.push({ id: 903, kind: "bouncer", owner: 1, dist: p.dist + 10, x: p.x, vx: 0, speed: 10, target: -1, life: 4, bounces: 0, age: 1 });
    e.projectiles.push({ id: 904, kind: "bouncer", owner: 1, dist: p.dist + 90, x: 0, vx: 0, speed: 10, target: -1, life: 4, bounces: 0, age: 1 });
    const ev = useItem(e, "horn");
    expect(ev.some((x) => x.type === "horn" && x.racer === 0)).toBe(true);
    expect(near.spinTime).toBeGreaterThan(0.3);
    expect(far.spinTime).toBe(0);
    expect(e.hazards.map((h) => h.id)).toEqual([902]);
    expect(e.projectiles.map((x) => x.id)).toEqual([904]);
  });

  it("果冻陷阱丢在身后，对手踩中会打滑并被消耗", () => {
    const e = makeEngine();
    const p = e.racers[0];
    p.speed = 25;
    const ev = useItem(e, "slick");
    expect(ev.some((x) => x.type === "itemUse" && x.item === "slick")).toBe(true);
    expect(e.hazards.length).toBe(1);
    const hz = e.hazards[0];
    expect(hz.dist).toBeLessThan(p.dist);
    expect(hz.arm).toBeGreaterThan(0.3);
    expect(p.item).toBeNull();
    // 让 1 号车手踩上去
    const victim = e.racers[1];
    victim.dist = hz.dist - 0.2;
    victim.x = hz.x;
    victim.speed = 20;
    hz.arm = 0;
    const ev2 = tick(e, 2);
    expect(ev2.some((x) => x.type === "hit" && x.racer === 1 && x.kind === "slick")).toBe(true);
    expect(victim.spinTime).toBeGreaterThan(0.2);
    expect(e.hazards.includes(hz)).toBe(false);
  });

  it("追踪飞弹锁定前一名对手并命中使其转圈", () => {
    const e = makeEngine();
    const p = e.racers[0];
    const target = e.order[6]; // 玩家第 8，前一名是 order[6]
    expect(target.idx).not.toBe(0);
    p.dist = target.dist - 26;
    p.x = target.x;
    p.speed = 32;
    const ev = useItem(e, "homing");
    expect(ev.some((x) => x.type === "itemUse" && x.item === "homing")).toBe(true);
    expect(e.projectiles.length).toBe(1);
    const proj = e.projectiles[0];
    expect(proj.kind).toBe("homing");
    expect(proj.target).toBe(target.idx);
    let hit = false;
    for (let i = 0; i < 240 && !hit; i++) {
      const evs = tick(e, 1);
      if (evs.some((x) => x.type === "hit" && x.racer === target.idx && x.other === 0 && x.kind === "homing")) hit = true;
    }
    expect(hit).toBe(true);
    expect(target.spinTime).toBeGreaterThan(0);
    expect(p.hits).toBe(1);
    expect(e.projectiles.length).toBe(0);
  });

  it("弹力飞盘直线飞出并击中最先遇到的对手", () => {
    const e = makeEngine();
    const p = e.racers[0];
    const victim = e.racers[1];
    // 把玩家与 1 号车手移到远处空旷路段（其余车手仍在起点附近）
    p.dist = 200;
    p.x = 0;
    p.vx = 0;
    p.speed = 32;
    victim.dist = 224;
    victim.x = 2.4;
    victim.speed = 0;
    victim.spinTime = 30; // 原地打转，方便验证命中
    victim.invuln = 0;
    const ev = useItem(e, "bouncer");
    expect(ev.some((x) => x.type === "itemUse" && x.item === "bouncer")).toBe(true);
    expect(e.projectiles.length).toBe(1);
    expect(e.projectiles[0].kind).toBe("bouncer");
    let hit = false;
    for (let i = 0; i < 180 && !hit; i++) {
      const evs = tick(e, 1);
      if (evs.some((x) => x.type === "hit" && x.racer === 1 && x.other === 0 && x.kind === "bouncer")) hit = true;
    }
    expect(hit).toBe(true);
    expect(victim.hits).toBe(1);
    expect(p.hits).toBe(1);
    expect(e.projectiles.length).toBe(0);
  });

  it("陨石追击第一名并在爆炸范围内造成转圈", () => {
    const e = makeEngine();
    const p = e.racers[0];
    const leader = e.order[0];
    p.dist = leader.dist - 70;
    p.x = 0;
    p.speed = 32;
    const ev = useItem(e, "meteor");
    expect(ev.some((x) => x.type === "itemUse" && x.item === "meteor")).toBe(true);
    const proj = e.projectiles.find((x) => x.kind === "meteor");
    expect(proj).toBeDefined();
    expect(proj?.target).toBe(leader.idx);
    let boom: SimEvent | undefined;
    for (let i = 0; i < 240 && !boom; i++) {
      const evs = tick(e, 1);
      boom = evs.find((x) => x.type === "meteorExplode" && x.other !== 2);
    }
    expect(boom).toBeDefined();
    expect(leader.spinTime).toBeGreaterThan(0);
    expect(e.projectiles.some((x) => x.kind === "meteor")).toBe(false);
  });

  it("反重力区车手碰撞触发双方旋转加速", () => {
    const e = makeEngine();
    const tr = e.tr;
    const zone = tr.anti[0];
    const at = zone.startS + 8;
    const a = e.racers[0];
    const b = e.racers[1];
    a.dist = at;
    a.x = 0.2;
    a.speed = 20;
    a.bumpCooldown = 0;
    b.dist = at + 0.1;
    b.x = 0.6;
    b.speed = 20;
    b.bumpCooldown = 0;
    b.item = null;
    a.item = null;
    const ev = tick(e, 1);
    expect(ev.some((x) => x.type === "bump" && x.anti === true)).toBe(true);
    expect(a.boostTime).toBeGreaterThan(0.3);
    expect(b.boostTime).toBeGreaterThan(0.3);
    expect(a.inAnti).toBe(true);
  });
});

describe("比赛引擎：圈数与完赛", () => {
  it("自动比赛可完整跑完，8 位车手名次唯一且积分表匹配", () => {
    const tr = getTrackRuntime("donut-town");
    const e = new RaceEngine({ tr, cc: 100, playerCharId: "fox", seed: 99, aiSkill: 0.8, autoPlayer: true });
    e.start();
    let guard = 0;
    while (!e.playerFinished && guard++ < 60 * 200) {
      e.update(1 / 30, drive());
      e.drainEvents();
    }
    expect(e.playerFinished).toBe(true);
    e.finishRemaining();
    expect(e.allFinished).toBe(true);
    const rows = engineResultRows(e);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].finishTime).toBeGreaterThanOrEqual(rows[i - 1].finishTime - 0.01);
    }
    expect(rows[0].finishTime).toBeGreaterThan(35);
    expect(rows[7].finishTime).toBeLessThan(140);
    expect(rows.reduce((a, r) => a + (PLACE_POINTS[r.place - 1] ?? 0), 0)).toBe(58);
    for (const r of e.racers) {
      expect(r.lap).toBe(3);
      expect(r.lapTimes.length).toBe(3);
      expect(r.bestLap).toBe(Math.min(...r.lapTimes));
      expect(r.finished).toBe(true);
    }
  });

  it("圈数进度与事件在跨越终点线时正确触发", () => {
    const e = makeEngine();
    const L = e.tr.length;
    const p = e.racers[0];
    p.dist = L - 1.0;
    p.speed = 30;
    const ev = tick(e, 5);
    const lap1 = ev.find((x) => x.type === "lap" && x.racer === 0);
    expect(lap1).toBeDefined();
    expect(lap1?.lap).toBe(1);
    expect(p.lap).toBe(1);
    expect(p.nextLapAt).toBe(2 * L);
    expect(p.lapTimes.length).toBe(1);
    expect(p.finished).toBe(false);
  });
});
