import { describe, expect, it } from "vitest";
import { COLLIDERS, SIGHT_COLLIDERS } from "../game/arena";
import {
  AFFIX_ORDER,
  AFFIXES,
  CHIPS,
  CHIP_ORDER,
  DIFFICULTIES,
  ENEMIES,
  EVENTS,
  EVENT_ORDER,
  FLOORS,
  META_UPGRADES,
  PLAYER,
  RARITY_META,
  RULES,
  WEAPONS,
  computeMods,
  floorDef,
  rerollRarity,
  rollAffixes,
  rollRarity,
  wavesForRoom,
} from "../game/config";
import { GameEngine } from "../game/engine";
import { clamp, rayBox, raySphere, resolveCircle, segmentBlocked } from "../game/math";
import { mergeMeta, metaUpgradeCost, runCoreReward } from "../game/meta";
import type { EnemyState, EnemyType, EngineEvent, EventId, StepInput, WeaponAffixId, WeaponId, WeaponState } from "../game/types";
import { IDLE_STEP } from "../game/types";
import { computeView } from "../game/view";

const TICK = 1 / 60;

function step(partial: Partial<StepInput> = {}): StepInput {
  return { ...IDLE_STEP, ...partial };
}

function mkWeapon(id: WeaponId, rarity: WeaponState["rarity"] = "common", affixes: WeaponAffixId[] = []): WeaponState {
  const def = WEAPONS[id];
  return { id, rarity, affixes, ammo: def.magSize, reserve: def.reserveStart, reloading: false, reloadT: 0, cooldown: 0 };
}

/** 关闭波次导演与传送门，方便单点测试（默认单层，便于测通关）。 */
function quietRun(starter: WeaponId = "pulse_rifle", seed = 1234): GameEngine {
  const e = new GameEngine(seed);
  e.startRun(starter, { seed, floorTotal: 1 });
  e.roomPhase = "cleared";
  e.doors = [];
  e.waveTimer = 999;
  e.player.invuln = 0;
  return e;
}

function place(e: GameEngine, type: EnemyType, x: number, z: number, extra: Partial<EnemyState> = {}): EnemyState {
  const en = e.debugSpawn(type, x, z, extra.elite === true);
  Object.assign(en, { spawnT: 1, x, z, y: ENEMIES[type].hoverY, stateAge: 0, stateT: 0, attackCd: 0 }, extra);
  return en;
}

function advance(e: GameEngine, seconds: number, input: StepInput = IDLE_STEP): EngineEvent[] {
  const events: EngineEvent[] = [];
  const steps = Math.ceil(seconds / TICK);
  for (let i = 0; i < steps; i++) {
    e.update(TICK, input);
    events.push(...e.events.splice(0));
  }
  return events;
}

function aimAt(e: GameEngine, target: EnemyState): void {
  const p = e.player;
  const def = ENEMIES[target.type];
  const dx = target.x - p.x;
  const dz = target.z - p.z;
  e.player.yaw = Math.atan2(-dx, -dz);
  e.player.pitch = Math.atan2(target.y + def.bodyY - (p.y + PLAYER.eye), Math.hypot(dx, dz));
}

function beginRoom(e: GameEngine, type: "combat" | "elite" | "supply" | "shop" | "event" | "rest" | "boss", index: number): void {
  (e as unknown as { beginRoom: (t: string, i: number) => void }).beginRoom(type, index);
}

describe("几何 / 碰撞工具", () => {
  it("resolveCircle 把圆推出立柱", () => {
    const [x, z] = resolveCircle(-5.1, -6, 0.38, COLLIDERS);
    expect(x).toBeGreaterThanOrEqual(-5.3 + 0.38 - 1e-6);
    expect(z).toBeCloseTo(-6, 5);
  });

  it("rayBox / raySphere 命中判定", () => {
    const box = { x0: -1, x1: 1, y0: 0, y1: 2, z0: -1, z1: 1 };
    expect(rayBox(0, 1, 5, 0, 0, -1, box)).toBeCloseTo(4, 6);
    expect(rayBox(0, 3, 5, 0, 0, -1, box)).toBeNull();
    expect(raySphere(0, 0, 5, 0, 0, -1, 0, 0, 0, 1)).toBeCloseTo(4, 6);
    expect(raySphere(2, 0, 5, 0, 0, -1, 0, 0, 0, 1)).toBeNull();
    expect(raySphere(0, 0, 5, 0, 0, 1, 0, 0, 0, 1)).toBeNull();
  });

  it("segmentBlocked 识别墙 / 立柱遮挡", () => {
    expect(segmentBlocked(-6, -4.2, -6, -7.8, SIGHT_COLLIDERS)).toBe(true);
    expect(segmentBlocked(0, 5, 0, -3, SIGHT_COLLIDERS)).toBe(false);
    expect(clamp(5, 0, 1)).toBe(1);
  });
});

