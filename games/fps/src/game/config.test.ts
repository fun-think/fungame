import { describe, expect, it } from "vitest";
import { BOSS_CONFIGS, ENEMY_CONFIGS } from "./config/enemies";
import { WAVE_FLOW } from "./config/gameplay";
import {
  WAVES,
  buildWaveQueue,
  waveInitialBatch,
  waveMaxAlive,
  waveSpawnInterval,
} from "./config/waves";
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

  it("defines recoil ramp and FOV kick tuning for every weapon", () => {
    for (const weapon of Object.values(WEAPONS)) {
      expect(weapon.recoilPitchDeg).toBeGreaterThan(0);
      expect(weapon.recoilRamp).toBeGreaterThanOrEqual(1);
      expect(weapon.fovKickDeg).toBeGreaterThan(0);
      expect(weapon.viewKick).toBeGreaterThan(0);
    }
    expect(WEAPONS.rifle.recoilRamp).toBeGreaterThan(WEAPONS.pistol.recoilRamp);
  });

  it("uses valid enemy ids in every wave", () => {
    for (const wave of WAVES) {
      for (const group of wave.enemies) {
        expect(Object.prototype.hasOwnProperty.call(ENEMY_CONFIGS, group.kind)).toBe(true);
        expect(group.count).toBeGreaterThan(0);
      }
    }
  });

  it("ramps wave pacing with difficulty", () => {
    // 开场只出少量敌人：第 1 波 2 个，之后逐波增多但不超过开场上限
    expect(waveInitialBatch(1)).toBe(2);
    expect(waveInitialBatch(1)).toBeLessThan(WAVE_FLOW.maxWaveEnemies);
    for (let wave = 2; wave <= WAVES.length; wave++) {
      expect(waveInitialBatch(wave)).toBeGreaterThanOrEqual(waveInitialBatch(wave - 1));
      expect(waveInitialBatch(wave)).toBeLessThanOrEqual(WAVE_FLOW.maxInitialBatch);
    }
    expect(waveInitialBatch(9)).toBeGreaterThan(waveInitialBatch(1));
    // 后续出怪间隔逐波缩短，后期不低于下限
    expect(waveSpawnInterval(1)).toBeGreaterThan(waveSpawnInterval(5));
    expect(waveSpawnInterval(5)).toBeGreaterThan(waveSpawnInterval(9));
    expect(waveSpawnInterval(9)).toBeGreaterThanOrEqual(WAVE_FLOW.minSpawnInterval);
    // 同时存活上限逐波提高，不超过全局上限
    expect(waveMaxAlive(1)).toBeLessThan(waveMaxAlive(9));
    for (let wave = 2; wave <= WAVES.length; wave++) {
      expect(waveMaxAlive(wave)).toBeGreaterThanOrEqual(waveMaxAlive(wave - 1));
      expect(waveMaxAlive(wave)).toBeLessThanOrEqual(WAVE_FLOW.maxWaveEnemies);
    }
  });

  it("builds each wave queue from basic enemies to advanced ones", () => {
    const rank = { grunt: 0, runner: 1, marksman: 2 } as const;
    for (let wave = 1; wave <= WAVES.length; wave++) {
      const queue = buildWaveQueue(wave, () => 0.5);
      const expected = WAVES[wave - 1].enemies.flatMap((group) =>
        Array.from({ length: group.count }, () => group.kind),
      );
      expect(queue).toHaveLength(expected.length);
      for (const kind of Object.keys(rank) as Array<keyof typeof rank>) {
        expect(queue.filter((k) => k === kind)).toHaveLength(
          expected.filter((k) => k === kind).length,
        );
      }
      for (let i = 1; i < queue.length; i++) {
        expect(rank[queue[i]]).toBeGreaterThanOrEqual(rank[queue[i - 1]]);
      }
    }
  });
});
