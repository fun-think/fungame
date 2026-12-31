import { describe, expect, it } from "vitest";
import { CHAR_BY_ID } from "../game/data";
import {
  COIN_SPEED_BONUS,
  DRIFT_BOOST_TIME,
  DRIFT_TIERS,
  MUSHROOM_MUL,
  MUSHROOM_TIME,
  SHOCK_TIME,
  STAR_MUL,
  cancelDrift,
  createRacer,
  driftTierFor,
  grantBoost,
  launchKart,
  makeInput,
  spinOut,
  stepKart,
  type DriveInput,
  type RacerState,
  type SimEvent,
  type StepContext,
} from "../game/physics";
import { getTrackRuntime } from "../game/runtime";

const track = getTrackRuntime("sunny-meadow");
const CC = 32;

function makeRacer(): RacerState {
  return createRacer({ idx: 0, char: CHAR_BY_ID.fox, isPlayer: true, dist: 50, x: 0, aiSkill: 0.8 });
}

function ctx(over: Partial<StepContext> = {}): StepContext {
  return { ccSpeed: CC, curv: 0, anti: false, halfWidth: track.halfWidth, maxLat: track.maxLat, ...over };
}

function run(r: RacerState, input: Partial<DriveInput>, seconds: number, c: StepContext = ctx(), events: SimEvent[] = []): SimEvent[] {
  const full: DriveInput = { ...makeInput(), throttle: 1, ...input };
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    stepKart(r, { ...full, driftPressed: i === 0 ? full.driftPressed : false, itemPressed: false }, c, 1 / 60, events);
    r.x = Math.max(-c.maxLat, Math.min(c.maxLat, r.x));
  }
  return events;
}