describe("武器与命中", () => {
  it("脉冲步枪命中躯干：扣血、命中事件、弹药与统计", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const enemy = place(e, "striker", 0, 0);
    aimAt(e, enemy);
    e.update(TICK, step({ fire: true, ads: true }));
    const events = e.events.splice(0);
    expect(enemy.hp).toBeCloseTo(ENEMIES.striker.maxHp - WEAPONS.pulse_rifle.damage, 5);
    expect(e.weapon.ammo).toBe(WEAPONS.pulse_rifle.magSize - 1);
    expect(e.shotsFired).toBe(1);
    expect(e.shotsHit).toBe(1);
    expect(events.some((ev) => ev.type === "hit" && ev.crit === false)).toBe(true);
  });

  it("爆头双倍伤害并计入爆头击杀加分", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const enemy = place(e, "striker", 0, 0);
    const aimHead = () => {
      e.player.yaw = 0;
      e.player.pitch = Math.atan2(ENEMIES.striker.headY - PLAYER.eye, 5);
    };
    aimHead();
    e.update(TICK, step({ fire: true, ads: true }));
    expect(enemy.hp).toBeCloseTo(ENEMIES.striker.maxHp - WEAPONS.pulse_rifle.damage * WEAPONS.pulse_rifle.headMult, 5);
    expect(e.events.some((ev) => ev.type === "hit" && ev.crit === true)).toBe(true);
    e.weapon.cooldown = 0;
    e.player.invuln = 99;
    aimHead();
    e.events.length = 0;
    e.update(TICK, step({ fire: true, ads: true }));
    expect(enemy.dead).toBe(true);
    expect(e.kills).toBe(1);
    expect(e.headshots).toBe(1);
    expect(e.score).toBe(ENEMIES.striker.score + RULES.critKillBonus);
  });

  it("散射霰弹枪一枪 8 颗弹丸", () => {
    const e = quietRun("scatter_shotgun");
    e.player.x = 0;
    e.player.z = 5;
    const enemy = place(e, "gunner", 0, 2.2);
    aimAt(e, enemy);
    e.update(TICK, step({ fire: true, ads: true }));
    expect(e.shotsFired).toBe(8);
    expect(enemy.hp).toBeLessThan(ENEMIES.gunner.maxHp - WEAPONS.scatter_shotgun.damage * 2);
    expect(e.weapon.ammo).toBe(WEAPONS.scatter_shotgun.magSize - 1);
    expect(e.weapon.id).toBe("scatter_shotgun");
  });

  it("磁轨狙击最多穿透 3 个目标（后续伤害 85% 递减）", () => {
    const e = quietRun("rail_sniper");
    e.player.x = 0;
    e.player.z = 5;
    const a = place(e, "striker", 0, 2.5);
    const b = place(e, "striker", 0, 1.0);
    const c = place(e, "striker", 0, -0.5);
    const d = place(e, "striker", 0, -2.0);
    e.player.yaw = 0;
    e.player.pitch = Math.atan2(ENEMIES.striker.bodyY - PLAYER.eye, 7.5);
    e.update(TICK, step({ fire: true, ads: true }));
    expect(a.dead).toBe(true);
    expect(b.dead).toBe(true);
    expect(c.hp).toBeCloseTo(70 - 88 * 0.85 * 0.85, 1);
    expect(c.dead).toBe(false);
    expect(d.hp).toBe(70);
    expect(e.kills).toBe(2);
  });

  it("射速间隔限制连发，换弹补满弹匣并扣备弹", () => {
    const e = quietRun();
    const def = WEAPONS.pulse_rifle;
    e.update(TICK, step({ fire: true }));
    e.update(TICK, step({ fire: true }));
    expect(e.weapon.ammo).toBe(def.magSize - 1);
    expect(e.weapon.cooldown).toBeGreaterThan(0);
    e.weapon.ammo = 10;
    e.weapon.cooldown = 0;
    e.events.length = 0;
    e.update(TICK, step({ reload: true }));
    expect(e.weapon.reloading).toBe(true);
    advance(e, def.reloadTime + 0.05);
    expect(e.weapon.reloading).toBe(false);
    expect(e.weapon.ammo).toBe(def.magSize);
    expect(e.weapon.reserve).toBe(def.reserveMax - 20);
  });

  it("空仓开火触发空仓事件并自动换弹", () => {
    const e = quietRun();
    e.weapon.ammo = 0;
    e.update(TICK, step({ fire: true }));
    expect(e.events.some((ev) => ev.type === "empty")).toBe(true);
    expect(e.weapon.reloading).toBe(true);
    expect(e.shotsFired).toBe(0);
  });

  it("Q 键切换主副武器（冷却 0.22s）", () => {
    const e = quietRun();
    e.weapons[1] = mkWeapon("rail_sniper");
    e.update(TICK, step({ switchWeapon: true }));
    expect(e.activeSlot).toBe(1);
    expect(e.weapon.id).toBe("rail_sniper");
    expect(e.events.some((ev) => ev.type === "weaponSwitch" && ev.weapon === "rail_sniper")).toBe(true);
    e.update(TICK, step({ switchWeapon: true }));
    expect(e.activeSlot).toBe(0);
  });
});

