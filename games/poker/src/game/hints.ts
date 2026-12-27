/** 提示：从手牌里找出所有能出的牌，按“先普通牌型、后炸弹；先小后大；尽量不拆牌”排好序，供提示循环切换。 */
import type { Card } from "./cards";
import type { Combo, ComboType } from "./combos";
import { beats, enumerateCombos, rankCounts, splitPenalty } from "./combos";

/** 先手时的推荐顺序：长牌型优先，单张靠后，炸弹/王炸最后。 */
const LEAD_PRIORITY: Record<ComboType, number> = {
  straight: 0,
  pairStraight: 0,
  plane: 0,
  plane1: 0,
  plane2: 0,
  triple2: 1,
  triple1: 1.2,
  triple: 2,
  pair: 3,
  four2: 3.5,
  four2pair: 3.5,
  single: 4,
  bomb: 9,
  rocket: 10,
};

function leadKey(combo: Combo, counts: Map<number, number>): number {
  return (LEAD_PRIORITY[combo.type] ?? 5) * 10000 + combo.rank * 2 - combo.length * 2 + splitPenalty(combo, counts);
}

function followKey(combo: Combo, counts: Map<number, number>): number {
  const bombTier = combo.type === "bomb" ? 1 : combo.type === "rocket" ? 2 : 0;
  return bombTier * 100000 + splitPenalty(combo, counts) + combo.rank * 4 + combo.length;
}

/** 每种牌型最多保留几条候选，避免一手牌提示出几十个选项 */
const HINT_CAP: Record<ComboType, number> = {
  single: 6,
  pair: 4,
  triple: 3,
  triple1: 2,
  triple2: 2,
  straight: 3,
  pairStraight: 3,
  plane: 2,
  plane1: 2,
  plane2: 2,
  four2: 2,
  four2pair: 2,
  bomb: 2,
  rocket: 1,
};

function capByType(sorted: Combo[]): Combo[] {
  const seen = new Map<ComboType, number>();
  return sorted.filter((combo) => {
    const count = (seen.get(combo.type) ?? 0) + 1;
    seen.set(combo.type, count);
    return count <= (HINT_CAP[combo.type] ?? 2);
  });
}

/** 所有能压过 lastCombo 的牌型（按类型截断）；先手（lastCombo 为 null）时返回所有合法牌型。 */
export function hintsFor(hand: Card[], lastCombo: Combo | null): Combo[] {
  const counts = rankCounts(hand);
  const all = enumerateCombos(hand);
  const sorted = lastCombo
    ? all.filter((combo) => beats(combo, lastCombo)).sort((a, b) => followKey(a, counts) - followKey(b, counts))
    : all.sort((a, b) => leadKey(a, counts) - leadKey(b, counts));
  return capByType(sorted);
}
