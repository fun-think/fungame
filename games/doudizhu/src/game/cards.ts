/** 扑克牌基础：花色、点数、牌堆、洗牌与随机数。斗地主使用一副 54 张牌（含大小王）。 */

export type Suit = "spade" | "heart" | "club" | "diamond" | "joker";

/** 3..10 为本身，J=11、Q=12、K=13、A=14、2=15、小王=16、大王=17 */
export type Rank = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17;

export interface Card {
  /** 唯一编号，如 "S3"、"H10"、"DQ"、"BJ" */
  id: string;
  rank: Rank;
  suit: Suit;
}

export const SMALL_JOKER: Rank = 16;
export const BIG_JOKER: Rank = 17;
export const RANK_TWO: Rank = 15;
export const RANK_ACE: Rank = 14;

export const NORMAL_SUITS: Suit[] = ["spade", "heart", "club", "diamond"];

export const SUIT_SYMBOL: Record<Suit, string> = {
  spade: "♠",
  heart: "♥",
  club: "♣",
  diamond: "♦",
  joker: "",
};

const SUIT_CODE: Record<Suit, string> = {
  spade: "S",
  heart: "H",
  club: "C",
  diamond: "D",
  joker: "J",
};

const SUIT_ORDER: Record<Suit, number> = {
  spade: 0,
  heart: 1,
  club: 2,
  diamond: 3,
  joker: 4,
};

export const RANK_LABEL: Record<Rank, string> = {
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
  15: "2",
  16: "SJ",
  17: "BJ",
};

export function isJokerRank(rank: Rank): boolean {
  return rank >= SMALL_JOKER;
}

export function isRedSuit(suit: Suit): boolean {
  return suit === "heart" || suit === "diamond";
}

/** 整副 54 张牌（点数、花色升序） */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (let r = 3 as Rank; r <= 15; r = (r + 1) as Rank) {
    for (const suit of NORMAL_SUITS) {
      deck.push({ id: `${SUIT_CODE[suit]}${RANK_LABEL[r]}`, rank: r, suit });
    }
  }
  deck.push({ id: "JOKER_S", rank: SMALL_JOKER, suit: "joker" });
  deck.push({ id: "JOKER_B", rank: BIG_JOKER, suit: "joker" });
  return deck;
}

/** 大牌在前；同点数按 黑桃 > 红桃 > 梅花 > 方块 排列 */
export function compareCardsDesc(a: Card, b: Card): number {
  if (a.rank !== b.rank) return b.rank - a.rank;
  return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
}

export function sortDesc(cards: readonly Card[]): Card[] {
  return [...cards].sort(compareCardsDesc);
}

export function sortAsc(cards: readonly Card[]): Card[] {
  return [...cards].sort((a, b) => -compareCardsDesc(a, b));
}

export function cardName(card: Card): string {
  if (card.suit === "joker") return RANK_LABEL[card.rank];
  return `${SUIT_SYMBOL[card.suit]}${RANK_LABEL[card.rank]}`;
}

export function cardsName(cards: readonly Card[]): string {
  return sortDesc(cards).map(cardName).join(" ");
}

export function removeCards(hand: readonly Card[], cards: readonly Card[]): Card[] {
  const ids = new Set(cards.map((c) => c.id));
  return hand.filter((c) => !ids.has(c.id));
}

export function hasCards(hand: readonly Card[], cards: readonly Card[]): boolean {
  const ids = new Set(hand.map((c) => c.id));
  return cards.every((c) => ids.has(c.id));
}

export type Rng = () => number;

/** mulberry32：小巧可复现的伪随机数发生器，返回 [0, 1) */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/** Fisher–Yates 洗牌（返回新数组） */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 手牌按点数计数：返回 Map<点数, 张数> */
export function countByRank(cards: readonly Card[]): Map<Rank, number> {
  const map = new Map<Rank, number>();
  for (const card of cards) map.set(card.rank, (map.get(card.rank) ?? 0) + 1);
  return map;
}

/** 把点数转为分解器使用的下标：3→0 … 大王→14 */
export function rankIndex(rank: Rank): number {
  return rank - 3;
}

export function indexRank(index: number): Rank {
  return (index + 3) as Rank;
}

/** 54 张牌的完整点数分布（按下标），用于记牌 */
export function fullDeckCounts(): number[] {
  const counts = new Array<number>(15).fill(0);
  for (let i = 0; i < 12; i++) counts[i] = 4; // 3..A
  counts[12] = 4; // 2
  counts[13] = 1; // 小王
  counts[14] = 1; // 大王
  return counts;
}
