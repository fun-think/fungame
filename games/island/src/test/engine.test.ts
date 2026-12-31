import { describe, expect, it } from "vitest";
import { ENEMIES, OUTPOST_ORDER, PERK_ORDER, TICK, XP } from "../game/config";
import type { Engine } from "../game/engine";
import { isGrass, padClearDistance, pathDistance, terrainHeight } from "../game/terrain";
import { IDLE_STEP, type FxEvent } from "../game/types";
import { aimAt, callPrivate, enemyByOutpost, equip, freezeEnemy, makeEngine, placePlayer, stepN } from "./helpers";

function fxEvents(e: Engine): FxEvent[] {
  return e.events.filter((ev): ev is FxEvent => ev.type !== "sfx");
}
function clearEvents(e: Engine): void {
  e.drainEvents();
}
function drainPerks(e: Engine): void {
  let guard = 0;
  while (e.perkPending && e.perkOptions && guard++ < 20) e.choosePerk(e.perkOptions[0]);
}

describe("Engine — world", () => {
  it("initializes enemies, colliders, weapons and outposts", () => {
    const e = makeEngine();
    expect(e.enemies.length).toBe(31);
    expect(e.outpostBriefs().map((b) => b.id)).toEqual(OUTPOST_ORDER);
    for (const b of e.outpostBriefs()) {
      expect(b.alive).toBe(b.total);
      expect(b.liberated).toBe(false);
      expect(b.flagReady).toBe(false);
    }
    expect(e.weapons.pistol.owned).toBe(true);
    expect(e.weapons.rifle.owned).toBe(true);
    expect(e.weapons.molotov.owned).toBe(true);
    expect(e.weapons.shotgun.owned).toBe(false);
    expect(e.weapons.sniper.owned).toBe(false);
    expect(e.slot).toBe("rifle");
    expect(e.colliders.filter((c) => c.kind === "barrel").length).toBe(20);
    expect(e.colliders.filter((c) => c.kind === "alarm").length).toBe(5);
    expect(e.pickups.length).toBe(16);
    expect(e.player.hp).toBe(100);
    expect(e.player.medkits).toBe(2);
  });

  it("difficulty scales enemy hp and starting supplies", () => {
    const easy = makeEngine("easy");
    const maniac = makeEngine("maniac");
    expect(easy.enemies[0].maxHp).toBeLessThan(maniac.enemies[0].maxHp);
    expect(easy.player.medkits).toBe(3);
    expect(maniac.player.medkits).toBe(1);
    expect(easy.diff.scoreMul).toBeLessThan(maniac.diff.scoreMul);
  });

  it("moves forward, stays on terrain and never enters deep water", () => {
    const e = makeEngine();
    const z0 = e.player.z;
    stepN(e, 120, { moveZ: 1 });
    expect(e.player.z).toBeLessThan(z0 - 5);
    expect(e.player.y).toBeCloseTo(terrainHeight(e.player.x, e.player.z), 1);
    expect(Number.isFinite(e.player.x)).toBe(true);
    placePlayer(e, 2, 114);
    stepN(e, 300, { moveZ: -1 }); // 向南冲进海里
    expect(terrainHeight(e.player.x, e.player.z)).toBeGreaterThanOrEqual(-0.281);
  });

  it("is blocked by solid buildings", () => {
    const e = makeEngine();
    placePlayer(e, 48, 39.5);
    e.player.yaw = 0; // 朝北（-z）正对 (48,36) 的木屋
    stepN(e, 150, { moveZ: 1 });
    expect(e.player.z).toBeGreaterThan(37.6);
    expect(e.player.z).toBeLessThan(38.8);
  });

  it("crouching lowers the eye height and slows movement", () => {
    const e = makeEngine();
    placePlayer(e, 2, 84);
    e.player.yaw = 0;
    stepN(e, 60, { moveZ: 1, crouch: true });
    expect(e.player.crouchT).toBeGreaterThan(0.9);
    expect(e.eyeHeight()).toBeLessThan(1.2);
    const crouchDist = 84 - e.player.z;
    placePlayer(e, 2, 84);
    stepN(e, 60, { moveZ: 1 });
    const walkDist = 84 - e.player.z;
    expect(crouchDist).toBeLessThan(walkDist);
  });
});

