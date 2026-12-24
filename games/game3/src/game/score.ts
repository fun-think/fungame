export const BASE_PER_GEM = 60;
export const CHAIN_CAP = 8;

/** 连锁倍率：每层 ×1.5，封顶 8。第 1 层（玩家那一步）为 ×1。 */
export function chainMult(chain: number): number {
  return Math.min(CHAIN_CAP, Math.pow(1.5, Math.max(1, chain) - 1));
}

/** 线长加成：3 → 1.0，4 → 1.5，≥5 → 2.5 */
export function lenBonus(length: number): number {
  return length === 3 ? 1.0 : length === 4 ? 1.5 : 2.5;
}

export function lineScore(length: number, chain: number, coef: number): number {
  return Math.round(BASE_PER_GEM * length * chainMult(chain) * lenBonus(length) * coef);
}
