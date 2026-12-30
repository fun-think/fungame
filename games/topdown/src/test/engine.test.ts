import { describe, expect, it } from "vitest";
import { BOSS_FINAL_TIME, BOSS_FIRST_TIME, PLAYER, PLAYER_BOUND, RUN_DURATION, TICK, comboMult, xpNeeded } from "../game/constants";
import { MowEngine, type InputState } from "../game/engine";

const idle = (): InputState => ({ moveX: 0, moveZ: 0, dash: false, ult: false });

function makeEngine(director = false): MowEngine {
  const e = new MowEngine(20261230);
  e.directorEnabled = director;
  e.clearEnemies();
  e.player.invuln = 99;
  return e;
}

function stepN(e: MowEngine, seconds: number, input: InputState = idle(), each?: (i: number) => void): void {
  const steps = Math.round(seconds / TICK);
  for (let i = 0; i < steps; i++) {
    if (e.mode === "levelup") e.chooseUpgrade(e.autoPickCard());
    if (e.mode !== "playing") break;
    e.step(TICK, input);
    each?.(i);
  }
}

describe("MowEngine core loop", () => {
  it("is deterministic for the same seed (spawns, combat, upgrades)", () => {
    const runSim = () => {
      const e = new MowEngine(424242);
      e.player.invuln = 999;
      const inp = idle();
      for (let i = 0; i < 18 * 60; i++) {
        if (e.mode === "levelup") e.chooseUpgrade(e.autoPickCard());
        if (e.mode !== "playing") break;
        const a = i / 26;
        inp.moveX = Math.cos(a);
        inp.moveZ = Math.sin(a);
        inp.dash = i % 150 === 0;
        inp.ult = i % 400 === 0;
        e.step(TICK, inp);
      }
      return { snap: e.snapshot, enemies: e.enemies.map((n) => [n.kind, +n.x.toFixed(3), +n.z.toFixed(3), +n.hp.toFixed(3)]) };
    };
    const a = runSim();
    const b = runSim();
    expect(a.snap.score).toBe(b.snap.score);
    expect(a.snap.kills).toBe(b.snap.kills);
    expect(a.snap.level).toBe(b.snap.level);
    expect(a.snap.hp).toBe(b.snap.hp);
    expect(a.enemies).toEqual(b.enemies);
    expect(a.snap.kills).toBeGreaterThan(0);
    expect(a.snap.level).toBeGreaterThan(1);
  });

  it("moves the player with input and clamps to the arena bound", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    const inp: InputState = { moveX: 1, moveZ: 0, dash: false, ult: false };
    stepN(e, 1, inp);
    expect(e.player.x).toBeGreaterThan(5.5);
    expect(Math.abs(e.player.z)).toBeLessThan(0.01);
    stepN(e, 6, inp);
    expect(Math.hypot(e.player.x, e.player.z)).toBeLessThanOrEqual(PLAYER_BOUND + 0.001);
  });

  it("orbit blades automatically slice nearby enemies and award score", () => {
    const e = makeEngine();
    e.debugSpawn("gloop", 2.0, 0);
    stepN(e, 1.2);
    expect(e.stats.kills).toBe(1);
    expect(e.score).toBeGreaterThanOrEqual(10);
    expect(e.enemies.length).toBe(0);
    expect(e.gems.length).toBe(0); // magnet radius picked the shard up
  });

  it("star bolts auto-target and kill an enemy at range", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.debugSpawn("gloop", 5.2, 0, false, 12);
    stepN(e, 1.1);
    expect(e.stats.kills).toBe(1);
    expect(e.bolts.length).toBeLessThanOrEqual(4);
  });

  it("enemy contact hurts the player once per invulnerability window", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    e.player.invuln = 0;
    e.debugSpawn("gloop", 0, 0, false, 9999);
    e.step(TICK, idle());
    const afterFirst = e.player.hp;
    expect(afterFirst).toBeLessThan(PLAYER.maxHp);
    expect(e.player.invuln).toBeGreaterThan(0.5);
    stepN(e, 0.3);
    expect(e.player.hp).toBe(afterFirst);
    expect(e.stats.damageTaken).toBeGreaterThan(0);
    expect(e.combo).toBe(0);
  });

  it("collecting XP opens a 3-card level-up and applying a card resumes play", () => {
    const e = makeEngine();
    e.gems.push({ x: 0.1, z: 0, value: xpNeeded(1), age: 0, magnet: true, phase: 0, dead: false });
    e.step(TICK, idle());
    expect(e.mode).toBe("levelup");
    expect(e.choices.length).toBe(3);
    const ids = new Set(e.choices.map((c) => c.id));
    expect(ids.size).toBe(3);
    // first upgrade guarantees a brand new weapon
    expect(e.choices[0].isNew).toBe(true);
    expect(e.choices[0].level).toBe(1);
    const chosen = e.choices[0];
    expect(e.chooseUpgrade(99)).toBe(false);
    expect(e.chooseUpgrade(0)).toBe(true);
    expect(e.mode).toBe("playing");
    expect(e.pendingLevelUps).toBe(0);
    expect(e.currentLevel(chosen.id)).toBe(1);
    expect(e.stats.cardsTaken).toBe(1);
  });

  it("handles queued level-ups one card at a time and affects stats", () => {
    const e = makeEngine();
    e.mode = "levelup";
    e.pendingLevelUps = 2;
    e.choices = [
      { id: "vitality", level: 1, isNew: true },
      { id: "orbit", level: 2, isNew: false },
      { id: "magnet", level: 1, isNew: true },
    ];
    const hpBefore = e.player.hp;
    const maxBefore = e.player.maxHp;
    expect(e.chooseUpgrade(0)).toBe(true);
    expect(e.player.maxHp).toBe(maxBefore + 25);
    expect(e.player.hp).toBe(Math.min(e.player.maxHp, hpBefore + 25));
    expect(e.mode).toBe("levelup"); // one more pending
    expect(e.choices.length).toBe(3);
    e.choices = [
      { id: "orbit", level: 2, isNew: false },
      { id: "crit", level: 1, isNew: true },
      { id: "speed", level: 1, isNew: true },
    ];
    expect(e.chooseUpgrade(0)).toBe(true);
    expect(e.weaponLv.orbit).toBe(2);
    expect(e.mode).toBe("playing");
  });

  it("dash grants i-frames, moves fast, damages enemies and has a cooldown", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    e.player.invuln = 0;
    e.debugSpawn("gloop", 2.0, 0, false, 24);
    const inp: InputState = { moveX: 1, moveZ: 0, dash: true, ult: false };
    e.step(TICK, inp);
    expect(e.player.dashT).toBeGreaterThan(0);
    expect(e.player.invuln).toBeGreaterThanOrEqual(PLAYER.dashInvuln - 0.02);
    expect(e.stats.dashUses).toBe(1);
    expect(e.dashSeq).toBe(1);
    stepN(e, 0.3, { moveX: 1, moveZ: 0, dash: false, ult: false });
    expect(e.player.x).toBeGreaterThan(4.5);
    expect(e.stats.kills).toBe(1); // dash runs the gloop over
    // cooldown blocks a second dash
    e.step(TICK, { moveX: 1, moveZ: 0, dash: true, ult: false });
    expect(e.dashSeq).toBe(1);
    expect(e.player.hp).toBe(PLAYER.maxHp); // i-frames prevented contact damage
  });

  it("ultimate clears the screen, stuns survivors, vacuums gems and clears orbs", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    e.ultCharge = 100;
    e.debugSpawn("gloop", 3, 0, false, 50);
    const tank = e.debugSpawn("gloomstone", 6, 0, false, 5000);
    e.orbs.push({ x: 0, z: 0, vx: 0, vz: 0, dmg: 5, life: 5, dead: false });
    e.gems.push({ x: 12, z: 0, value: 1, age: 0, magnet: false, phase: 0, dead: false });
    e.step(TICK, { moveX: 0, moveZ: 0, dash: false, ult: true });
    expect(e.stats.ultUses).toBe(1);
    expect(e.ultUses).toBe(1);
    expect(e.ultCharge).toBeLessThan(10);
    expect(e.orbs.length).toBe(0);
    expect(e.enemies.some((n) => n.kind === "gloop")).toBe(false);
    const alive = e.enemies.find((n) => n.id === tank.id);
    expect(alive).toBeDefined();
    expect(alive!.hp).toBeLessThan(5000 - 100);
    expect(alive!.stun).toBeGreaterThan(0.5);
    expect(e.gems[0].magnet).toBe(true);
  });

  it("meteor rain telegraphs, lands and deals area damage", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    e.weaponLv.meteor = 1;
    const tank = e.debugSpawn("gloomstone", 9, 0, false, 5000);
    let sawStrike = false;
    stepN(e, 3.1, idle(), () => {
      if (e.strikes.length > 0) sawStrike = true;
    });
    expect(sawStrike).toBe(true);
    expect(e.stats.damageDealt).toBeGreaterThan(30);
    expect(tank.hp).toBeLessThan(5000);
  });

  it("nova pulse fires when enemies are close and level 5 adds a second pulse", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    e.weaponLv.nova = 5;
    e.debugSpawn("gloomstone", 3.2, 0, false, 9000);
    let pulses = 0;
    stepN(e, 1.75, idle(), () => {
      if (e.strikes.some((s) => s.kind === "pulse")) pulses = 1;
    });
    expect(pulses).toBe(1);
    // 60 base + 42 second pulse (crits only increase it)
    expect(e.stats.damageDealt).toBeGreaterThanOrEqual(100);
  });

  it("gloomstone splits into two small gloops on death", () => {
    const e = makeEngine();
    e.debugSpawn("gloomstone", 2.0, 0, false, 10);
    for (let i = 0; i < 30 && e.stats.kills === 0; i++) e.step(TICK, idle());
    expect(e.stats.kills).toBe(1);
    expect(e.enemies.length).toBe(2);
    expect(e.enemies.every((n) => n.kind === "gloop")).toBe(true);
  });

  it("spitters keep range and fire projectiles", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    e.debugSpawn("spitter", 8.5, 0, false, 9999);
    let sawShoot = false;
    stepN(e, 3.2, idle(), () => {
      for (const ev of e.drainFx()) if (ev.kind === "enemyShoot") sawShoot = true;
    });
    expect(sawShoot).toBe(true);
  });
});