describe("Engine — weapons", () => {
  it("rifle fires automatically while trigger is held", () => {
    const e = makeEngine();
    placePlayer(e, 0, 90);
    clearEvents(e);
    stepN(e, 72, { fire: true }); // 1.2s
    const w = e.weapons.rifle;
    expect(w.ammo).toBeLessThanOrEqual(23);
    expect(w.ammo).toBeGreaterThanOrEqual(15);
    expect(e.stats.shots).toBe(30 - w.ammo);
    expect(fxEvents(e).filter((ev) => ev.type === "shot").length).toBeGreaterThanOrEqual(8);
  });

  it("pistol fires once per pull and reloads from reserve", () => {
    const e = makeEngine();
    placePlayer(e, 0, 90);
    equip(e, 0);
    expect(e.slot).toBe("pistol");
    stepN(e, 30, { fire: true });
    expect(e.weapons.pistol.ammo).toBe(11);
    expect(e.stats.shots).toBe(1);
    // 松开扳机后重新按下才会再次击发
    stepN(e, 2, {});
    stepN(e, 2, { fire: true });
    expect(e.weapons.pistol.ammo).toBe(10);
    // 换弹
    stepN(e, 1, { reload: true });
    expect(e.weapons.pistol.reloading).toBe(true);
    stepN(e, 80, {});
    expect(e.weapons.pistol.reloading).toBe(false);
    expect(e.weapons.pistol.ammo).toBe(12);
    expect(e.weapons.pistol.reserve).toBe(46);
  });

  it("headshots deal bonus damage and kill a raider with one pistol round", () => {
    const e = makeEngine();
    const en = enemyByOutpost(e, "cove", "militia");
    freezeEnemy(e, en, 10, 90, 0);
    placePlayer(e, 10, 80);
    equip(e, 0);
    aimAt(e, en.x, en.y + 1.62, en.z);
    clearEvents(e);
    stepN(e, 1, { fire: true, ads: true });
    expect(en.dead).toBe(true);
    expect(en.headshot).toBe(true);
    expect(e.stats.kills).toBe(1);
    expect(e.stats.headshots).toBe(1);
    expect(e.xp).toBeGreaterThanOrEqual(140);
    const died = fxEvents(e).find((ev) => ev.type === "enemyDied");
    expect(died && died.type === "enemyDied" && died.headshot).toBe(true);
    const hm = fxEvents(e).filter((ev) => ev.type === "hitmarker");
    expect(hm.some((ev) => ev.type === "hitmarker" && ev.crit && ev.kill)).toBe(true);
  });

  it("body shots hurt but do not kill a healthy raider", () => {
    const e = makeEngine();
    const en = enemyByOutpost(e, "sawmill", "militia");
    freezeEnemy(e, en, 10, 90, 0);
    placePlayer(e, 10, 80);
    equip(e, 0);
    aimAt(e, en.x, en.y + 0.95, en.z);
    stepN(e, 1, { fire: true, ads: true });
    expect(en.dead).toBe(false);
    expect(en.hp).toBeLessThan(60);
    expect(en.hp).toBeGreaterThan(15);
    expect(e.stats.kills).toBe(0);
  });

  it("stealth takedown only works from behind and awards stealth XP", () => {
    const e = makeEngine();
    const en = enemyByOutpost(e, "cove", "militia");
    freezeEnemy(e, en, 10, 90, 0); // 朝北
    // 正面按 E：无效
    placePlayer(e, 10, 88.6);
    stepN(e, 1, { interact: true });
    expect(en.dead).toBe(false);
    // 背后按 E：击倒
    placePlayer(e, 10, 91.4);
    clearEvents(e);
    stepN(e, 1, { interact: true });
    expect(en.dead).toBe(true);
    expect(e.stats.stealthKills).toBe(1);
    expect(e.xp).toBe(150);
    const died = fxEvents(e).find((ev) => ev.type === "enemyDied");
    expect(died && died.type === "enemyDied" && died.stealth).toBe(true);
  });

  it("melee hits a target in front with a cooldown", () => {
    const e = makeEngine();
    const en = enemyByOutpost(e, "sawmill", "militia");
    freezeEnemy(e, en, 10, 90, 0);
    placePlayer(e, 10, 88.2);
    aimAt(e, en.x, en.y + 1.2, en.z);
    stepN(e, 1, { melee: true });
    expect(en.hp).toBeLessThanOrEqual(60 - 45 + 0.01);
    const hpAfter = en.hp;
    stepN(e, 10, { melee: true });
    expect(en.hp).toBe(hpAfter);
  });
});

