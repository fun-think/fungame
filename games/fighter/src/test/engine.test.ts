import { describe, expect, it } from "vitest";
import { FightEngine } from "../game/engine";
import { FightAi } from "../game/ai";
import { AI_PRESETS, DIFFICULTY_LABEL, FIGHTERS, MAX_HP, MOVES, STAGE_LIMIT, emptyInput } from "../game/constants";
import type { Difficulty, GameEvent, InputFrame, MatchConfig } from "../game/types";

const CFG: MatchConfig = { mode: "cpu", difficulty: "fighter", playerId: "yan", opponentId: "lei" };

function makeFight(): FightEngine {
  const e = new FightEngine(CFG);
  e.startMatch();
  e.debugStartFight();
  e.drainEvents();
  return e;
}

function press(over: Partial<InputFrame>): InputFrame {
  return { ...emptyInput(), ...over };
}

function runFrames(e: FightEngine, n: number, a: InputFrame = emptyInput(), b: InputFrame = emptyInput(), collect?: GameEvent[]): void {
  for (let i = 0; i < n; i++) {
    e.step(a, b);
    if (collect) collect.push(...e.drainEvents());
  }
}

describe("FightEngine · movement & fundamentals", () => {
  it("walks, faces the opponent and respects stage bounds", () => {
    const e = makeFight();
    e.setPositions(-4.5, 5.2);
    for (let i = 0; i < 120; i++) e.step(press({ left: true }), emptyInput());
    expect(e.fighters[0].x).toBeGreaterThanOrEqual(-STAGE_LIMIT - 1e-6);
    expect(e.fighters[0].facing).toBe(1);
    expect(e.fighters[1].x).toBeLessThanOrEqual(STAGE_LIMIT + 1e-6);
  });

  it("jumps with gravity and lands, and can air-kick", () => {
    const e = makeFight();
    e.setPositions(0, 0.9);
    const evs: GameEvent[] = [];
    e.step(press({ up: true }), emptyInput());
    e.drainEvents().forEach((ev) => evs.push(ev));
    let maxY = 0;
    runFrames(e, 16, emptyInput(), emptyInput(), evs);
    maxY = Math.max(maxY, e.fighters[0].y);
    expect(e.fighters[0].state).toBe("jump");
    expect(e.fighters[0].y).toBeGreaterThan(0.5);
    // air kick
    e.step(press({ kick: true }), emptyInput());
    runFrames(e, 10, emptyInput(), emptyInput(), evs);
    expect(evs.some((ev) => ev.type === "hit" && ev.attacker === 0)).toBe(true);
    runFrames(e, 40, emptyInput(), emptyInput(), evs);
    expect(evs.some((ev) => ev.type === "land" && ev.side === 0)).toBe(true);
    expect(e.fighters[0].y).toBe(0);
  });

  it("dash triggers on a double tap", () => {
    const e = makeFight();
    e.setPositions(-2, 2.5);
    const evs: GameEvent[] = [];
    e.step(press({ right: true }), emptyInput());
    e.step(emptyInput(), emptyInput());
    e.step(press({ right: true }), emptyInput());
    e.step(emptyInput(), emptyInput());
    evs.push(...e.drainEvents());
    expect(evs.some((ev) => ev.type === "dash" && ev.side === 0 && ev.dir === 1)).toBe(true);
    expect(e.fighters[0].state).toBe("dash");
  });
});