describe("稀有度与武器词缀", () => {
  it("稀有度倍率与词缀数量", () => {
    expect(RARITY_META.common.affixCount).toBe(0);
    expect(RARITY_META.rare.affixCount).toBe(1);
    expect(RARITY_META.epic.affixCount).toBe(2);
    expect(RARITY_META.legendary.affixCount).toBe(3);
    expect(RARITY_META.legendary.mult).toBeGreaterThan(RARITY_META.epic.mult);
  });

  it("rollAffixes 数量与稀有度一致且不重复", () => {
    const e = new GameEngine(3);
    // 使用确定性 rng 验证：通过 engine 的稀有度/词缀字段在 supply 房间生成中体现不重复
    beginRoom(e, "supply", 1);
    for (const ped of e.pedestals) {
      expect(ped.affixes.length).toBe(RARITY_META[ped.rarity].affixCount);
      expect(new Set(ped.affixes).size).toBe(ped.affixes.length);
    }
    // 纯函数：各种子下都满足不重复、属于词缀池
    let seed = 1;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 40; i++) {
      const r = rollRarity(1 + (i % 3), rng);
      const aff = rollAffixes(r, rng);
      expect(aff.length).toBe(RARITY_META[r].affixCount);
      expect(new Set(aff).size).toBe(aff.length);
      for (const a of aff) expect(AFFIX_ORDER).toContain(a);
      expect(["rare", "epic", "legendary"]).toContain(rerollRarity(1 + (i % 3), rng));
    }
  });

  it("传说 + 疾速/高爆弹头/扩容 对有效数值的影响", () => {
    const e = quietRun();
    e.weapons[0] = mkWeapon("pulse_rifle", "legendary", ["rapid", "hollow", "extended"]);
    const st = e.stats();
    expect(st.damage).toBeCloseTo(24 * 1.25 * 1.15, 5);
    expect(st.fireInterval).toBeCloseTo(0.1 * 0.88, 6);
    expect(st.magSize).toBe(Math.floor(30 * 1.25));
  });

  it("贯穿词缀让磁轨狙击额外穿透 1 个目标（共 4 个）", () => {
    const e = quietRun();
    e.weapons[0] = mkWeapon("rail_sniper", "epic", ["piercing", "extended"]);
    e.player.x = 0;
    e.player.z = 5;
    const a = place(e, "striker", 0, 2.5);
    const b = place(e, "striker", 0, 1.0);
    const c = place(e, "striker", 0, -0.5);
    const d = place(e, "striker", 0, -2.0);
    e.player.yaw = 0;
    e.player.pitch = Math.atan2(ENEMIES.striker.bodyY - PLAYER.eye, 7.5);
    e.update(TICK, step({ fire: true, ads: true }));
    expect(a.dead).toBe(true);
    expect(b.dead).toBe(true);
    expect(c.dead).toBe(true);
    expect(d.hp).toBeCloseTo(70 - 88 * 1.16 * Math.pow(0.85, 3), 1);
    expect(d.dead).toBe(false);
    expect(e.kills).toBe(3);
  });

  it("汲血弹与爆裂弹词缀", () => {
    const e = quietRun();
    e.weapons[0] = mkWeapon("pulse_rifle", "epic", ["vampiric_round", "volatile_round"]);
    e.player.hp = 50;
    e.player.x = 0;
    e.player.z = 5;
    const target = place(e, "striker", 0, 2.5);
    const near = place(e, "gunner", 1.2, 2.5);
    aimAt(e, target);
    target.hp = 20;
    e.update(TICK, step({ fire: true, ads: true }));
    expect(target.dead).toBe(true);
    expect(e.player.hp).toBe(54); // 汲血弹 +4
    expect(near.hp).toBeCloseTo(ENEMIES.gunner.maxHp - 25, 5); // 爆裂弹 25 溅射
  });
});

describe("芯片与构筑", () => {
  it("computeMods 叠加计算", () => {
    const m = computeMods(["hollow_point", "hollow_point", "trigger", "glass_cannon", "nanoweave", "weak_spots", "vampiric"]);
    expect(m.damage).toBeCloseTo(1 + 0.4 + 0.4, 6);
    expect(m.fireRate).toBeCloseTo(1.15, 6);
    expect(m.maxHp).toBe(100 + 25 - 20);
    expect(m.head).toBeCloseTo(1.35, 6);
    expect(m.lifesteal).toBe(6);
    expect(m.volatile).toBe(false);
  });

  it("三选一：选择后应用芯片、生成传送门", () => {
    const e = quietRun();
    e.roomPhase = "reward";
    e.awaitingChoice = true;
    e.chipOptions = ["hollow_point", "trigger", "fast_hands"];
    e.update(TICK, step({ fire: true }));
    expect(e.shotsFired).toBe(0);
    expect(e.chooseChip("hollow_point")).toBe(true);
    expect(e.chips).toEqual(["hollow_point"]);
    expect(e.awaitingChoice).toBe(false);
    expect(e.roomPhase).toBe("cleared");
    expect(e.doors.map((d) => d.type)).toEqual(["combat", "elite"]);
    expect(e.stats().damage).toBeCloseTo(24 * 1.2, 6);
    expect(e.chooseChip("trigger")).toBe(false);
  });

  it("纳米装甲 +25 上限并回血；玻璃大炮扣上限并截断生命", () => {
    const e = quietRun();
    e.player.hp = 50;
    e.roomPhase = "reward";
    e.awaitingChoice = true;
    e.chipOptions = ["nanoweave", "glass_cannon", "light_step"];
    e.chooseChip("nanoweave");
    expect(e.maxHp).toBe(125);
    expect(e.player.hp).toBe(75);
    e.roomPhase = "reward";
    e.awaitingChoice = true;
    e.chipOptions = ["glass_cannon", "light_step", "trigger"];
    e.chooseChip("glass_cannon");
    expect(e.maxHp).toBe(105);
    expect(e.player.hp).toBe(75);
    e.player.hp = 100;
    e.roomPhase = "reward";
    e.awaitingChoice = true;
    e.chipOptions = ["glass_cannon", "hollow_point", "trigger"];
    e.chooseChip("glass_cannon");
    expect(e.player.hp).toBe(85);
  });

  it("击杀回血与爆裂核心芯片", () => {
    const e = quietRun();
    e.chips = ["vampiric", "volatile"];
    e.mods = computeMods(e.chips);
    e.player.hp = 50;
    e.player.x = 0;
    e.player.z = 5;
    const target = place(e, "striker", 0, 2.5);
    const near = place(e, "gunner", 1.2, 2.5);
    aimAt(e, target);
    target.hp = 20;
    e.update(TICK, step({ fire: true, ads: true }));
    expect(target.dead).toBe(true);
    expect(e.player.hp).toBe(56);
    expect(near.hp).toBeCloseTo(ENEMIES.gunner.maxHp - RULES.volatileDamage, 5);
  });
});

