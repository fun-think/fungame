/** 元进度：核心（cores）货币、永久升级、已解锁难度、通关次数。localStorage + 宿主云存档（桥接）。 */
import { META_UPGRADES, type MetaUpgradeId } from "./config";

export interface MetaState {
  cores: number;
  wins: number;
  /** 已解锁的最高难度（1..3） */
  maxDifficulty: number;
  upgrades: Record<MetaUpgradeId, number>;
}

const KEY = "rift.meta.v1";

export const DEFAULT_META: MetaState = {
  cores: 0,
  wins: 0,
  maxDifficulty: 1,
  upgrades: { vitality: 0, firepower: 0, salvage: 0 },
};

function clampUpgrade(id: MetaUpgradeId, v: unknown): number {
  const max = META_UPGRADES.find((u) => u.id === id)?.costs.length ?? 0;
  const n = typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : 0;
  return Math.max(0, Math.min(max, n));
}

/** 清洗任意来源（localStorage / 宿主存档）的元进度数据。 */
export function mergeMeta(raw: unknown): MetaState {
  const base: MetaState = { ...DEFAULT_META, upgrades: { ...DEFAULT_META.upgrades } };
  if (!raw || typeof raw !== "object") return base;
  const d = raw as Partial<MetaState> & { upgrades?: Partial<Record<MetaUpgradeId, unknown>> };
  return {
    cores: typeof d.cores === "number" && Number.isFinite(d.cores) ? Math.max(0, Math.floor(d.cores)) : 0,
    wins: typeof d.wins === "number" && Number.isFinite(d.wins) ? Math.max(0, Math.floor(d.wins)) : 0,
    maxDifficulty: typeof d.maxDifficulty === "number" && Number.isFinite(d.maxDifficulty) ? Math.max(1, Math.min(3, Math.floor(d.maxDifficulty))) : 1,
    upgrades: {
      vitality: clampUpgrade("vitality", d.upgrades?.vitality),
      firepower: clampUpgrade("firepower", d.upgrades?.firepower),
      salvage: clampUpgrade("salvage", d.upgrades?.salvage),
    },
  };
}

export function loadMeta(): MetaState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return mergeMeta(null);
    return mergeMeta(JSON.parse(raw));
  } catch {
    return mergeMeta(null);
  }
}

export function saveMeta(m: MetaState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* storage unavailable */
  }
}

/** 升到下一级所需核心（已满级返回 null）。 */
export function metaUpgradeCost(id: MetaUpgradeId, level: number): number | null {
  const def = META_UPGRADES.find((u) => u.id === id);
  if (!def || level >= def.costs.length) return null;
  return def.costs[Math.max(0, level)];
}

/** 单局结算获得的核心数。 */
export function runCoreReward(floor: number, roomsCleared: number, kills: number, victory: boolean): number {
  return Math.max(0, floor * 15 + roomsCleared * 3 + Math.floor(kills * 0.8) + (victory ? 60 : 0));
}