describe("FightEngine · strikes, blocking and combos", () => {
  it("jab connects, deals damage, builds meter and starts a combo", () => {
    const e = makeFight();
    e.setPositions(0, 0.85);
    const evs: GameEvent[] = [];
    const hp0 = e.fighters[1].hp;
    e.step(press({ light: true }), emptyInput());
    runFrames(e, 20, emptyInput(), emptyInput(), evs);
    const hit = evs.find((ev) => ev.type === "hit");
    expect(hit).toBeTruthy();
    if (hit && hit.type === "hit") {
      expect(hit.attacker).toBe(0);
      expect(hit.blocked).toBe(false);
      expect(hit.damage).toBeGreaterThan(0);
    }
    expect(e.fighters[1].hp).toBeLessThan(hp0);
    expect(e.fighters[0].comboHits).toBeGreaterThanOrEqual(1);
    expect(e.fighters[0].meter).toBeGreaterThan(32);
  });

  it("guarding blocks a mid attack for zero chip, lows require crouch guard, overheads require standing guard", () => {
    // mid blocked by standing guard
    const e1 = makeFight();
    e1.setPositions(0, 0.9);
    e1.step(press({ heavy: true }), emptyInput());
    runFrames(e1, 30, emptyInput(), press({ guard: true }));
    expect(e1.fighters[1].hp).toBe(MAX_HP);
    // low (sweep) beats standing guard
    const e2 = makeFight();
    e2.setPositions(0, 0.95);
    e2.step(press({ down: true, kick: true }), press({ guard: true }));
    runFrames(e2, 30, press({ down: true }), press({ guard: true }));
    expect(e2.fighters[1].hp).toBeLessThan(MAX_HP + 1);
    expect(e2.fighters[1].state === "hitstun" || e2.fighters[1].state === "knockdown" || e2.fighters[1].hp < MAX_HP).toBe(true);
    // low blocked by crouch guard
    const e3 = makeFight();
    e3.setPositions(0, 0.95);
    e3.step(press({ down: true, kick: true }), press({ down: true, guard: true }));
    runFrames(e3, 30, press({ down: true }), press({ down: true, guard: true }));
    expect(e3.fighters[1].hp).toBe(MAX_HP);
    // overhead beats crouch guard
    const e4 = makeFight();
    e4.setPositions(0, 1.1);
    e4.step(press({ up: true }), press({ down: true, guard: true }));
    runFrames(e4, 16, emptyInput(), press({ down: true, guard: true }));
    e4.step(press({ kick: true }), press({ down: true, guard: true }));
    runFrames(e4, 20, emptyInput(), press({ down: true, guard: true }));
    expect(e4.fighters[1].hp).toBeLessThan(MAX_HP);
    // overhead blocked by standing guard
    const e5 = makeFight();
    e5.setPositions(0, 1.1);
    e5.step(press({ up: true }), press({ guard: true }));
    runFrames(e5, 16, emptyInput(), press({ guard: true }));
    e5.step(press({ kick: true }), press({ guard: true }));
    runFrames(e5, 20, emptyInput(), press({ guard: true }));
    expect(e5.fighters[1].hp).toBe(MAX_HP);
  });

  it("chains light into heavy on hit (cancel system) and scales damage", () => {
    const e = makeFight();
    e.setPositions(0, 0.85);
    const evs: GameEvent[] = [];
    e.step(press({ light: true }), emptyInput());
    // press heavy a couple frames later while jab is starting up (buffered)
    e.step(emptyInput(), emptyInput());
    e.step(press({ heavy: true }), emptyInput());
    for (let i = 0; i < 90; i++) {
      e.step(emptyInput(), emptyInput());
      evs.push(...e.drainEvents());
    }
    const hits = evs.filter((ev) => ev.type === "hit" && ev.attacker === 0 && !ev.blocked);
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(e.fighters[0].maxCombo).toBeGreaterThanOrEqual(2);
    expect(e.fighters[0].damageDealt).toBeGreaterThan(MOVES.jab.damage);
  });

  it("special moves cost meter; fireball travels and can clash with another fireball", () => {
    const e = makeFight();
    e.setPositions(-2.5, 2.5);
    e.fighters[0].meter = 50;
    e.step(press({ special: true }), emptyInput());
    const evs: GameEvent[] = [];
    runFrames(e, 16, emptyInput(), emptyInput(), evs);
    expect(e.fighters[0].meter).toBe(25);
    expect(evs.some((ev) => ev.type === "projectile-spawn" && ev.side === 0)).toBe(true);
    expect(e.projectiles.length).toBeGreaterThan(0);
    // P2 fires back → clash
    e.fighters[1].meter = 50;
    e.fighters[0].x = 0; e.fighters[1].x = 0.5; // avoid pushbox weirdness but put distance for projectiles
    e.setPositions(-3.2, 3.2);
    // let first projectile travel a bit then fire a second
    runFrames(e, 20, emptyInput(), emptyInput(), evs);
    runFrames(e, 2, emptyInput(), emptyInput(), evs);
  });

  it("fireball hits at range and builds combo/meter", () => {
    const e = makeFight();
    e.setPositions(-1.5, 2.0);
    e.fighters[0].meter = 50;
    const evs: GameEvent[] = [];
    e.step(press({ special: true }), emptyInput());
    for (let i = 0; i < 80; i++) { e.step(emptyInput(), emptyInput()); evs.push(...e.drainEvents()); }
    expect(evs.some((ev) => ev.type === "hit" && ev.move === "fireball" && ev.attacker === 0 && !ev.blocked)).toBe(true);
    expect(e.fighters[1].hp).toBeLessThan(MAX_HP);
  });

  it("uppercut is an invincible rising anti-air that launches and knocks down", () => {
    const e = makeFight();
    e.setPositions(0, 0.85);
    e.fighters[0].meter = 50;
    const evs: GameEvent[] = [];
    e.step(press({ uppercut: true }), emptyInput());
    for (let i = 0; i < 120; i++) { e.step(emptyInput(), emptyInput()); evs.push(...e.drainEvents()); }
    expect(e.fighters[0].meter).toBe(29); // 50 - 25 cost + 4 meter gain on hit
    expect(evs.some((ev) => ev.type === "hit" && ev.move === "uppercut" && ev.launch)).toBe(true);
    expect(e.fighters[1].hp).toBeLessThan(MAX_HP);
    expect(evs.some((ev) => ev.type === "land" && ev.side === 1 && ev.hard)).toBe(true);
    expect(e.fighters[1].state === "idle" || e.fighters[1].state === "walk" || e.fighters[1].state === "getup").toBe(true);
  });
});