describe("MowEngine director, bosses and end states", () => {
  it("spawns the first boss at 78s and replaces it with the final boss at 180s", () => {
    const e = new MowEngine(777);
    e.clearEnemies();
    e.player.invuln = 999;
    e.time = BOSS_FIRST_TIME - 0.05;
    stepN(e, 0.1);
    const first = e.activeBoss;
    expect(first).not.toBeNull();
    expect(first!.isFinalBoss).toBe(false);
    expect(first!.maxHp).toBe(2400);

    e.time = BOSS_FINAL_TIME - 0.05;
    stepN(e, 0.1);
    const bosses = e.enemies.filter((n) => n.kind === "boss" && !n.dead);
    expect(bosses.length).toBe(1);
    expect(bosses[0].isFinalBoss).toBe(true);
    expect(bosses[0].maxHp).toBe(9600);
  });

  it("killing the final boss ends the run in victory with a clear bonus", () => {
    const e = new MowEngine(888);
    e.clearEnemies();
    e.player.invuln = 999;
    e.time = BOSS_FINAL_TIME - 0.05;
    stepN(e, 0.1);
    const boss = e.activeBoss!;
    boss.hp = 1;
    boss.ringT = 999;
    boss.meteorT = 999;
    boss.summonT = 999;
    boss.x = 1.8;
    boss.z = 0;
    e.player.x = 0;
    e.player.z = 0;
    e.weaponLv.orbit = 5;
    e.weaponLv.bolt = 0;
    e.weaponLv.nova = 0;
    e.weaponLv.meteor = 0;
    stepN(e, 1.2);
    expect(e.mode).toBe("victory");
    expect(e.victoryReason).toBe("boss");
    expect(e.stats.bossesKilled).toBe(1);
    expect(e.resultScore).toBeGreaterThan(2000);
    expect(e.snapshot.score).toBe(e.resultScore);
  });

  it("surviving to 240s wins at dawn", () => {
    const e = makeEngine();
    e.time = RUN_DURATION - 0.05;
    stepN(e, 0.1);
    expect(e.mode).toBe("victory");
    expect(e.victoryReason).toBe("dawn");
    expect(e.resultScore).toBeGreaterThanOrEqual(2000);
  });

  it("losing all HP ends the run as defeated", () => {
    const e = makeEngine();
    e.weaponLv.orbit = 0;
    e.weaponLv.bolt = 0;
    e.player.invuln = 0;
    e.player.hp = 5;
    e.debugSpawn("gloop", 0, 0, false, 9999);
    e.step(TICK, idle());
    expect(e.mode).toBe("dead");
    expect(e.player.hp).toBe(0);
    expect(e.resultScore).toBe(0);
  });

  it("combo multiplier tiers and elite score bonus behave as designed", () => {
    expect(comboMult(0)).toBe(1);
    expect(comboMult(5)).toBe(1.5);
    expect(comboMult(10)).toBe(2);
    expect(comboMult(25)).toBe(3);
    expect(comboMult(50)).toBe(4);
    expect(comboMult(100)).toBe(5);
    const e = makeEngine();
    e.debugSpawn("gloop", 2.0, 0, true, 10);
    stepN(e, 0.2);
    expect(e.stats.elitesKilled).toBe(1);
    // elite gloop: 10 * 3 = 30 score, combo 1 -> >= 30
    expect(e.score).toBeGreaterThanOrEqual(30);
  });

  it("stays stable in a 25s bot-driven run with active director", () => {
    const e = new MowEngine(13579);
    e.player.invuln = 999;
    let upgrades = 0;
    const inp = idle();
    for (let i = 0; i < 25 * 60; i++) {
      if (e.mode === "levelup") {
        e.chooseUpgrade(e.autoPickCard());
        upgrades++;
      }
      if (e.mode !== "playing") break;
      const a = i / 35;
      inp.moveX = Math.cos(a);
      inp.moveZ = Math.sin(a);
      inp.dash = i % 120 === 0;
      inp.ult = e.ultReady;
      e.step(TICK, inp);
    }
    expect(e.mode).toBe("playing");
    expect(upgrades).toBeGreaterThan(0);
    expect(e.stats.kills).toBeGreaterThan(40);
    expect(e.enemies.length).toBeGreaterThan(5);
    expect(Number.isFinite(e.player.x)).toBe(true);
    expect(Number.isFinite(e.player.z)).toBe(true);
    expect(e.score).toBeGreaterThan(300);
  });
});