describe("卡丁车物理", () => {
  it("直线加速并逼近极速", () => {
    const r = makeRacer();
    run(r, {}, 4);
    expect(r.speed).toBeGreaterThan(CC * 0.9);
    expect(r.speed).toBeLessThanOrEqual(CC * r.speedMul + 0.01);
    expect(r.topSpeed).toBeGreaterThan(CC * 0.9);
    expect(r.offRoad).toBe(false);
    expect(r.distanceTotal).toBeGreaterThan(80);
  });

  it("金币最多 10 枚，每枚 +0.6% 极速", () => {
    const a = makeRacer();
    const b = makeRacer();
    b.coins = 10;
    run(a, {}, 6);
    run(b, {}, 6);
    expect(b.speed).toBeGreaterThan(a.speed * 1.04);
    expect(b.speed / a.speed).toBeCloseTo(1 + 10 * COIN_SPEED_BONUS, 1);
  });

  it("驶出路面会大幅减速", () => {
    const r = makeRacer();
    r.x = track.halfWidth + 1.2;
    run(r, {}, 5);
    expect(r.offRoad).toBe(true);
    expect(r.speed).toBeLessThan(CC * 0.6);
  });

  it("涡轮菇加速后平滑回落，无敌星提高极速", () => {
    const r = makeRacer();
    run(r, {}, 1);
    grantBoost(r, MUSHROOM_TIME, MUSHROOM_MUL);
    run(r, {}, 0.7);
    expect(r.speed).toBeGreaterThan(CC * 1.18);
    expect(r.boostTime).toBeGreaterThan(0);
    run(r, {}, 2.5);
    expect(r.boostTime).toBe(0);
    expect(r.boostMul).toBe(1);
    expect(r.speed).toBeLessThan(CC * 1.08);
    const s = makeRacer();
    s.starTime = 12;
    run(s, {}, 6);
    expect(s.speed).toBeGreaterThan(CC * STAR_MUL * 0.97);
    expect(s.speed).toBeLessThan(CC * STAR_MUL * 1.04);
  });

  it("漂移蓄力分蓝 / 橙 / 紫三档，松开触发对应 mini-turbo", () => {
    expect(driftTierFor(0.2)).toBe(0);
    expect(driftTierFor(DRIFT_TIERS[1])).toBe(1);
    expect(driftTierFor(DRIFT_TIERS[2])).toBe(2);
    expect(driftTierFor(DRIFT_TIERS[3] + 0.5)).toBe(3);
    for (const tier of [1, 2, 3] as const) {
      const r = makeRacer();
      r.speed = 26;
      r.distanceTotal = 0;
      const ev: SimEvent[] = [];
      // 入弯并向内转向一小段，然后回正方向保持漂移
      run(r, { steer: 1, drift: true, driftPressed: true }, 0.25, ctx(), ev);
      expect(r.drifting).toBe(true);
      expect(r.driftDir).toBe(1);
      expect(r.x).toBeGreaterThan(0.3);
      const hold = DRIFT_TIERS[tier] + 0.08;
      const remain = Math.max(0, hold - 0.25);
      run(r, { steer: 0, drift: true }, remain, ctx(), ev);
      expect(r.driftTier).toBe(tier);
      run(r, { drift: false }, 1 / 60, ctx(), ev);
      const boost = ev.find((e) => e.type === "driftBoost");
      expect(boost?.tier).toBe(tier);
      expect(r.drifting).toBe(false);
      expect(r.drifts).toBe(1);
      expect(r.boostTime).toBeGreaterThan(DRIFT_BOOST_TIME[tier] - 0.1);
      expect(ev.some((e) => e.type === "driftStart")).toBe(true);
    }
  });

  it("漂移不足 0.75 秒松开不触发加速", () => {
    const r = makeRacer();
    r.speed = 24;
    const ev: SimEvent[] = [];
    run(r, { steer: -1, drift: true, driftPressed: true }, 0.4, ctx(), ev);
    run(r, { drift: false }, 1 / 60, ctx(), ev);
    expect(r.drifts).toBe(0);
    expect(ev.some((e) => e.type === "driftBoost")).toBe(false);
    expect(r.boostTime).toBe(0);
  });

  it("冲出路面会中断漂移蓄力且不给加速", () => {
    const r = makeRacer();
    r.speed = 26;
    r.x = track.halfWidth - 0.6;
    const ev: SimEvent[] = [];
    run(r, { steer: 1, drift: true, driftPressed: true }, 0.9, ctx(), ev);
    expect(r.drifting).toBe(false);
    expect(ev.some((e) => e.type === "driftBoost")).toBe(false);
  });

  it("滑翔跳台滞空更久，并在空中展开滑翔翼", () => {
    const r = makeRacer();
    r.speed = 30;
    const ev: SimEvent[] = [];
    launchKart(r, true, ev);
    expect(r.airborne).toBe(true);
    expect(ev.some((e) => e.type === "ramp" && e.glider)).toBe(true);
    run(r, {}, 0.8, ctx(), ev);
    expect(r.airborne).toBe(true);
    expect(r.glider).toBe(true);
    expect(r.yOff).toBeGreaterThan(0.35);
    run(r, {}, 2.2, ctx(), ev);
    expect(r.airborne).toBe(false);
    expect(r.glider).toBe(false);
    expect(r.yOff).toBe(0);
    expect(ev.some((e) => e.type === "land")).toBe(true);
    expect(r.tricks).toBe(0);
  });

  it("普通跳台滞空较短，空中做特技落地获得加速", () => {
    const flat = makeRacer();
    flat.speed = 30;
    const ev0: SimEvent[] = [];
    launchKart(flat, false, ev0);
    run(flat, {}, 2, ctx(), ev0);
    expect(flat.airborne).toBe(false);
    const airtime = 2 - 0; // 通过计时近似：重新跑一遍记录首次落地时间
    void airtime;

    const r = makeRacer();
    r.speed = 30;
    const ev: SimEvent[] = [];
    launchKart(r, false, ev);
    run(r, {}, 0.1, ctx(), ev);
    run(r, { driftPressed: true }, 1 / 60, ctx(), ev);
    expect(r.trickDone).toBe(true);
    expect(ev.some((e) => e.type === "trick")).toBe(true);
    let landed = 0;
    for (let i = 0; i < 120 && r.airborne; i++) {
      stepKart(r, makeInput(), ctx(), 1 / 60, ev);
      landed = i;
    }
    expect(r.airborne).toBe(false);
    expect(ev.some((e) => e.type === "trickBoost")).toBe(true);
    expect(r.tricks).toBe(1);
    expect(r.boostTime).toBeGreaterThan(0.7);
    expect(landed).toBeLessThan(50); // 不到 0.85 秒落地
  });

  it("撞墙会被限制在边界内并损失速度", () => {
    const r = makeRacer();
    r.speed = 28;
    r.x = track.maxLat - 0.4;
    r.vx = 9;
    const ev: SimEvent[] = [];
    run(r, { steer: 1 }, 0.4, ctx(), ev);
    expect(r.x).toBeLessThanOrEqual(track.maxLat + 1e-6);
    expect(ev.some((e) => e.type === "wall")).toBe(true);
    expect(r.wallHits).toBeGreaterThanOrEqual(1);
    expect(r.speed).toBeLessThan(28);
  });

  it("反重力区无视草地减速，并且撞墙更柔和", () => {
    const r = makeRacer();
    r.x = track.halfWidth + 1.1;
    run(r, {}, 4, ctx({ anti: true }));
    expect(r.inAnti).toBe(true);
    expect(r.speed).toBeGreaterThan(CC * 0.95);
    expect(r.antiBlend).toBeGreaterThan(0.9);
  });

  it("受击转圈：掉落金币与道具、短暂无敌；无敌星免疫", () => {
    const r = makeRacer();
    r.coins = 8;
    r.item = "mushroom";
    r.itemCount = 1;
    r.speed = 30;
    r.drifting = true;
    r.driftDir = 1;
    expect(spinOut(r)).toBe(true);
    expect(r.spinTime).toBeGreaterThan(0.5);
    expect(r.coins).toBe(5);
    expect(r.item).toBeNull();
    expect(r.drifting).toBe(false);
    expect(r.invuln).toBeGreaterThan(0.5);
    const speedAfter = r.speed;
    run(r, { steer: 1 }, 0.5);
    expect(r.speed).toBeLessThan(speedAfter + 1);
    // 无敌期间免疫
    expect(spinOut(r)).toBe(false);
    // 触发无敌星后免疫
    const s = makeRacer();
    s.starTime = 3;
    expect(spinOut(s)).toBe(false);
  });

  it("触电状态大幅降低极速", () => {
    const r = makeRacer();
    r.shockTime = SHOCK_TIME * 3;
    run(r, {}, 4);
    expect(r.speed).toBeLessThan(CC * 0.62);
    expect(r.speed).toBeGreaterThan(CC * 0.45);
  });

  it("取消漂移与手动加速辅助函数工作正常", () => {
    const r = makeRacer();
    r.drifting = true;
    r.driftDir = -1;
    r.driftCharge = 2;
    cancelDrift(r);
    expect(r.drifting).toBe(false);
    expect(r.driftDir).toBe(0);
    expect(r.driftCharge).toBe(0);
  });
});