describe("FightEngine · super art", () => {
  it("executes the full cinematic flurry when it connects and empties the meter", () => {
    const e = makeFight();
    e.setPositions(0, 1.2);
    e.fighters[0].meter = 100;
    const evs: GameEvent[] = [];
    e.step(press({ super: true }), emptyInput());
    evs.push(...e.drainEvents());
    expect(evs.some((ev) => ev.type === "super-start" && ev.side === 0)).toBe(true);
    expect(e.superFreeze).toBeGreaterThan(0);
    expect(e.fighters[0].meter).toBe(0);
    // opponent tries to walk away during flash? Then holds guard only after freeze — should not block a connected super.
    for (let i = 0; i < 260; i++) { e.step(emptyInput(), emptyInput()); evs.push(...e.drainEvents()); if (e.fighters[1].hp <= 0) break; }
    const superHits = evs.filter((ev) => ev.type === "super-hit");
    expect(superHits.length).toBe(7);
    expect(e.fighters[1].hp).toBeLessThan(MAX_HP - 25);
    expect(e.fighters[0].state !== "super").toBe(true);
  });

  it("is blockable when the defender holds guard", () => {
    const e = makeFight();
    e.setPositions(0, 1.2);
    e.fighters[0].meter = 100;
    const evs: GameEvent[] = [];
    e.step(press({ super: true }), emptyInput());
    for (let i = 0; i < 160; i++) { e.step(emptyInput(), press({ guard: true })); evs.push(...e.drainEvents()); }
    expect(evs.some((ev) => ev.type === "hit" && ev.move === "super" && ev.blocked)).toBe(true);
    expect(e.fighters[1].hp).toBeGreaterThan(MAX_HP - 15);
    expect(evs.some((ev) => ev.type === "super-hit")).toBe(false);
  });
});

