/** 记牌器：统计除自己手牌和已经亮出的牌之外，各点数还剩多少张没出现。 */
import type { Card } from "./cards";
import { createDeck } from "./cards";

export interface CounterInput {
  myHand: Card[];
  /** 本局已经打出的所有牌 */
  played: Card[];
  bottom: Card[];
  bottomRevealed: boolean;
  landlord: number | null;
}

/** 记牌器展示顺序：大王、小王、2、A … 3。 */
export const COUNTER_ORDER = [17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3];

export function remainingCounts(input: CounterInput): Map<number, number> {
  const counts = new Map<number, number>();
  for (const card of createDeck()) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);

  const remove = (card: Card): void => {
    counts.set(card.rank, Math.max(0, (counts.get(card.rank) ?? 0) - 1));
  };

  for (const card of input.myHand) remove(card);
  for (const card of input.played) remove(card);
  // 地主不是我时，亮出的底牌已经在别人手上，属于“已出现”的牌
  if (input.landlord !== null && input.landlord !== 0 && input.bottomRevealed) {
    for (const card of input.bottom) remove(card);
  }
  return counts;
}