describe("Engine — outposts, alarm, fire & progression", () => {
  it("clearing an outpost silently unlocks its flag, reward and refill", () => {
    const e = makeEngine();
    const cove = e.outposts.cove;
    const enemies = e.enemies.filter((en) => en.outpost === "cove");
    expect(enemies.length).toBe(6);
    for (let i = 0; i < enemies.length - 1; i++) callPrivate(e, "killEnemy", enemies[i], false, false);
    expect(cove.flagReady).toBe(false);
    callPrivate(e, "killEnemy", enemies[enemies.length - 1], false, false);
    expect(cove.flagReady).toBe(true);
    drainPerks(e);
    const xpBefore = e.xp;
    e.weapons.rifle.ammo = 3;
    e.weapons.rifle.reserve = 5;
    placePlayer(e, 57, 43.5);
    stepN(e, 1, { interact: true });
    expect(cove.liberated).toBe(true);
    expect(cove.silent).toBe(true);
    expect(e.stats.outposts).toBe(1);
    expect(e.stats.silentOutposts).toBe(1);
    expect(e.xp - xpBefore).toBe(XP.outpost + XP.silentBonus);
    expect(e.weapons.shotgun.owned).toBe(true);
    expect(e.weapons.shotgun.ammo).toBe(6);
    expect(e.weapons.rifle.ammo).toBe(30);
    expect(e.weapons.rifle.reserve).toBe(150);
    expect(e.respawnOutpost).toBe("cove");
    expect(e.lastRespawn.x).toBeCloseTo(cove.flagX + 1.8, 5);
    // 再次互动不会重复结算
    const xpAfter = e.xp;
    stepN(e, 1, { interact: true });
    expect(e.xp).toBe(xpAfter);
  });

  it("raising the keep flag after defeating Ironfin wins the run", () => {
    const e = makeEngine();
    const keep = e.outposts.keep;
    const guards = e.enemies.filter((en) => en.outpost === "keep" && en.type !== "boss");
    const boss = e.enemies.find((en) => en.type === "boss")!;
    for (const en of guards) callPrivate(e, "killEnemy", en, false, false);
    expect(keep.flagReady).toBe(false);
    const xpBeforeBoss = e.xp;
    callPrivate(e, "killEnemy", boss, false, false);
    expect(keep.flagReady).toBe(true);
    expect(e.xp - xpBeforeBoss).toBeGreaterThanOrEqual(XP.bossKill);
    expect(boss.dead).toBe(true);
    drainPerks(e);
    placePlayer(e, 46, -47.2);
    stepN(e, 1, { interact: true });
    expect(keep.liberated).toBe(true);
    expect(e.victory).toBe(true);
    expect(e.over).toBe(true);
    // 结算后不再推进
    const t = e.time;
    stepN(e, 10, { moveZ: 1 });
    expect(e.time).toBe(t);
  });

  it("alarm box can be destroyed before the alarm is raised", () => {
    const e = makeEngine();
    const alarm = e.colliders.find((c) => c.kind === "alarm" && c.outpost === "cove")!;
    callPrivate(e, "damageCollider", alarm, 10);
    expect(alarm.dead).toBe(false);
    callPrivate(e, "damageCollider", alarm, 999);
    expect(alarm.dead).toBe(true);
    expect(e.outposts.cove.alarmDisabled).toBe(true);
    callPrivate(e, "triggerAlarm", e.outposts.cove);
    expect(e.outposts.cove.alarmTriggered).toBe(false);
    expect(e.outposts.cove.pendingWave).toBeNull();
  });

  it("triggering the alarm spawns a reinforcement wave after a delay", () => {
    const e = makeEngine();
    placePlayer(e, 0, 100);
    clearEvents(e);
    callPrivate(e, "triggerAlarm", e.outposts.cove);
    const cove = e.outposts.cove;
    expect(cove.alarmTriggered).toBe(true);
    expect(cove.silent).toBe(false);
    expect(e.stats.alarmCount).toBe(1);
    expect(cove.pendingWave?.count).toBe(4);
    const types = fxEvents(e).map((ev) => ev.type);
    expect(types).toContain("alarm");
    expect(types).toContain("waveIncoming");
    // 等待增援抵达
    stepN(e, Math.ceil((cove.pendingWave!.at + 0.2) / TICK), {});
    expect(cove.pendingWave).toBeNull();
    const coveEnemies = e.enemies.filter((en) => en.outpost === "cove");
    expect(coveEnemies.length).toBe(10);
    expect(fxEvents(e).some((ev) => ev.type === "waveSpawn" && ev.count === 4)).toBe(true);
    // 清空（含增援）后才可升旗，且失去寂静奖励
    drainPerks(e);
    for (const en of coveEnemies) callPrivate(e, "killEnemy", en, false, false);
    expect(cove.flagReady).toBe(true);
    drainPerks(e);
    const before = e.xp;
    placePlayer(e, 57, 43.5);
    stepN(e, 1, { interact: true });
    expect(cove.liberated).toBe(true);
    expect(cove.silent).toBe(false);
    expect(e.xp - before).toBe(XP.outpost);
    expect(e.stats.silentOutposts).toBe(0);
  });

  it("live guards spot the player, run to the alarm and shoot back", () => {
    const e = makeEngine("easy");
    placePlayer(e, 57.5, 48.5);
    let combatSeen = false;
    for (let i = 0; i < 1200 && !combatSeen; i++) {
      e.step(TICK, IDLE_STEP);
      if (i % 5 === 0 && e.enemies.some((en) => en.outpost === "cove" && (en.state === "combat" || en.state === "alarm"))) combatSeen = true;
    }
    expect(combatSeen).toBe(true);
    let alarmSeen = false;
    for (let i = 0; i < 900 && !alarmSeen; i++) {
      e.step(TICK, IDLE_STEP);
      if (e.outposts.cove.alarmTriggered) alarmSeen = true;
    }
    expect(alarmSeen).toBe(true);
    // 增援抵达后玩家会在交火中受伤
    let hurtSeen = e.stats.damageTaken > 0;
    for (let i = 0; i < 1400 && !hurtSeen; i++) {
      e.step(TICK, IDLE_STEP);
      if (e.stats.damageTaken > 0) hurtSeen = true;
    }
    expect(hurtSeen).toBe(true);
    expect(e.outposts.cove.alarmTriggered).toBe(true);
  });

  it("killing all keep guards including the boss enables the keep flag", () => {
    const e = makeEngine();
    const keep = e.outposts.keep;
    const guards = e.enemies.filter((en) => en.outpost === "keep" && en.type !== "boss");
    for (const en of guards) callPrivate(e, "killEnemy", en, false, false);
    expect(keep.flagReady).toBe(false);
    const boss = e.enemies.find((en) => en.type === "boss")!;
    clearEvents(e);
    callPrivate(e, "killEnemy", boss, false, false);
    expect(keep.flagReady).toBe(true);
    const died = fxEvents(e).find((ev) => ev.type === "enemyDied" && ev.kind === "boss");
    expect(died && died.type === "enemyDied" && died.xp).toBeGreaterThanOrEqual(800);
  });

  it("molotov ignites grass and burns enemies over time", () => {
    const e = makeEngine();
    // 找一块开阔草地
    let spot: [number, number] | null = null;
    outer: for (let x = -60; x <= 60; x += 4) {
      for (let z = 50; z <= 90; z += 4) {
        if (isGrass(x, z) && pathDistance(x, z) > 5 && padClearDistance(x, z) > 6) {
          spot = [x, z];
          break outer;
        }
      }
    }
    expect(spot).not.toBeNull();
    const [gx, gz] = spot!;
    const en = enemyByOutpost(e, "cove", "militia");
    freezeEnemy(e, en, gx, gz, 0);
    clearEvents(e);
    callPrivate(e, "explodeMolotov", gx, gz);
    expect(e.fire.burningCount()).toBeGreaterThan(0);
    expect(e.fire.damageAt(gx, gz)).toBeGreaterThan(0);
    expect(fxEvents(e).some((ev) => ev.type === "fireIgnite")).toBe(true);
    expect(en.hp).toBeLessThan(60);
    stepN(e, 200, {}); // ~3.3s 火焰灼烧
    expect(en.dead).toBe(true);
    expect(fxEvents(e).some((ev) => ev.type === "enemyDied")).toBe(true);
  });

  it("explosive barrels chain-detonate and hurt nearby guards", () => {
    const e = makeEngine();
    const barrels = e.colliders.filter((c) => c.kind === "barrel" && c.outpost === "cove");
    expect(barrels.length).toBeGreaterThanOrEqual(2);
    // 找相邻的两个油桶（< 8m）
    let a = barrels[0];
    let b: (typeof barrels)[number] | null = null;
    let best = Infinity;
    for (let i = 0; i < barrels.length; i++) {
      for (let j = i + 1; j < barrels.length; j++) {
        const d = Math.hypot(barrels[i].x - barrels[j].x, barrels[i].z - barrels[j].z);
        if (d < best) {
          best = d;
          a = barrels[i];
          b = barrels[j];
        }
      }
    }
    expect(b).not.toBeNull();
    expect(best).toBeLessThan(8);
    clearEvents(e);
    callPrivate(e, "damageCollider", a, 999);
    expect(a.dead).toBe(true);
    stepN(e, 40, {});
    expect(b!.dead).toBe(true);
    expect(fxEvents(e).filter((ev) => ev.type === "explosion").length).toBeGreaterThanOrEqual(2);
  });

  it("throwing a molotov uses a charge and emits a projectile", () => {
    const e = makeEngine();
    placePlayer(e, 0, 90);
    expect(e.player.firebombs).toBe(1);
    const ok = callPrivate<boolean>(e, "tryThrowMolotov");
    expect(ok).toBe(true);
    expect(e.player.firebombs).toBe(0);
    expect(e.throwables.length).toBe(1);
    expect(e.weapons.molotov.ammo).toBe(0);
    // 冷却期间无法连投
    expect(callPrivate<boolean>(e, "tryThrowMolotov")).toBe(false);
  });
});

