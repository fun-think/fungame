import { describe, expect, it } from "vitest";
import { BOSS_CONFIGS, ENEMY_CONFIGS } from "./config/enemies";
import { WAVES } from "./config/waves";
import { WEAPONS } from "./config/weapons";

describe("game configuration", () => {
  it("contains three distinct weapons", () => {
    expect(WEAPONS.pistol.magazineSize).toBe(12);
    expect(WEAPONS.rifle.magazineSize).toBe(30);
    expect(WEAPONS.shotgun.pellets).toBe(8);
    expect(WEAPONS.pistol.reserveMax).toBeNull();
    expect(WEAPONS.shotgun.reserveMax).toBe(48);
  });

  it("contains the three enemy archetypes", () => {
    expect(ENEMY_CONFIGS.grunt.maxHealth).toBe(100);
    expect(ENEMY_CONFIGS.runner.maxHealth).toBe(60);
    expect(ENEMY_CONFIGS.marksman.maxHealth).toBe(80);
    expect(ENEMY_CONFIGS.marksman.attackKind).toBe("ranged");
  });

  it("contains ten waves with bosses in the right slots", () => {
    expect(WAVES).toHaveLength(10);
    expect(WAVES[4].boss).toBe("foreman");
    expect(WAVES[9].boss).toBe("warden");
    expect(WAVES[9].enemies).toHaveLength(0);
    expect(BOSS_CONFIGS.foreman.maxHealth).toBe(900);
    expect(BOSS_CONFIGS.warden.maxHealth).toBe(2600);
  });

  it("uses valid enemy ids in every wave", () => {
    for (const wave of WAVES) {
      for (const group of wave.enemies) {
        expect(Object.prototype.hasOwnProperty.call(ENEMY_CONFIGS, group.kind)).toBe(true);
        expect(group.count).toBeGreaterThan(0);
      }
    }
  });
});