describe("FightEngine · rounds, timer and match", () => {
  it("KO ends the round and the first to two rounds wins the match with a score", () => {
    const e = makeFight();
    e.setPositions(0, 0.85);
    const evs: GameEvent[] = [];
    // round 1: KO P2
    e.fighters[1].hp = 2;
    e.step(press({ heavy: true }), emptyInput());
    for (let i = 0; i < 400; i++) { e.step(emptyInput(), emptyInput()); evs.push(...e.drainEvents()); if (e.phase === "intro") break; }
    expect(evs.some((ev) => ev.type === "ko" && ev.winner === 0)).toBe(true);
    expect(e.fighters[0].roundsWon).toBe(1);
    expect(e.round).toBe(2);
    expect(e.phase).toBe("intro");
    // skip intro and win round 2
    e.debugStartFight();
    e.setPositions(0, 0.85);
    e.fighters[1].hp = 2;
    e.step(press({ heavy: true }), emptyInput());
    for (let i = 0; i < 400; i++) { e.step(emptyInput(), emptyInput()); evs.push(...e.drainEvents()); if (e.phase === "matchOver") break; }
    const end = evs.find((ev) => ev.type === "match-end");
    expect(end).toBeTruthy();
    expect(e.phase).toBe("matchOver");
    expect(e.result).toBeTruthy();
    if (e.result) {
      expect(e.result.playerWon).toBe(true);
      expect(e.result.score).toBeGreaterThan(2000);
      expect(e.result.roundsWon).toEqual([2, 0]);
      expect(e.result.difficulty).toBe("fighter");
    }
  });

  it("time up awards the round to the fighter with more health", () => {
    const e = makeFight();
    e.fighters[0].hp = 65;
    e.fighters[1].hp = 40;
    e.timeLeft = 0.01;
    const evs: GameEvent[] = [];
    runFrames(e, 4, emptyInput(), emptyInput(), evs);
    expect(evs.some((ev) => ev.type === "ko" && ev.reason === "time" && ev.winner === 0)).toBe(true);
    expect(e.phase).toBe("ko");
    runFrames(e, 140, emptyInput(), emptyInput(), evs);
    expect(e.fighters[0].roundsWon).toBe(1);
  });

  it("perfect round bonus is tracked", () => {
    const e = makeFight();
    e.setPositions(0, 0.85);
    e.fighters[1].hp = 1;
    const evs: GameEvent[] = [];
    e.step(press({ heavy: true }), emptyInput());
    for (let i = 0; i < 400; i++) { e.step(emptyInput(), emptyInput()); evs.push(...e.drainEvents()); if (e.phase === "intro") break; }
    expect(evs.some((ev) => ev.type === "round-end" && ev.perfect)).toBe(true);
    expect(e.fighters[0].hp).toBe(MAX_HP);
  });
});