describe("Engine — xp, perks, health & revive", () => {
  it("level-ups offer three unique perks and grant all nine over a run", () => {
    const e = makeEngine();
    expect(e.perkPending).toBe(false);
    e.addXp(300);
    expect(e.perkPending).toBe(true);
    expect(e.perkOptions?.length).toBe(3);
    expect(new Set(e.perkOptions).size).toBe(3);
    expect(e.level).toBe(2);
    const first = e.perkOptions![0];
    const notOffered = PERK_ORDER.find((p) => !e.perkOptions!.includes(p))!;
    expect(e.choosePerk(notOffered)).toBe(false);
    expect(e.choosePerk(first)).toBe(true);
    expect(e.ownedPerks.has(first)).toBe(true);
    expect(e.perkPending).toBe(false);
    // 大量经验：连续升级直到拿满 9 个技能
    e.addXp(30000);
    drainPerks(e);
    expect(e.ownedPerks.size).toBe(9);
    expect(e.perkPending).toBe(false);
    expect(e.player.maxMedkits).toBe(6);
    expect(e.player.maxFirebombs).toBeGreaterThanOrEqual(3);
    expect(e.addXp(1000)).toBeUndefined();
    expect(e.perkPending).toBe(false);
  });

  it("simulation freezes while a perk choice is pending", () => {
    const e = makeEngine();
    e.addXp(300);
    expect(e.perkPending).toBe(true);
    const t = e.time;
    stepN(e, 30, { moveZ: 1 });
    expect(e.time).toBe(t);
    e.choosePerk(e.perkOptions![0]);
    stepN(e, 30, { moveZ: 1 });
    expect(e.time).toBeGreaterThan(t);
  });

  it("player death, ad revive and final defeat flow", () => {
    const e = makeEngine();
    placePlayer(e, 10, 80);
    e.hurtPlayer(999, 10, 85);
    expect(e.playerDown).toBe(true);
    expect(e.player.hp).toBe(0);
    const hpBefore = e.player.hp;
    stepN(e, 10, {});
    expect(e.player.hp).toBe(hpBefore);
    expect(e.revive()).toBe(true);
    expect(e.reviveUsed).toBe(true);
    expect(e.playerDown).toBe(false);
    expect(e.player.hp).toBe(65);
    // 回到出生点
    expect(e.player.x).toBeCloseTo(2, 5);
    expect(e.player.z).toBeCloseTo(104, 5);
    e.hurtPlayer(999, 0, 0);
    expect(e.playerDown).toBe(true);
    expect(e.revive()).toBe(false);
    e.endRun(false);
    expect(e.over).toBe(true);
    expect(e.victory).toBe(false);
  });

  it("flak vest reduces incoming damage", () => {
    const a = makeEngine();
    const b = makeEngine();
    b.ownedPerks.add("armor");
    a.hurtPlayer(50, 0, 0);
    b.hurtPlayer(50, 0, 0);
    expect(b.player.hp).toBeGreaterThan(a.player.hp);
    expect(b.stats.damageTaken).toBeLessThan(a.stats.damageTaken);
  });

  it("difficulty modifies enemy shot damage", () => {
    const easy = makeEngine("easy");
    const maniac = makeEngine("maniac");
    for (const e of [easy, maniac]) {
      const en = enemyByOutpost(e, "cove", "militia");
      freezeEnemy(e, en, 0, 93, 0);
      placePlayer(e, 0, 90);
      for (let i = 0; i < 8; i++) callPrivate(e, "fireEnemyShot", en, ENEMIES.militia);
    }
    expect(easy.stats.damageTaken).toBeGreaterThan(0);
    expect(maniac.stats.damageTaken).toBeGreaterThan(0);
    expect(easy.stats.damageTaken).toBeLessThan(maniac.stats.damageTaken);
  });

  it("scavenger raises reserve ammo caps on outpost refill", () => {
    const e = makeEngine();
    e.ownedPerks.add("scavenger");
    const enemies = e.enemies.filter((en) => en.outpost === "cove");
    for (const en of enemies) callPrivate(e, "killEnemy", en, false, false);
    drainPerks(e);
    placePlayer(e, 57, 43.5);
    stepN(e, 1, { interact: true });
    expect(e.weapons.rifle.reserve).toBe(Math.round(150 * 1.4));
  });

  it("full run without input keeps every entity finite", () => {
    const e = makeEngine();
    for (let i = 0; i < 600; i++) e.step(TICK, IDLE_STEP);
    for (const en of e.enemies) {
      expect(Number.isFinite(en.x) && Number.isFinite(en.y) && Number.isFinite(en.z)).toBe(true);
      expect(Number.isFinite(en.yaw)).toBe(true);
    }
    expect(Number.isFinite(e.player.x + e.player.y + e.player.z + e.player.yaw + e.player.pitch)).toBe(true);
  });
});

