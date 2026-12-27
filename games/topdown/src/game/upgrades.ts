import {
  MAX_WEAPON_SLOTS,
  PASSIVES,
  WEAPONS,
  type PassiveKind,
  type WeaponKind,
  type WeaponStats,
} from "./config";
import type { Rng } from "./rng";

export interface UpgradeOffer {
  id: string;
  kind: "weapon" | "passive" | "bonus";
  name: string;
  icon: string;
  color: string;
  desc: string;
  /** level this offer would bring the item to (0 = brand new is reported as 1) */
  level: number;
  maxLevel: number;
  tag: string;
  rarity: 1 | 2 | 3;
}

export type WeaponLevels = Partial<Record<WeaponKind, number>>;
export type PassiveLevels = Partial<Record<PassiveKind, number>>;

export function weaponSummary(stats: WeaponStats, kind: WeaponKind): string {
  switch (kind) {
    case "blades":
      return `刀刃 ${stats.count} 把 · 单次 ${stats.dmg} 伤害 · 半径 ${stats.radius.toFixed(1)}m`;
    case "bolts":
      return `齐射 ${stats.count} 发 · 单发 ${stats.dmg} 伤害 · 穿透 ${stats.pierce}`;
    case "nova":
      return `每 ${stats.cd.toFixed(1)}s 爆发 · ${stats.dmg} 伤害 · 半径 ${stats.radius.toFixed(1)}m`;
    case "chain":
      return `每 ${stats.cd.toFixed(1)}s · ${stats.dmg} 伤害 · 跳跃 ${stats.jumps} 次`;
  }
}

function weaponOffer(kind: WeaponKind, next: number): UpgradeOffer {
  const def = WEAPONS[kind];
  const stats = def.levels[next - 1];
  const isNew = next === 1;
  const evolved = next >= def.maxLevel && !!def.evolve;
  const name = evolved && def.evolve ? def.evolve.name : def.name;
  const color = evolved ? def.colors.evolved : def.color;
  return {
    id: `weapon:${kind}`,
    kind: "weapon",
    name,
    icon: def.icon,
    color,
    desc: evolved && def.evolve ? def.evolve.blurb : isNew ? def.blurb : weaponSummary(stats, kind),
    level: next,
    maxLevel: def.maxLevel,
    tag: evolved ? "超载进化" : isNew ? "新武器" : `升级 · Lv.${next}`,
    rarity: evolved || isNew || next >= 4 ? 3 : 2,
  };
}

function passiveOffer(kind: PassiveKind, next: number): UpgradeOffer {
  const def = PASSIVES[kind];
  const isNew = next === 1;
  return {
    id: `passive:${kind}`,
    kind: "passive",
    name: def.name,
    icon: def.icon,
    color: def.color,
    desc: def.describe(next),
    level: next,
    maxLevel: def.maxLevel,
    tag: isNew ? "新模块" : `升级 · Lv.${next}`,
    rarity: next >= 4 ? 3 : 2,
  };
}

function healOffer(index: number): UpgradeOffer {
  return {
    id: `bonus:heal${index}`,
    kind: "bonus",
    name: "应急修复",
    icon: "✚",
    color: "#8affc1",
    desc: "立即回复 40% 生命上限。",
    level: 1,
    maxLevel: 1,
    tag: "补给",
    rarity: 1,
  };
}

/** Weighted sample without replacement; always returns 3 cards. */
export function rollOffers(
  weapons: WeaponLevels,
  passives: PassiveLevels,
  ownedWeapons: number,
  rng: Rng,
): UpgradeOffer[] {
  const pool: { offer: UpgradeOffer; weight: number }[] = [];

  for (const kind of Object.keys(WEAPONS) as WeaponKind[]) {
    const level = weapons[kind] ?? 0;
    const def = WEAPONS[kind];
    if (level >= def.maxLevel) continue;
    const isNew = level === 0;
    if (isNew && ownedWeapons >= MAX_WEAPON_SLOTS) continue;
    // 超载进化：满级（还差一级到进化级）且对应被动达标才会出现
    const isEvolveStep = level + 1 >= def.maxLevel;
    if (isEvolveStep) {
      const evo = def.evolve;
      if (!evo) continue;
      const passiveLevel = passives[evo.passive] ?? 0;
      if (passiveLevel < evo.need) continue;
      pool.push({ offer: weaponOffer(kind, level + 1), weight: 30 });
      continue;
    }
    pool.push({
      offer: weaponOffer(kind, level + 1),
      weight: isNew ? 11 : 15,
    });
  }

  // 哪件满级武器在等的进化被动，给它们略微加权，帮助玩家凑成组合
  const wantedPassives = new Set<PassiveKind>();
  for (const kind of Object.keys(WEAPONS) as WeaponKind[]) {
    const def = WEAPONS[kind];
    if (!def.evolve) continue;
    const level = weapons[kind] ?? 0;
    if (level === def.maxLevel - 1 && (passives[def.evolve.passive] ?? 0) < def.evolve.need) {
      wantedPassives.add(def.evolve.passive);
    }
  }

  for (const kind of Object.keys(PASSIVES) as PassiveKind[]) {
    const level = passives[kind] ?? 0;
    const def = PASSIVES[kind];
    if (level >= def.maxLevel) continue;
    pool.push({
      offer: passiveOffer(kind, level + 1),
      weight: (level === 0 ? 10 : 13) + (wantedPassives.has(kind) ? 7 : 0),
    });
  }

  const picked: UpgradeOffer[] = [];
  while (picked.length < 3 && pool.length > 0) {
    const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = rng.next() * total;
    let idx = 0;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) {
        idx = i;
        break;
      }
    }
    picked.push(pool[idx].offer);
    pool.splice(idx, 1);
  }

  let extra = 0;
  while (picked.length < 3) {
    picked.push(healOffer(extra++));
  }
  return picked;
}