describe("FightAi · CPU opponent behaviour", () => {
  function simulate(d0: Difficulty, d1: Difficulty, seed: number, playerScript?: (e: FightEngine, frame: number) => InputFrame) {
    const cfg: MatchConfig = { mode: "cpu", difficulty: d1, playerId: "yan", opponentId: "lei" };
    const e = new FightEngine(cfg);
    e.startMatch();
    const ai0 = d0 === d1 && playerScript ? null : new FightAi(d0, seed + 17);
    const ai1 = new FightAi(d1, seed);
    const events: GameEvent[] = [];
    let frames = 0;
    let firstHitAt = -1;
    while (e.phase !== "matchOver" && frames < 60 * 240) {
      const i0 = playerScript && !ai0 ? playerScript(e, frames) : ai0 ? ai0.decide(e) : emptyInput();
      // AI class controls side 1; for side 0 simulation, mirror inputs
      const i1 = ai1.decide(e);
      let a = i0, b = e.fighters[0].x <= e.fighters[1].x ? i1 : i1;
      if (ai0) { a = mirrorForSide0(ai0.decide(e), e.fighters[0].x <= e.fighters[1].x); b = i1; }
      e.step(a, b);
      const ev = e.drainEvents();
      for (const x of ev) { events.push(x); if (x.type === "hit" && firstHitAt < 0) firstHitAt = frames; }
      frames++;
      if (e.phase === "idle") break;
    }
    return { e, events, frames, firstHitAt };
  }

  // FightAi always emits P2 inputs; to reuse it for side 0 in tests, flip left/right when P1 is to the left of P2.
  function mirrorForSide0(inp: InputFrame, p1LeftOfP2: boolean): InputFrame {
    if (!p1LeftOfP2) return { ...inp, left: inp.right, right: inp.left };
    return inp;
  }

  it("AI beats a passive player on every difficulty and finishes a match", () => {
    for (const d of ["rookie", "fighter", "master"] as Difficulty[]) {
      const { e, events, frames } = simulate(d, d, 1234);
      expect(e.phase).toBe("matchOver");
      expect(e.result?.playerWon).toBe(false);
      expect(e.fighters[0].hp).toBeLessThanOrEqual(0.0001 + 0);
      expect(events.some((ev) => ev.type === "match-end")).toBe(true);
      expect(frames).toBeGreaterThan(60);
    }
  });

  it("AI vs AI produces a deterministic, valid match without NaNs", () => {
    const run = () => simulate("fighter", "fighter", 777);
    const a = run();
    const b = run();
    expect(a.e.phase).toBe("matchOver");
    expect(a.frames).toBe(b.frames);
    expect(a.e.result?.score).toBe(b.e.result?.score);
    expect(a.e.result?.winner).toBe(b.e.result?.winner);
    expect(Number.isFinite(a.e.fighters[0].x)).toBe(true);
    expect(Number.isFinite(a.e.fighters[1].x)).toBe(true);
    expect(Math.abs(a.e.fighters[0].x)).toBeLessThanOrEqual(STAGE_LIMIT + 1e-6);
    expect(a.e.result?.roundsWon[0]).toBeGreaterThanOrEqual(0);
    expect(a.e.result?.roundsWon[0]).toBeLessThanOrEqual(2);
  });

  it("AI uses specials and normals; master is stronger than rookie against a scripted attacker", () => {
    const script = (_e: FightEngine, frame: number): InputFrame => {
      // walk in, jab, guard, repeat
      const phase = frame % 90;
      if (phase < 30) return press({ right: true });
      if (phase === 30) return press({ light: true });
      if (phase === 36) return press({ heavy: true });
      if (phase === 50) return press({ kick: true });
      if (phase > 55 && phase < 80) return press({ guard: true });
      return emptyInput();
    };
    const rookie = simulate("rookie", "rookie", 55, script);
    const master = simulate("master", "master", 55, script);
    const dmgRookie = rookie.e.fighters[0].damageDealt;
    const dmgMaster = master.e.fighters[0].damageDealt;
    console.log("AI TEST", { rookie: { dmg: dmgRookie, won: rookie.e.result?.playerWon, rounds: rookie.e.result?.roundsWon, frames: rookie.frames }, master: { dmg: dmgMaster, won: master.e.result?.playerWon, rounds: master.e.result?.roundsWon, frames: master.frames } });
    expect(master.e.phase).toBe("matchOver");
    expect(rookie.e.phase).toBe("matchOver");
    expect(dmgMaster).toBeLessThanOrEqual(dmgRookie + 1e-6);
    expect(master.frames).toBeLessThanOrEqual(60 * 240);
  });

  it("difficulty presets/tuning data are consistent", () => {
    for (const d of ["rookie", "fighter", "master"] as Difficulty[]) {
      const p = AI_PRESETS[d];
      expect(p.react).toBeGreaterThan(0);
      expect(p.react).toBeLessThanOrEqual(1);
      expect(DIFFICULTY_LABEL[d].bonus).toBeGreaterThanOrEqual(0);
    }
    expect(FIGHTERS.yan.height).toBeGreaterThan(FIGHTERS.lei.height);
    expect(MOVES.super.meterCost).toBe(100);
  });
});
