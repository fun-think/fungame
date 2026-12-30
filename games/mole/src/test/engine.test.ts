import { describe, expect, it } from "vitest";
import {
  FRENZY_TIME,
  GOLDEN_TIME,
  HEARTS,
  HELMET_RECOVER,
  JAM_TIME,
  PHASES,
  RETREAT_TIME,
  RISE_TIME,
  ROUND_TIME,
  SCORE,
  STAR_MAX,
  SWING_CD,
  TICK,
  comboMult,
  phaseAt,
} from "../game/constants";
import { MoleEngine, type FxEvent, type InputState } from "../game/engine";

const input = (): InputState => ({ swingSlot: -1, frenzy: false });

/** 关闭自动出洞的引擎：只用 debugSpawn 摆出确定的测试场景 */
function mk(seed: number): MoleEngine {
  const e = new MoleEngine(seed);
  e.autoSpawn = false;
  return e;
}

function steps(e: MoleEngine, n: number, inp: InputState = input()): FxEvent[] {
  const out: FxEvent[] = [];
  for (let i = 0; i < n; i++) {
    e.step(inp);
    out.push(...e.drainFx());
  }
  return out;
}

/** 把刚生成的地鼠推进到露头状态 */
function waitUp(e: MoleEngine, _slot: number, extra = 1): FxEvent[] {
  const n = Math.ceil(RISE_TIME / TICK) + extra;
  return steps(e, n);
}

/** 在 slot 挥一锤并推进到命中结算完成 */
function swingAndResolve(e: MoleEngine, slot: number): FxEvent[] {
  const inp = input();
  inp.swingSlot = slot;
  e.step(inp);
  const fx: FxEvent[] = [...e.drainFx()];
  fx.push(...steps(e, 6));
  return fx;
}

/** 等挥锤冷却结束（并让旧锤动画收尾） */
function waitCooldown(e: MoleEngine): FxEvent[] {
  return steps(e, Math.ceil(SWING_CD / TICK) + 1);
}

describe("combo / phase tables", () => {
  it("combo multiplier tiers: 4 → ×2, 8 → ×3, 12 → ×4", () => {
    expect([comboMult(0), comboMult(3)]).toEqual([1, 1]);
    expect([comboMult(4), comboMult(7)]).toEqual([2, 2]);
    expect([comboMult(8), comboMult(11)]).toEqual([3, 3]);
    expect([comboMult(12), comboMult(99)]).toEqual([4, 4]);
  });

  it("phase boundaries cover the 60 s round", () => {
    expect(phaseAt(0)).toBe(0);
    expect(phaseAt(14.99)).toBe(0);
    expect(phaseAt(15)).toBe(1);
    expect(phaseAt(34.99)).toBe(1);
    expect(phaseAt(35)).toBe(2);
    expect(phaseAt(49.99)).toBe(2);
    expect(phaseAt(50)).toBe(3);
    expect(phaseAt(59.9)).toBe(3);
    expect(PHASES[PHASES.length - 1].until).toBe(ROUND_TIME);
    for (const p of PHASES) {
      const sum = p.weights.reduce((a, [, w]) => a + w, 0);
      if (p.weights.some(([k]) => k !== "mole")) expect(sum).toBe(100);
    }
  });
});