describe("玩家移动 / 冲刺", () => {
  it("WASD 前进与墙体阻挡", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 8;
    e.player.yaw = 0;
    advance(e, 0.5, step({ moveZ: 1 }));
    expect(e.player.z).toBeLessThan(8 - 1.5);
    e.player.x = -11;
    e.player.z = 0;
    e.player.yaw = Math.PI / 2;
    advance(e, 2, step({ moveZ: 1 }));
    expect(e.player.x).toBeGreaterThanOrEqual(-12 + PLAYER.radius - 0.01);
  });

  it("冲刺带无敌帧并躲开突袭者挥砍", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 0;
    place(e, "striker", 0, -2.0, { state: "windup", stateT: 0.3 });
    e.update(TICK, step({ dash: true, moveX: 1 }));
    expect(e.player.dashCd).toBeGreaterThan(0);
    expect(e.player.invuln).toBeGreaterThan(0.15);
    expect(e.damagePlayer(10, 0, -2)).toBe(false);
    advance(e, 0.5);
    expect(e.player.hp).toBe(PLAYER.maxHp);
    expect(e.player.x).toBeGreaterThan(0.8);
  });
});

describe("敌人 AI", () => {
  it("突袭者：追击 → 前摇 → 命中扣血 → 收招", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 0;
    place(e, "striker", 0, -4, { state: "chase" });
    let sawWindup = false;
    let events: EngineEvent[] = [];
    for (let i = 0; i < 120; i++) {
      e.update(TICK, IDLE_STEP);
      events = events.concat(e.events.splice(0));
      if (e.enemies[0].state === "windup") sawWindup = true;
      if (e.player.hp < PLAYER.maxHp) break;
    }
    expect(sawWindup).toBe(true);
    expect(e.player.hp).toBe(PLAYER.maxHp - ENEMIES.striker.damage);
    expect(events.some((ev) => ev.type === "hurt")).toBe(true);
  });

  it("突袭者前摇被打断（受击取消挥砍）", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const striker = place(e, "striker", 0, 2.6, { state: "windup", stateT: 0.4 });
    aimAt(e, striker);
    e.update(TICK, step({ fire: true, ads: true }));
    expect(striker.state).toBe("chase");
  });

  it("炮手：瞄准后三连射，子弹命中扣血", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const gunner = place(e, "gunner", 0, -3, { attackCd: 0 });
    let sawAim = false;
    let shots = 0;
    let maxProjectiles = 0;
    for (let i = 0; i < 200; i++) {
      e.update(TICK, IDLE_STEP);
      for (const ev of e.events.splice(0)) if (ev.type === "enemyShoot") shots += 1;
      if (gunner.state === "aim") sawAim = true;
      maxProjectiles = Math.max(maxProjectiles, e.projectiles.length);
      if (e.player.hp < PLAYER.maxHp && i > 120) break;
    }
    expect(sawAim).toBe(true);
    expect(shots).toBe(ENEMIES.gunner.burst);
    expect(maxProjectiles).toBeGreaterThan(0);
    expect(e.player.hp).toBeLessThan(PLAYER.maxHp);
    expect(e.player.hp).toBeGreaterThanOrEqual(PLAYER.maxHp - ENEMIES.gunner.damage * ENEMIES.gunner.burst);
  });

  it("炮手被立柱挡住视线时保持移动而不瞄准", () => {
    const e = quietRun();
    e.player.x = -6;
    e.player.z = -4.2;
    e.player.yaw = Math.PI;
    place(e, "gunner", -6, -7.8, { attackCd: 0 });
    advance(e, 0.6);
    expect(e.enemies[0].state).not.toBe("aim");
    expect(e.projectiles.length).toBe(0);
  });

  it("重装兵：正面护盾吸收 85% 伤害，破盾后硬直并全额受伤，背后攻击无视护盾", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const bw = place(e, "bulwark", 0, 2, { yaw: Math.PI, state: "chase" });
    aimAt(e, bw);
    e.update(TICK, step({ fire: true, ads: true }));
    expect(bw.shield).toBeCloseTo(130 - 24, 5);
    expect(bw.hp).toBeCloseTo(240 - 24 * 0.15, 5);
    expect(e.events.some((ev) => ev.type === "shieldHit")).toBe(true);
    bw.shield = 10;
    e.weapon.cooldown = 0;
    e.events.length = 0;
    e.update(TICK, step({ fire: true, ads: true }));
    expect(bw.shieldBroken).toBe(true);
    expect(bw.stagger).toBeGreaterThan(1);
    expect(e.events.some((ev) => ev.type === "shieldBreak")).toBe(true);
    const hpBefore = bw.hp;
    e.weapon.cooldown = 0;
    e.update(TICK, step({ fire: true, ads: true }));
    expect(bw.hp).toBeCloseTo(hpBefore - 24, 5);

    const e2 = quietRun();
    e2.player.x = 0;
    e2.player.z = 5;
    const bw2 = place(e2, "bulwark", 0, 2, { yaw: 0, state: "chase" });
    aimAt(e2, bw2);
    e2.update(TICK, step({ fire: true, ads: true }));
    expect(bw2.shield).toBe(130);
    expect(bw2.hp).toBeCloseTo(240 - 24, 5);
  });

  it("自爆虫：贴近后引信倒计时自爆，伤害玩家且不计击杀", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    place(e, "crawler", 0, 3, { state: "chase" });
    const events = advance(e, 0.9);
    expect(e.player.hp).toBe(PLAYER.maxHp - ENEMIES.crawler.damage);
    expect(e.kills).toBe(0);
    expect(events.some((ev) => ev.type === "explode")).toBe(true);
    expect(e.enemies.filter((en) => en.type === "crawler" && !en.dead).length).toBe(0);
  });

  it("自爆虫被击杀时殉爆：对周围敌人与近处玩家造成伤害并计击杀", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const cr = place(e, "crawler", 0, 3.4, { state: "chase" });
    const other = place(e, "striker", 1.2, 3.4, { state: "recover", stateT: 5 });
    aimAt(e, cr);
    e.update(TICK, step({ fire: true, ads: true }));
    e.weapon.cooldown = 0;
    aimAt(e, cr);
    e.update(TICK, step({ fire: true, ads: true }));
    expect(cr.dead).toBe(true);
    expect(e.kills).toBe(1);
    expect(e.player.hp).toBe(PLAYER.maxHp - RULES.crawlerKillPlayerDamage);
    expect(other.hp).toBeCloseTo(70 - RULES.crawlerKillEnemyDamage, 5);
  });

  it("浮游炮：1.55m 悬停、保持距离并发射弹丸", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const wisp = place(e, "wisp", 0, -2, { attackCd: 0, state: "move" });
    expect(wisp.y).toBe(ENEMIES.wisp.hoverY);
    let sawAim = false;
    let sawShot = false;
    for (let i = 0; i < 150; i++) {
      e.update(TICK, IDLE_STEP);
      for (const ev of e.events.splice(0)) if (ev.type === "enemyShoot") sawShot = true;
      if (wisp.state === "aim") sawAim = true;
    }
    expect(sawAim).toBe(true);
    expect(sawShot).toBe(true);
    expect(e.player.hp).toBe(PLAYER.maxHp - ENEMIES.wisp.damage);
  });

  it("精英词缀：生命 ×2.4、击杀分数 ×3", () => {
    const e = quietRun();
    const elite = place(e, "striker", 0, 2, { elite: true });
    expect(elite.maxHp).toBeCloseTo(70 * RULES.eliteHpMult, 5);
    e.debugKillAll();
    expect(e.score).toBe(ENEMIES.striker.score * RULES.eliteScoreMult);
  });

  it("首领哨兵：机炮扫射、半血进入二阶段并召唤增援、死亡", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    e.player.invuln = 99;
    const boss = place(e, "sentinel", 0, -6, { state: "move", attackCd: 0 });
    expect(boss.maxHp).toBe(ENEMIES.sentinel.maxHp);
    let shots = 0;
    let sawBurst = false;
    for (let i = 0; i < 180; i++) {
      e.update(TICK, IDLE_STEP);
      for (const ev of e.events.splice(0)) if (ev.type === "enemyShoot") shots += 1;
      if (boss.state === "burst") sawBurst = true;
    }
    expect(sawBurst).toBe(true);
    expect(shots).toBeGreaterThanOrEqual(ENEMIES.sentinel.burst);

    const before = e.enemies.length;
    boss.hp = boss.maxHp * 0.4;
    e.update(TICK, IDLE_STEP);
    expect(boss.phase2).toBe(true);
    expect(e.events.some((ev) => ev.type === "bossPhase")).toBe(true);
    e.events.length = 0;
    expect(e.enemies.length).toBe(before + RULES.bossSummonCount);
    expect(e.enemies.filter((en) => en.type === "wisp").length).toBe(2);
    expect(e.enemies.filter((en) => en.type === "crawler").length).toBe(1);

    e.debugKillAll();
    expect(boss.dead).toBe(true);
  });

  it("首领收割者：瞬影突刺沿直线命中玩家并位移，半血进入二阶段", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const boss = place(e, "reaper", 0, -3, { state: "move", attackCd: 0 });
    const events = advance(e, 0.75);
    expect(events.some((ev) => ev.type === "enemyShoot" || ev.type === "bossPhase")).toBe(false);
    // 第一次攻击是瞬影突刺（aim 0.55s → dash）：玩家站在路径上被命中 24 伤害，Boss 位移到玩家身后/身前
    expect(e.player.hp).toBe(PLAYER.maxHp - ENEMIES.reaper.damage);
    expect(boss.z).toBeGreaterThan(-1);
    expect(boss.state).toBe("recover");
    boss.hp = boss.maxHp * 0.4;
    e.update(TICK, IDLE_STEP);
    expect(boss.phase2).toBe(true);
    expect(e.events.some((ev) => ev.type === "bossPhase")).toBe(true);
    e.events.length = 0;
    // 二阶段循环包含召唤：强制造 cast 状态验证召唤 2 只自爆虫
    boss.state = "cast";
    boss.stateT = 0.02;
    advance(e, 0.1);
    expect(e.enemies.filter((en) => en.type === "crawler" && !en.dead).length).toBe(2);
    e.debugKillAll();
    expect(boss.dead).toBe(true);
  });

  it("首领裂隙主脑：环形弹幕、追踪光球、召唤浮游炮（上限 4）与二阶段", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    e.player.invuln = 99;
    const boss = place(e, "core", 0, -4, { state: "move", attackCd: 0 });
    let shots = 0;
    let maxProj = 0;
    for (let i = 0; i < 120; i++) {
      e.update(TICK, IDLE_STEP);
      for (const ev of e.events.splice(0)) if (ev.type === "enemyShoot") shots += 1;
      maxProj = Math.max(maxProj, e.projectiles.length);
    }
    expect(shots).toBeGreaterThanOrEqual(2); // 2 圈环形弹幕（burst = 2）
    expect(maxProj).toBeGreaterThanOrEqual(12);
    // 追踪光球：windup 后生成 4 枚 homing 弹
    e.projectiles = [];
    boss.state = "windup";
    boss.stateT = 0.02;
    advance(e, 0.1);
    const homing = e.projectiles.filter((p) => p.homing);
    expect(homing.length).toBe(4);
    // 召唤浮游炮上限 4
    boss.phase2 = true;
    boss.state = "cast";
    boss.stateT = 0.02;
    advance(e, 0.1);
    boss.state = "cast";
    boss.stateT = 0.02;
    advance(e, 0.1);
    boss.state = "cast";
    boss.stateT = 0.02;
    advance(e, 0.1);
    expect(e.enemies.filter((en) => en.type === "wisp" && !en.dead).length).toBeLessThanOrEqual(4);
    expect(e.enemies.filter((en) => en.type === "wisp").length).toBe(4);
    e.debugKillAll();
    expect(boss.dead).toBe(true);
  });
});

