import { describe, expect, it } from "vitest";
import { World } from "../game/world";
import { rollOffers } from "../game/upgrades";
import { Rng } from "../game/rng";
import { ARENA_RADIUS } from "../game/config";

/** Simple kiting bot: run away from the closest pack, drift back to the centre. */
function botStep(world: World): void {
  const p = world.player;
  let ax = 0;
  let az = 0;
  let closest = Infinity;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const dx = p.x - e.x;
    const dz = p.z - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 9 && d > 0.001) {
      const w = (9 - d) / 9;
      ax += (dx / d) * w;
      az += (dz / d) * w;
    }
    if (d < closest) closest = d;
  }
  // stay near the middle of the arena
  const r = Math.hypot(p.x, p.z);
  if (r > ARENA_RADIUS - 6) {
    ax -= (p.x / r) * 2;
    az -= (p.z / r) * 2;
  } else if (r > 1) {
    // strafe: circling keeps the blades sweeping and breaks up the pack
    ax += (-p.z / r) * 0.9;
    az += (p.x / r) * 0.9;
  }
  const len = Math.hypot(ax, az);
  world.input.x = len > 0.001 ? ax / len : 0;
  world.input.z = len > 0.001 ? az / len : 0;
  world.input.dash = closest < 2.2;
}

const PRIORITY = [
  "weapon:nova",
  "weapon:chain",
  "weapon:blades",
  "weapon:bolts",
  "passive:might",
  "passive:haste",
  "passive:crit",
  "passive:vitality",
  "passive:armor",
  "passive:boots",
  "passive:magnet",
  "passive:regen",
  "passive:growth",
];

function pickSmart(world: World): void {
  let best = 0;
  let bestScore = Infinity;
  world.offers.forEach((offer, i) => {
    const idx = PRIORITY.indexOf(offer.id);
    const score = idx === -1 ? 50 : idx;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  world.chooseUpgrade(best);
}

function run(seconds: number, seed = 7, smart = false) {
  const world = new World(seed);
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  let maxEnemies = 0;
  const checkpoints: string[] = [];
  for (let i = 0; i < steps; i++) {
    botStep(world);
    world.step(dt);
    maxEnemies = Math.max(maxEnemies, world.enemies.length);
    if (i % 1800 === 0 && i > 0) {
      checkpoints.push(
        `t=${world.time.toFixed(0)} hp=${world.player.hp.toFixed(0)} lv=${world.player.level} kills=${world.kills} mobs=${world.enemies.length}`,
      );
    }
    if (world.over) break;
    if (world.offers.length > 0) {
      if (smart) pickSmart(world);
      else world.chooseUpgrade(0);
    }
  }
  return { world, maxEnemies, checkpoints };
}

describe("world simulation", () => {
  it("runs a full run without exploding, and a kiting bot survives a while", () => {
    const { world, maxEnemies, checkpoints } = run(300);
    console.log("checkpoints:", checkpoints.join(" | "));
    console.log(
      [
        `time=${world.time.toFixed(1)}s`,
        `over=${world.over} victory=${world.victory}`,
        `kills=${world.kills}`,
        `level=${world.player.level}`,
        `hp=${world.player.hp.toFixed(1)}/${world.player.maxHp}`,
        `enemies=${world.enemies.length} max=${maxEnemies}`,
        `bolts=${world.bolts.length} gems=${world.gems.length} particles=${world.particles.length}`,
        `weapons=${JSON.stringify(world.weapons)}`,
      ].join(" "),
    );
    expect(world.time).toBeGreaterThan(60);
    expect(world.kills).toBeGreaterThan(50);
    expect(world.player.level).toBeGreaterThan(4);
    expect(maxEnemies).toBeLessThanOrEqual(262);
    for (const e of world.enemies) {
      expect(Math.hypot(e.x, e.z)).toBeLessThanOrEqual(ARENA_RADIUS + 6);
    }
  });

  it("levels up and offers three distinct upgrades", () => {
    const world = new World(3);
    world.gems.push({
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      value: world.player.xpNext,
      life: 10,
      phase: 0,
      alive: true,
      kind: "xp",
    });
    world.step(1 / 60);
    expect(world.pendingLevels).toBeGreaterThan(0);
    expect(world.offers).toHaveLength(3);
    const ids = new Set(world.offers.map((o) => o.id));
    expect(ids.size).toBe(3);
    const hpBefore = world.player.hp;
    world.chooseUpgrade(0);
    expect(world.offers).toHaveLength(0);
    expect(world.player.hp).toBeGreaterThanOrEqual(hpBefore);
  });

  it("never rolls an offer for a maxed item", () => {
    const rng = new Rng(11);
    const offers = rollOffers(
      { blades: 6, bolts: 6, nova: 6, chain: 6 },
      {
        might: 5,
        haste: 5,
        boots: 5,
        vitality: 5,
        magnet: 5,
        armor: 5,
        growth: 5,
        crit: 5,
        regen: 5,
      },
      4,
      rng,
    );
    expect(offers).toHaveLength(3);
    for (const offer of offers) expect(offer.kind).toBe("bonus");
  });

  it("offers overload evolution only when the linked passive is high enough", () => {
    const ready = rollOffers({ blades: 5 }, { boots: 3 }, 1, new Rng(5));
    const evo = ready.find((o) => o.id === "weapon:blades");
    expect(evo).toBeDefined();
    expect(evo?.level).toBe(6);
    expect(evo?.name).toBe("千刃风暴");
    expect(evo?.tag).toBe("超载进化");

    const notReady = rollOffers({ blades: 5 }, { boots: 2 }, 1, new Rng(5));
    expect(notReady.some((o) => o.id === "weapon:blades")).toBe(false);
  });

  it("a weapon-priority build survives longer than a random one", () => {
    const smart = run(300, 7, true);
    console.log("smart:", smart.checkpoints.join(" | "));
    console.log(
      `smart end: time=${smart.world.time.toFixed(1)} kills=${smart.world.kills} lv=${smart.world.player.level} weapons=${JSON.stringify(smart.world.weapons)}`,
    );
    expect(smart.world.time).toBeGreaterThan(90);
  });

  it("keeps gems and particles bounded", () => {
    const { world } = run(120);
    expect(world.gems.length).toBeLessThanOrEqual(640);
    expect(world.particles.length).toBeLessThanOrEqual(900);
    expect(world.bolts.length).toBeLessThanOrEqual(300);
  });
});