describe("seeded spawning", () => {
  it("same seed → identical pop sequence; different seed → different", () => {
    const run = (seed: number) => {
      const e = new MoleEngine(seed);
      const inp = input();
      const log: string[] = [];
      for (let i = 0; i < 30 * 60; i++) {
        e.step(inp);
        for (const ev of e.drainFx()) {
          if (ev.kind === "pop") log.push(`${i}:${ev.slot}:${e.bySlot[ev.slot]?.kind}`);
        }
      }
      return log;
    };
    const a = run(1234);
    const b = run(1234);
    const c = run(4321);
    expect(a.length).toBeGreaterThan(10);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it("never exceeds the phase's concurrent pop limit and keeps one mole per hole", () => {
    const e = new MoleEngine(777);
    const inp = input();
    for (let i = 0; i < 65 * 60; i++) {
      e.step(inp);
      e.drainFx();
      const seen = new Set<number>();
      let active = 0;
      let bombs = 0;
      let goldens = 0;
      for (const m of e.moles) {
        expect(seen.has(m.slot)).toBe(false);
        seen.add(m.slot);
        expect(e.bySlot[m.slot]).toBe(m);
        if (m.state === "rising" || m.state === "up" || m.state === "retreat") {
          active++;
          expect(active).toBeLessThanOrEqual(PHASES[e.phaseIndex].maxUp);
        }
        if (m.state !== "hit") {
          if (m.kind === "bomb") bombs++;
          if (m.kind === "golden") goldens++;
        }
      }
      expect(bombs).toBeLessThanOrEqual(1);
      expect(goldens).toBeLessThanOrEqual(1);
      // 没有任何输入：炸弹永远不会被敲到，三条命始终保留
      expect(e.hearts).toBe(HEARTS);
      if (e.status === "over") break;
    }
    expect(e.status).toBe("over");
    expect(e.overReason).toBe("time");
  });

  it("phase 1 only spawns plain moles", () => {
    const e = new MoleEngine(20261229);
    const inp = input();
    const kinds = new Set<string>();
    for (let i = 0; i < 14 * 60; i++) {
      e.step(inp);
      for (const ev of e.drainFx()) {
        if (ev.kind === "pop") kinds.add(e.bySlot[ev.slot]?.kind ?? "?");
      }
    }
    expect([...kinds]).toEqual(["mole"]);
    expect(e.phaseIndex).toBe(0);
  });
});

describe("swinging", () => {
  it("bonks a plain mole for 100 and starts a combo", () => {
    const e = mk(1);
    e.debugSpawn(4, "mole", 3);
    waitUp(e, 4);
    const fx = swingAndResolve(e, 4);
    expect(e.score).toBe(100);
    expect(e.combo).toBe(1);
    expect(e.bonks).toBe(1);
    expect(e.hitSwings).toBe(1);
    expect(e.swings).toBe(1);
    expect(e.star).toBe(1);
    expect(e.bySlot[4]?.state).toBe("hit");
    expect(fx.some((f) => f.kind === "bonk" && f.n === 100)).toBe(true);
    expect(e.drainSfx()).toContain("whack");
  });

  it("can hit a mole while it is still rising and while it retreats", () => {
    const e = mk(2);
    e.debugSpawn(0, "mole", 1.0);
    steps(e, 3); // 仍在 rising
    expect(e.bySlot[0]?.state).toBe("rising");
    swingAndResolve(e, 0);
    expect(e.score).toBe(100);
    expect(e.bySlot[0]?.state).toBe("hit");

    waitCooldown(e);
    const e2 = mk(3);
    e2.debugSpawn(8, "mole", 0.2);
    waitUp(e2, 8);
    steps(e2, Math.ceil(0.25 / TICK)); // 进入 retreat
    expect(e2.bySlot[8]?.state).toBe("retreat");
    swingAndResolve(e2, 8);
    expect(e2.score).toBe(100);
    expect(e2.escaped).toBe(0);
  });

  it("combo tiers multiply later hits (4th hit is ×2)", () => {
    const e = mk(10);
    for (let i = 0; i < 4; i++) {
      const slot = [0, 2, 6, 8][i];
      expect(e.debugSpawn(slot, "mole", 3)).toBe(true);
      waitUp(e, slot);
      swingAndResolve(e, slot);
      waitCooldown(e);
    }
    expect(e.combo).toBe(4);
    expect(e.mult).toBe(2);
    expect(e.score).toBe(100 + 100 + 100 + 200);
    expect(e.frenzyActive).toBe(false);
  });

  it("a swing on an empty hole is a miss and resets the combo", () => {
    const e = mk(11);
    e.debugSpawn(1, "mole", 3);
    waitUp(e, 1);
    swingAndResolve(e, 1);
    expect(e.combo).toBe(1);
    waitCooldown(e);
    const fx = swingAndResolve(e, 5);
    expect(e.combo).toBe(0);
    expect(e.score).toBe(100);
    expect(e.swings).toBe(2);
    expect(e.hitSwings).toBe(1);
    expect(fx.some((f) => f.kind === "miss")).toBe(true);
    expect(e.drainSfx()).toContain("miss");
  });

  it("swings during cooldown are ignored", () => {
    const e = mk(12);
    e.debugSpawn(0, "mole", 3);
    waitUp(e, 0);
    const inp = input();
    inp.swingSlot = 0;
    e.step(inp);
    e.step(inp); // 冷却中
    expect(e.swings).toBe(1);
    expect(e.swing?.slot).toBe(0);
  });

  it("an escaped mole resets the combo and counts as escaped", () => {
    const e = mk(13);
    e.debugSpawn(0, "mole", 3);
    waitUp(e, 0);
    swingAndResolve(e, 0);
    expect(e.combo).toBe(1);
    waitCooldown(e);
    e.debugSpawn(3, "mole", 0.2);
    waitUp(e, 3);
    steps(e, Math.ceil((0.2 + RETREAT_TIME + 0.05) / TICK));
    expect(e.escaped).toBe(1);
    expect(e.combo).toBe(0);
    expect(e.bySlot[3]).toBeNull();
  });
});

describe("special moles", () => {
  it("helmet mole: first hit knocks the helmet off (+50), second hit bonks it (+150)", () => {
    const e = mk(20);
    e.debugSpawn(2, "helmet", 3);
    waitUp(e, 2);
    const fx1 = swingAndResolve(e, 2);
    expect(e.bySlot[2]?.helmet).toBe(false);
    expect(e.bySlot[2]?.state).toBe("up");
    expect(e.bySlot[2]?.upDur).toBe(HELMET_RECOVER);
    expect(e.score).toBe(SCORE.helmetCrack);
    expect(e.helmetCracks).toBe(1);
    expect(e.bonks).toBe(0);
    expect(fx1.some((f) => f.kind === "clang")).toBe(true);
    expect(e.drainSfx()).toContain("clang");

    waitCooldown(e);
    swingAndResolve(e, 2);
    expect(e.score).toBe(SCORE.helmetCrack + SCORE.helmet);
    expect(e.combo).toBe(2);
    expect(e.bonks).toBe(1);
    expect(e.bySlot[2]?.state).toBe("hit");
    expect(e.star).toBe(1 + 2);
  });

  it("a helmet mole that escapes after losing its helmet still resets the combo", () => {
    const e = mk(21);
    e.debugSpawn(2, "helmet", 3);
    waitUp(e, 2);
    swingAndResolve(e, 2);
    steps(e, Math.ceil((HELMET_RECOVER + RETREAT_TIME + 0.05) / TICK));
    expect(e.bySlot[2]).toBeNull();
    expect(e.escaped).toBe(1);
    expect(e.combo).toBe(0);
  });

  it("golden mole gives 400 and +3 s", () => {
    const e = mk(30);
    e.debugSpawn(6, "golden", 3);
    waitUp(e, 6);
    const before = e.timeLeft;
    swingAndResolve(e, 6);
    expect(e.score).toBe(SCORE.golden);
    expect(e.goldens).toBe(1);
    expect(e.star).toBe(2);
    expect(e.bonusTime).toBe(GOLDEN_TIME);
    // 结算那一 tick 里 elapsed 继续前进，时间净变化 = +3 - 已流逝
    expect(e.timeLeft).toBeGreaterThan(before + GOLDEN_TIME - 0.2);
  });

  it("bomb: costs a heart, resets combo, jams the hammer for 0.9 s", () => {
    const e = mk(40);
    e.debugSpawn(0, "mole", 3);
    waitUp(e, 0);
    swingAndResolve(e, 0);
    expect(e.combo).toBe(1);
    waitCooldown(e);
    e.debugSpawn(5, "bomb", 3);
    waitUp(e, 5);
    const fx = swingAndResolve(e, 5);
    expect(e.hearts).toBe(HEARTS - 1);
    expect(e.combo).toBe(0);
    expect(e.bombsHit).toBe(1);
    expect(e.score).toBe(100);
    expect(e.jam).toBeGreaterThan(JAM_TIME - 0.15);
    expect(fx.some((f) => f.kind === "bomb" && f.big)).toBe(true);
    expect(e.drainSfx()).toContain("bomb");

    // 硬直期间挥锤无效
    e.debugSpawn(7, "mole", 3);
    const inp = input();
    inp.swingSlot = 7;
    e.step(inp);
    expect(e.swings).toBe(2);
    expect(e.bySlot[7]?.state).not.toBe("hit");

    // 硬直结束后恢复
    steps(e, Math.ceil((JAM_TIME + 0.1) / TICK));
    swingAndResolve(e, 7);
    expect(e.bySlot[7]?.state).toBe("hit");
    expect(e.score).toBe(200);
  });

  it("exploding a bomb at 1 heart ends the round", () => {
    const e = mk(41);
    e.hearts = 1;
    e.debugSpawn(4, "bomb", 3);
    waitUp(e, 4);
    swingAndResolve(e, 4);
    expect(e.hearts).toBe(0);
    expect(e.status).toBe("over");
    expect(e.overReason).toBe("hearts");
    expect(e.drainSfx()).toContain("gameover");
  });
});

describe("star hammer frenzy", () => {
  it("fills at 12, triggers with frenzy input, auto-bonks every mole at ×2 and defuses bombs", () => {
    const e = mk(50);
    e.debugAddStar(STAR_MAX);
    expect(e.starReady).toBe(true);
    e.debugSpawn(0, "mole", 3);
    e.debugSpawn(4, "golden", 3);
    e.debugSpawn(8, "bomb", 3);
    waitUp(e, 0);

    const inp = input();
    inp.frenzy = true;
    e.step(inp);
    expect(e.frenzyActive).toBe(true);
    expect(e.frenzyT).toBeGreaterThan(FRENZY_TIME - 0.05);
    expect(e.star).toBe(0);
    expect(e.frenzyUses).toBe(1);
    // 场上三只全部结算：普通先结算 combo 1 → 100×1×2=200，金 combo 2 → 400×1×2=800，炸弹拆掉
    expect(e.bySlot[0]?.state).toBe("hit");
    expect(e.bySlot[4]?.state).toBe("hit");
    expect(e.bySlot[8]?.state).toBe("hit");
    expect(e.defused).toBe(1);
    expect(e.hearts).toBe(HEARTS);
    expect(e.autoBonks).toBe(2);
    expect(e.bonks).toBe(2);
    expect(e.score).toBe(100 * 2 + 400 * 2);
    expect(e.combo).toBe(2);
    expect(e.goldens).toBe(1);
    expect(e.hitSwings).toBe(0);
    const fx = e.drainFx();
    expect(fx.some((f) => f.kind === "frenzy")).toBe(true);
    expect(fx.some((f) => f.kind === "defuse")).toBe(true);

    // 狂热期间新冒出来的地鼠也会被自动敲掉
    steps(e, Math.ceil(0.4 / TICK));
    e.debugSpawn(2, "mole", 3);
    const fx2 = steps(e, Math.ceil((RISE_TIME + 0.03) / TICK));
    expect(e.bySlot[2]?.state).toBe("hit");
    expect(e.combo).toBe(3);
    expect(fx2.some((f) => f.kind === "bonk" && f.n === 100 * 1 * 2)).toBe(true); // combo 3 仍是 ×1，狂热 ×2 → 200
  });

  it("manual swings during frenzy count straight bonks at ×2 and defuse bombs", () => {
    const e = mk(51);
    e.debugAddStar(STAR_MAX);
    const inp = input();
    inp.frenzy = true;
    e.step(inp);
    e.debugSpawn(0, "mole", 3);
    steps(e, Math.ceil((RISE_TIME + 0.05) / TICK));
    expect(e.bySlot[0]?.state).toBe("hit"); // 自动敲掉

    // 等一只地鼠在 rising 时被打（自动敲只发生在 rising 结束，手动可在 rising 中挥锤）
    steps(e, Math.ceil(0.3 / TICK));
    e.debugSpawn(6, "bomb", 3);
    steps(e, 2);
    swingAndResolve(e, 6);
    expect(e.defused).toBe(1);
    expect(e.hearts).toBe(HEARTS);
    expect(e.bombsHit).toBe(0);
  });

  it("frenzy lasts 6 s and the meter does not charge while active", () => {
    const e = mk(52);
    e.debugAddStar(STAR_MAX);
    e.debugSpawn(0, "mole", 3);
    waitUp(e, 0);
    const inp = input();
    inp.frenzy = true;
    e.step(inp);
    expect(e.bySlot[0]?.state).toBe("hit");
    expect(e.star).toBe(0);
    // 狂热期间手动敲被拆掉的炸弹也不回充
    const fxEnd = steps(e, Math.ceil((FRENZY_TIME + 0.1) / TICK));
    expect(e.frenzyActive).toBe(false);
    expect(e.star).toBe(0);
    expect(fxEnd.some((f) => f.kind === "frenzyEnd")).toBe(true);
  });

  it("frenzy cannot start before the meter is full", () => {
    const e = mk(53);
    e.debugAddStar(STAR_MAX - 1);
    const inp = input();
    inp.frenzy = true;
    e.step(inp);
    expect(e.frenzyActive).toBe(false);
    expect(e.star).toBe(STAR_MAX - 1);
    expect(e.frenzyUses).toBe(0);
  });
});

describe("round flow", () => {
  it("ends when the timer hits zero and ignores input afterwards", () => {
    const e = mk(60);
    e.debugSkipTo(ROUND_TIME - 0.5);
    const fx = steps(e, 40);
    expect(e.status).toBe("over");
    expect(e.overReason).toBe("time");
    expect(fx.some((f) => f.kind === "over" && f.tone === "gold")).toBe(true);
    expect(e.drainSfx()).toContain("win");
    const inp = input();
    inp.swingSlot = 3;
    e.step(inp);
    expect(e.swings).toBe(0);
  });

  it("ticks during the last 10 seconds", () => {
    const e = mk(61);
    e.debugSkipTo(ROUND_TIME - 3.5);
    const sfx: string[] = [];
    const inp = input();
    for (let i = 0; i < 4 * 60; i++) {
      e.step(inp);
      sfx.push(...e.drainSfx());
    }
    const ticks = sfx.filter((s) => s === "tick").length;
    expect(ticks).toBeGreaterThanOrEqual(3);
    expect(ticks).toBeLessThanOrEqual(4);
  });

  it("a perfect bot clears the whole round without touching bombs", () => {
    const e = new MoleEngine(20261229);
    const inp = input();
    let maxTier = 1;
    for (let i = 0; i < 300 * 60 && e.status === "playing"; i++) {
      const target = e.moles
        .filter((m) => m.kind !== "bomb" && (m.state === "rising" || m.state === "up" || (m.state === "retreat" && m.t < RETREAT_TIME - 0.12)))
        .sort((a, b) => (a.kind === "golden" ? -1 : 0) - (b.kind === "golden" ? -1 : 0) || b.t - a.t)[0];
      inp.swingSlot = target && e.swingCd <= 0 && e.jam <= 0 && !e.frenzyActive && !e.starReady ? target.slot : -1;
      inp.frenzy = e.starReady;
      e.step(inp);
      e.drainFx();
      e.drainSfx();
      maxTier = Math.max(maxTier, e.mult);
    }
    expect(e.status).toBe("over");
    expect(e.overReason).toBe("time");
    expect(e.hearts).toBe(HEARTS);
    expect(e.bombsHit).toBe(0);
    expect(e.score).toBeGreaterThan(3000);
    expect(e.maxCombo).toBeGreaterThanOrEqual(8);
    expect(maxTier).toBeGreaterThanOrEqual(3);
    expect(e.accuracy).toBeGreaterThan(0.9);
    expect(e.timeLeft).toBeGreaterThanOrEqual(0);
  });

  it("a do-nothing player stays alive but scores nothing", () => {
    const e = new MoleEngine(20261229);
    const inp = input();
    for (let i = 0; i < 70 * 60 && e.status === "playing"; i++) {
      e.step(inp);
    }
    expect(e.status).toBe("over");
    expect(e.overReason).toBe("time");
    expect(e.hearts).toBe(HEARTS);
    expect(e.score).toBe(0);
    expect(e.escaped).toBeGreaterThan(8);
    expect(e.swings).toBe(0);
    expect(e.accuracy).toBe(0);
  });
});
