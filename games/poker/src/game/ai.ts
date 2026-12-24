/** 简单但能打的机器人：优先走长牌型、跟牌取最小可压、必要时才拆炸弹。 */
import type { Card } from "./cards";
import type { Combo, ComboType } from "./combos";
import { beats, enumerateCombos } from "./combos";

export interface AiContext {
  seat: number;
  hand: Card[];
  landlordSeat: number;
  opponentSizes: number[];
  lastPlayer: number | null;
  lastCombo: Combo | null;
  random?: () => number;
}

/** 先手权重：越小越先出。长牌型优先倒牌，炸弹出最后。 */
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

function partialUseOfBomb(combo: Combo, hand: Card[]): boolean {
  if (combo.type === "bomb" || combo.type === "rocket") return false;
  const counts = new Map<number, number>();
  for (const card of hand) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  const used = new Map<number, number>();
  for (const card of combo.cards) used.set(card.rank, (used.get(card.rank) ?? 0) + 1);
  for (const [rank, n] of used) {
    if ((counts.get(rank) ?? 0) === 4 && n < 4) return true;
  }
  return false;
}

function leadScore(combo: Combo, hand: Card[]): number {
  const priority = LEAD_PRIORITY[combo.type] ?? 5;
  const bombPenalty = partialUseOfBomb(combo, hand) ? 6 : 0;
  return priority * 1000 + bombPenalty * 100 + combo.rank * 2 - combo.length;
}

function followScore(combo: Combo, hand: Card[]): number {
  const bombPenalty = combo.type === "bomb" || combo.type === "rocket" ? 1 : 0;
  const splitPenalty = partialUseOfBomb(combo, hand) ? 1 : 0;
  return bombPenalty * 5000 + splitPenalty * 900 + combo.rank * 4 + combo.length;
}

export function chooseMove(ctx: AiContext): Combo | null {
  const random = ctx.random ?? Math.random;
  const candidates = enumerateCombos(ctx.hand).filter((c) => beats(c, ctx.lastCombo));
  if (candidates.length === 0) return null;

  const finishing = candidates.filter((c) => c.cards.length === ctx.hand.length);
  if (finishing.length > 0) {
    finishing.sort((a, b) => followScore(a, ctx.hand) - followScore(b, ctx.hand));
    return finishing[0];
  }

  const isLandlord = ctx.seat === ctx.landlordSeat;
  const teammate = ctx.lastPlayer !== null && !isLandlord && ctx.lastPlayer !== ctx.landlordSeat;
  const minOpponent = Math.min(...ctx.opponentSizes);

  // 队友（另一个农民）刚出的牌，一般不压；除非自己快走完
  if (ctx.lastCombo && teammate && ctx.hand.length > 3) return null;

  if (!ctx.lastCombo) {
    const nonBomb = candidates.filter((c) => c.type !== "bomb" && c.type !== "rocket");
    const pool = nonBomb.length > 0 ? nonBomb : candidates;
    pool.sort((a, b) => leadScore(a, ctx.hand) - leadScore(b, ctx.hand));
    // 手里只剩炸弹时忍一手是没意义的，直接出最小的
    return pool[0];
  }

  const nonBomb = candidates.filter((c) => c.type !== "bomb" && c.type !== "rocket");
  if (nonBomb.length > 0) {
    nonBomb.sort((a, b) => followScore(a, ctx.hand) - followScore(b, ctx.hand));
    const pick = nonBomb[0];
    // 手里牌还多、又只是小牌去压大牌，留着（例如对方出 A，我只有 2 能压）
    if (pick.rank >= 15 && ctx.hand.length > ctx.opponentSizes[0] && random() < 0.35) return null;
    return pick;
  }

  // 只剩炸弹：对手快走完才炸，否则大概率过牌
  const shouldBomb = minOpponent <= 2 || ctx.hand.length <= 6;
  if (shouldBomb) {
    candidates.sort((a, b) => followScore(a, ctx.hand) - followScore(b, ctx.hand));
    return candidates[0];
  }
  return random() < 0.15 ? candidates[0] : null;
}

/** 叫分：按大牌数量与牌型质量给 0..3；压不过当前最高分时只能不叫。 */
export function chooseBid(hand: Card[], random: () => number = Math.random, minBid = 0): number {
  const counts = new Map<number, number>();
  for (const card of hand) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);

  let score = 0;
  if (counts.get(17)) score += 3;
  if (counts.get(16)) score += 2;
  for (const [rank, n] of counts) {
    if (n === 4) score += 3;
    if (rank === 15) score += n; // 2 越多越强
    if (rank === 14) score += n * 0.5;
  }

  let wanted = 0;
  if (score >= 6) wanted = 3;
  else if (score >= 4) wanted = random() < 0.75 ? 2 : 1;
  else if (score >= 2) wanted = random() < 0.6 ? 1 : 0;

  return wanted > minBid ? wanted : 0;
}