describe("房间流程 / 商店 / 事件 / 楼层", () => {
  it("波次配置：三层各有不同的战斗波次与 Boss", () => {
    expect(wavesForRoom("combat", 0, 1).length).toBe(2);
    expect(wavesForRoom("elite", 1, 1)[0].elite).toBe("striker");
    expect(wavesForRoom("boss", 5, 1)).toEqual([{ sentinel: 1 }]);
    expect(wavesForRoom("boss", 5, 2)).toEqual([{ reaper: 1 }]);
    expect(wavesForRoom("boss", 5, 3)).toEqual([{ core: 1 }]);
    expect(wavesForRoom("combat", 0, 3).some((w) => (w.bulwarks ?? 0) > 0)).toBe(true);
    expect(wavesForRoom("supply", 2)).toEqual([]);
    expect(FLOORS.map((f) => f.boss)).toEqual(["sentinel", "reaper", "core"]);
  });

  it("单层（floorTotal=1）完整流程：战斗 → 芯片 → 补给换枪 → 战斗 → 休整 → 首领通关", () => {
    const e = new GameEngine(7);
    e.startRun("pulse_rifle", { seed: 7, floorTotal: 1 });
    let chipsChosen = 0;
    let pickedWeapon = false;
    const visited: string[] = [];
    let lastRoom = -1;
    for (let guard = 0; guard < 6000 && e.status === "running"; guard++) {
      e.update(TICK, IDLE_STEP);
      e.events.length = 0;
      if (e.roomIndex !== lastRoom) {
        lastRoom = e.roomIndex;
        visited.push(e.roomType);
      }
      if (e.roomPhase === "reward" && e.awaitingChoice) {
        expect(e.chipOptions.length).toBe(3);
        expect(e.chooseChip(e.chipOptions[0])).toBe(true);
        chipsChosen += 1;
        continue;
      }
      if (e.roomType === "supply" && e.roomPhase === "cleared") {
        const ped = e.pedestals.find((p) => !p.taken);
        if (ped) {
          e.player.x = ped.x;
          e.player.z = ped.z;
          expect(e.tryInteract()).toBe(true);
          pickedWeapon = true;
        }
      }
      if (e.roomPhase === "cleared" && e.doors.length > 0 && e.aliveEnemies().length === 0) {
        const d = e.doors[0];
        e.player.x = d.x;
        e.player.z = d.z;
        continue;
      }
      if (e.aliveEnemies().length > 0 && e.spawnQueue.length === 0) {
        e.debugKillAll();
      }
    }
    expect(e.status).toBe("over");
    expect(e.result).toBe("victory");
    expect(visited).toEqual(["combat", "combat", "supply", "combat", "rest", "boss"]);
    expect(e.roomsCleared).toBe(5);
    expect(chipsChosen).toBe(3);
    expect(pickedWeapon).toBe(true);
    expect(e.weapons[1]?.id).toBe("scatter_shotgun");
    expect(e.kills).toBeGreaterThanOrEqual(30);
    expect(e.score).toBeGreaterThan(3000);
    expect(e.credits).toBeGreaterThan(0);
  });

  it("三层完整流程：层末 floorClear → 进入下一层 → 第 3 层首领通关", () => {
    const e = new GameEngine(11);
    e.startRun("pulse_rifle", { seed: 11 });
    let chipsChosen = 0;
    let floorsAdvanced = 0;
    let pickups = 0;
    const bosses: string[] = [];
    const visited: string[] = [];
    let lastKey = "";
    for (let guard = 0; guard < 16000 && e.status === "running"; guard++) {
      e.update(TICK, IDLE_STEP);
      e.events.length = 0;
      const key = `${e.floor}:${e.roomIndex}`;
      if (key !== lastKey) {
        lastKey = key;
        visited.push(`${e.floor}-${e.roomType}`);
      }
      if (e.awaitingFloor) {
        expect(e.floor).toBeLessThan(e.floorTotal);
        expect(e.nextFloor()).toBe(true);
        floorsAdvanced += 1;
        continue;
      }
      if (e.roomPhase === "reward" && e.awaitingChoice) {
        expect(e.chooseChip(e.chipOptions[0])).toBe(true);
        chipsChosen += 1;
        continue;
      }
      if (e.roomType === "supply" && e.roomPhase === "cleared") {
        const ped = e.pedestals.find((p) => !p.taken);
        if (ped) {
          e.player.x = ped.x;
          e.player.z = ped.z;
          expect(e.tryInteract()).toBe(true);
          pickups += 1;
        }
      }
      if (e.roomPhase === "cleared" && e.doors.length > 0 && e.aliveEnemies().length === 0) {
        const d = e.doors[0];
        e.player.x = d.x;
        e.player.z = d.z;
        continue;
      }
      for (const en of e.enemies) if (ENEMIES[en.type].boss && en.type) bosses.push(en.type);
      if (e.aliveEnemies().length > 0 && e.spawnQueue.length === 0) {
        e.debugKillAll();
      }
    }
    expect(e.status).toBe("over");
    expect(e.result).toBe("victory");
    expect(e.floor).toBe(3);
    expect(floorsAdvanced).toBe(2);
    expect(chipsChosen).toBe(9);
    expect(pickups).toBe(3);
    expect(e.roomsCleared).toBe(15);
    expect(new Set(bosses)).toEqual(new Set(["sentinel", "reaper", "core"]));
    expect(visited).toEqual([
      "1-combat", "1-combat", "1-supply", "1-combat", "1-rest", "1-boss",
      "2-combat", "2-combat", "2-supply", "2-combat", "2-rest", "2-boss",
      "3-combat", "3-combat", "3-supply", "3-combat", "3-rest", "3-boss",
    ]);
    expect(e.kills).toBeGreaterThanOrEqual(80);
  });

  it("休整房间回复 35 生命，层末过渡后进入下一层", () => {
    const e = quietRun();
    e.player.hp = 40;
    e.roomIndex = 3;
    beginRoom(e, "rest", 4);
    expect(e.player.hp).toBe(75);
    expect(e.roomPhase).toBe("cleared");
    expect(e.doors.map((d) => d.type)).toEqual(["boss"]);
  });

  it("补给房间：两把带稀有度与词缀的免费武器，副手空位时拾取第二把", () => {
    const e = quietRun();
    beginRoom(e, "supply", 1);
    expect(e.pedestals.length).toBe(2);
    expect(e.pedestals.map((p) => p.weapon)).toEqual(["scatter_shotgun", "rail_sniper"]);
    for (const p of e.pedestals) {
      expect(p.price).toBe(0);
      expect(p.kind).toBe("weapon");
      expect(p.affixes.length).toBe(RARITY_META[p.rarity].affixCount);
    }
    e.update(TICK, IDLE_STEP);
    e.player.x = e.pedestals[0].x;
    e.player.z = e.pedestals[0].z;
    e.update(TICK, IDLE_STEP);
    expect(e.interactPrompt).toContain("拾取");
    expect(e.tryInteract()).toBe(true);
    expect(e.weapons[1]?.id).toBe("scatter_shotgun");
    expect(e.activeSlot).toBe(1);
    expect(e.pedestals[0].taken).toBe(true);
  });

  it("商店：用合金购买修复 / 芯片 / 武器，合金不足时拒绝", () => {
    const e = quietRun();
    e.floor = 2;
    beginRoom(e, "shop", 1);
    expect(e.pedestals.map((p) => p.kind)).toEqual(["weapon", "chip", "heal"]);
    expect(e.pedestals[0].price).toBe(RULES.shopWeaponPrice + 10);
    expect(e.pedestals[1].price).toBe(RULES.shopChipPrice + 5);
    expect(e.pedestals[2].price).toBe(RULES.shopHealPrice);
    const [wPed, cPed, hPed] = e.pedestals;
    expect(wPed.affixes.length).toBe(RARITY_META[wPed.rarity].affixCount);
    expect(cPed.chip).toBeDefined();

    // 合金不足
    e.credits = 0;
    e.player.hp = 50;
    e.player.x = hPed.x;
    e.player.z = hPed.z;
    e.update(TICK, IDLE_STEP);
    expect(e.tryInteract()).toBe(false);
    expect(e.events.some((ev) => ev.type === "deny")).toBe(true);
    expect(hPed.taken).toBe(false);

    // 足够合金：依次买修复、芯片、武器
    e.credits = 500;
    e.player.hp = 50;
    expect(e.tryInteract()).toBe(true);
    expect(e.player.hp).toBe(50 + RULES.shopHealAmount);
    expect(e.credits).toBe(500 - RULES.shopHealPrice);

    e.player.x = cPed.x;
    e.player.z = cPed.z;
    e.update(TICK, IDLE_STEP);
    expect(e.tryInteract()).toBe(true);
    expect(e.chips).toEqual([cPed.chip]);
    expect(e.credits).toBe(500 - RULES.shopHealPrice - cPed.price);

    e.player.x = wPed.x;
    e.player.z = wPed.z;
    e.update(TICK, IDLE_STEP);
    expect(e.tryInteract()).toBe(true);
    if (wPed.weapon === "pulse_rifle") {
      // 与当前武器同款：原地升级稀有度与词缀
      expect(e.weapons[0].rarity).toBe(wPed.rarity);
      expect(e.weapons[0].affixes).toEqual(wPed.affixes);
    } else {
      expect(e.weapons[1]?.id).toBe(wPed.weapon);
      expect(e.weapons[1]?.rarity).toBe(wPed.rarity);
      expect(e.weapons[1]?.affixes).toEqual(wPed.affixes);
    }
    expect(e.credits).toBe(500 - RULES.shopHealPrice - cPed.price - wPed.price);
    expect(e.events.some((ev) => ev.type === "buy" && ev.kind === "weapon")).toBe(true);
  });

  it("事件房间：打开事件、模拟冻结、四种事件的选项效果", () => {
    const resolve = (id: EventId, option: number, mutate?: (e: GameEngine) => void) => {
      const e = quietRun();
      beginRoom(e, "event", 2);
      expect(e.awaitingEvent).toBe(true);
      expect(e.roomPhase).toBe("event");
      // 冻结：update 不推进时间
      const t0 = e.time;
      e.update(TICK, step({ moveZ: 1 }));
      expect(e.time).toBe(t0);
      e.eventId = id;
      mutate?.(e);
      expect(e.chooseEventOption(option)).toBe(true);
      expect(e.awaitingEvent).toBe(false);
      expect(e.roomPhase).toBe("cleared");
      expect(e.doors.length).toBe(2);
      return e;
    };
    // gambler：献血 25 换芯片
    const g = resolve("gambler", 0);
    expect(g.player.hp).toBe(75);
    expect(g.chips.length).toBe(1);
    // recycler：重铸 → 至少稀有
    const r = resolve("recycler", 0);
    expect(["rare", "epic", "legendary"]).toContain(r.weapon.rarity);
    expect(r.weapon.affixes.length).toBe(RARITY_META[r.weapon.rarity].affixCount);
    // recycler：拆解 +45 合金
    const r2 = resolve("recycler", 1);
    expect(r2.credits).toBe(45);
    // medbay：修复 30 / 最大生命 +10
    const m = resolve("medbay", 0, (e) => (e.player.hp = 50));
    expect(m.player.hp).toBe(80);
    const m2 = resolve("medbay", 1, (e) => (e.player.hp = 50));
    expect(m2.maxHp).toBe(110);
    expect(m2.player.hp).toBe(60);
    // rift_bet：接受增幅 → 芯片 + 下一间敌人生命 +25%
    const rb = resolve("rift_bet", 0);
    expect(rb.chips.length).toBe(1);
    beginRoom(rb, "combat", 2);
    const en = rb.debugSpawn("striker", 0, 3);
    expect(en.maxHp).toBeCloseTo(70 * 1.25, 5);
    // rift_bet：领取 70 合金
    expect(resolve("rift_bet", 1).credits).toBe(70);
    // 非法选项
    const bad = quietRun();
    beginRoom(bad, "event", 2);
    bad.eventId = "gambler";
    expect(bad.chooseEventOption(2)).toBe(false);
  });

  it("生命归零判定失败，广告复活：50% 生命、清除弹幕、重创敌人、每局一次", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const near = place(e, "striker", 0, 3);
    e.projectiles.push({ id: 1, x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, dmg: 5, life: 3, homing: false, turnRate: 0, radius: 0.1, color: 0xffffff });
    e.damagePlayer(150, 0, -5);
    expect(e.status).toBe("over");
    expect(e.result).toBe("defeat");
    e.events.length = 0;
    expect(e.revive()).toBe(true);
    expect(e.status).toBe("running");
    expect(e.result).toBe(null);
    expect(e.player.hp).toBe(Math.ceil(e.maxHp * RULES.reviveHpRatio));
    expect(e.player.invuln).toBe(RULES.reviveInvuln);
    expect(e.revived).toBe(true);
    expect(e.projectiles.length).toBe(0);
    expect(near.dead || near.hp <= 70 - RULES.reviveShockDamage).toBe(true);
    expect(e.events.some((ev) => ev.type === "revive")).toBe(true);
    expect(e.revive()).toBe(false); // 每局一次
  });
});

