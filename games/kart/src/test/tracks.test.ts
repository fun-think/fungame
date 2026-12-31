import { describe, expect, it } from "vitest";
import { RaceEngine, RACER_COUNT, engineResultRows } from "../game/engine";
import { makeInput } from "../game/physics";
import { getTrackRuntime } from "../game/runtime";
import { TRACKS } from "../game/tracks";
import { CC_BY_VALUE } from "../game/data";

describe("赛道运行时", () => {
  it("16 条赛道全部可以构建，长度与弯道半径合理", () => {
    expect(TRACKS.length).toBe(16);
    for (const def of TRACKS) {
      const tr = getTrackRuntime(def.id);
      expect(tr.length).toBeGreaterThan(560);
      expect(tr.length).toBeLessThan(820);
      let minR = Infinity;
      for (let i = 0; i < tr.n; i++) {
        const k = Math.abs(tr.curv[i]);
        if (k > 1e-6) minR = Math.min(minR, 1 / k);
      }
      expect(minR).toBeGreaterThan(12);
      expect(tr.boxes.length).toBe(def.features.boxes.length * 5);
      expect(tr.coins.length).toBeGreaterThan(30);
      expect(tr.boosts.length).toBeGreaterThanOrEqual(2);
      expect(tr.ramps.length).toBeGreaterThanOrEqual(1);
      // 金币与加速带不能落在跳台飞行区
      for (const r of tr.ramps) {
        const end = r.frac + (r.glider ? 0.095 : 0.055);
        for (const c of tr.coins) {
          expect(c.frac > r.frac - 0.002 && c.frac < end - 0.002).toBe(false);
        }
        for (const b of tr.boosts) {
          expect(b.frac > r.frac - 0.002 && b.frac < end - 0.002).toBe(false);
        }
      }
      for (const [x, y] of tr.minimap) {
        expect(x).toBeGreaterThan(4);
        expect(x).toBeLessThan(96);
        expect(y).toBeGreaterThan(4);
        expect(y).toBeLessThan(96);
      }
    }
  });
});

function runAutoRace(trackId: string, cc: 50 | 100 | 150, charId = "fox", seed = 20261230) {
  const tr = getTrackRuntime(trackId);
  const engine = new RaceEngine({
    tr, cc, playerCharId: charId, seed, aiSkill: CC_BY_VALUE[cc].aiSkill, autoPlayer: true,
  });
  engine.start();
  const input = makeInput();
  let guard = 0;
  while (!engine.allFinished && guard++ < 60 * 240) {
    engine.update(1 / 30, input);
    engine.drainEvents();
    if (engine.playerFinished && !engine.allFinished) {
      // 与 session 一致：玩家完赛后收尾
      engine.finishRemaining();
      break;
    }
  }
  return engine;
}

describe("比赛引擎", () => {
  it("自动驾驶可完成 50cc 整场比赛，名次与用时自洽", () => {
    const engine = runAutoRace("sunny-meadow", 50);
    expect(engine.racers.length).toBe(RACER_COUNT);
    expect(engine.allFinished).toBe(true);
    const rows = engineResultRows(engine);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(8);
    for (const r of rows) {
      expect(Number.isFinite(r.finishTime)).toBe(true);
      expect(r.finishTime).toBeGreaterThan(20);
      expect(r.bestLap).toBeGreaterThan(5);
      expect(Number.isFinite(r.topSpeed)).toBe(true);
    }
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].finishTime).toBeGreaterThanOrEqual(rows[i - 1].finishTime - 0.5);
    }
    for (const r of engine.racers) {
      expect(Number.isFinite(r.dist)).toBe(true);
      expect(Number.isFinite(r.x)).toBe(true);
      expect(r.lap).toBe(3);
      expect(Math.abs(r.x)).toBeLessThanOrEqual(engine.tr.maxLat + 0.01);
    }
  });

  it("150cc 的圈速明显快于 50cc", () => {
    const slow = runAutoRace("donut-town", 50);
    const fast = runAutoRace("donut-town", 150);
    const slowBest = Math.min(...slow.racers.map((r) => r.bestLap));
    const fastBest = Math.min(...fast.racers.map((r) => r.bestLap));
    expect(fastBest).toBeLessThan(slowBest * 0.86);
  });

  it("全部 16 条赛道在 100cc 下均可完赛且数据有效", () => {
    for (const def of TRACKS) {
      const engine = runAutoRace(def.id, 100, "unicorn", 777);
      const rows = engineResultRows(engine);
      expect(rows.length).toBe(8);
      expect(engine.allFinished, def.id).toBe(true);
      const winner = rows[0];
      expect(winner.finishTime, def.id).toBeGreaterThan(30);
      expect(winner.finishTime, def.id).toBeLessThan(140);
      for (const r of engine.racers) {
        expect(Number.isNaN(r.dist), `${def.id} dist ${r.id}`).toBe(false);
        expect(Number.isNaN(r.x), `${def.id} x ${r.id}`).toBe(false);
        expect(r.lap, `${def.id} ${r.id} lap`).toBe(3);
      }
    }
  });
});