describe("难度 / 元进度", () => {
  it("难度倍率作用于敌人生命 / 伤害 / 得分", () => {
    const e = new GameEngine(5);
    e.startRun("pulse_rifle", { seed: 5, difficulty: 2, floorTotal: 1 });
    e.roomPhase = "cleared";
    e.doors = [];
    expect(e.difficulty).toBe(2);
    const en = e.debugSpawn("striker", 0, 3);
    expect(en.maxHp).toBeCloseTo(70 * DIFFICULTIES[1].hp, 5);
    e.debugKillAll();
    expect(e.score).toBe(Math.round(ENEMIES.striker.score * DIFFICULTIES[1].score));
  });

  it("元进度升级：生命 / 火力 / 回收协议 + 额外最大生命", () => {
    const e = new GameEngine(5);
    e.startRun("pulse_rifle", { seed: 5, difficulty: 1, floorTotal: 1, meta: { vitality: 2, firepower: 2, salvage: 2 } });
    expect(e.maxHp).toBe(120);
    expect(e.player.hp).toBe(120);
    expect(e.credits).toBe(30);
    expect(e.stats().damage).toBeCloseTo(24 * 1.1, 6);
  });

  it("meta 工具：合并清洗、升级费用、核心奖励", () => {
    const m = mergeMeta({ cores: 120, wins: 2, maxDifficulty: 9, upgrades: { vitality: 5, firepower: -1, salvage: "x" } });
    expect(m).toEqual({ cores: 120, wins: 2, maxDifficulty: 3, upgrades: { vitality: 3, firepower: 0, salvage: 0 } });
    expect(metaUpgradeCost("vitality", 0)).toBe(30);
    expect(metaUpgradeCost("vitality", 3)).toBe(null);
    expect(runCoreReward(3, 15, 100, true)).toBe(45 + 45 + 80 + 60);
    expect(runCoreReward(1, 2, 10, false)).toBe(15 + 6 + 8);
    for (const u of META_UPGRADES) expect(u.costs.length).toBe(3);
  });

  it("配置完整性：楼层 / 事件 / 词缀 / 芯片 / 武器 / 敌人", () => {
    for (const id of CHIP_ORDER) expect(CHIPS[id].id).toBe(id);
    expect(new Set(CHIP_ORDER).size).toBe(12);
    for (const id of EVENT_ORDER) expect(EVENTS[id].id).toBe(id);
    expect(EVENTS[EVENT_ORDER[0]].options.length).toBe(2);
    for (const a of AFFIX_ORDER) expect(AFFIXES[a].id).toBe(a);
    for (const w of ["pulse_rifle", "scatter_shotgun", "rail_sniper"] as const) expect(WEAPONS[w].id).toBe(w);
    for (const t of ["striker", "gunner", "bulwark", "wisp", "crawler", "sentinel", "reaper", "core"] as const) expect(ENEMIES[t].type).toBe(t);
    expect(ENEMIES.sentinel.boss && ENEMIES.reaper.boss && ENEMIES.core.boss).toBe(true);
    expect(floorDef(2).boss).toBe("reaper");
    expect(FLOORS.length).toBe(3);
    expect(EVENT_ORDER.length).toBe(4);
  });
});

describe("相机视图（FPS / TPS）", () => {
  it("FPS 眼高与开镜 FOV（三把武器各自不同）", () => {
    const e = quietRun();
    e.player.x = 0;
    e.player.z = 5;
    const hip = computeView(e, e.colliders);
    expect(hip.y).toBeCloseTo(PLAYER.eye, 5);
    expect(hip.fov).toBe(WEAPONS.pulse_rifle.hipFov);
    e.ads = true;
    expect(computeView(e, e.colliders).fov).toBe(WEAPONS.pulse_rifle.adsFov);
    e.ads = false;
    e.weapons[0] = mkWeapon("rail_sniper");
    e.ads = true;
    expect(computeView(e, e.colliders).fov).toBe(WEAPONS.rail_sniper.adsFov);
  });

  it("TPS 越肩机位被身后的墙拉近（不穿墙）", () => {
    const e = quietRun();
    e.cameraMode = "tps";
    e.player.x = 0;
    e.player.z = 11;
    e.player.yaw = 0;
    const view = computeView(e, e.colliders);
    expect(view.tpsDist).toBeLessThan(3.4);
    expect(view.z).toBeLessThan(12);
    expect(view.z).toBeGreaterThan(e.player.z);
  });
});
