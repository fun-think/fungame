/** 54 张牌、点数与纹理命名。 */

export type Suit = "S" | "H" | "C" | "D";

export interface Card {
  /** 唯一 id，例如 "3S" / "10H" / "joker_big" */
  id: string;
  /** 3..15（15 代表 2）、16 小王、17 大王 */
  rank: number;
  suit: Suit | "J";
  /** 显示用点数：3..10 / J / Q / K / A / 2 */
  label: string;
  /** 贴图文件名（assets/cards/ 下） */
  texture: string;
}

export const RANK_LABEL: Record<number, string> = {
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
  16: "小王",
  17: "大王",
};

export const SUIT_ORDER: Suit[] = ["S", "H", "C", "D"];

/** 3..14 可以连成顺子；2 与大小王不参与顺子/连对/飞机。 */
export const MAX_CHAIN_RANK = 14;

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUIT_ORDER) {
    for (let rank = 3; rank <= 15; rank += 1) {
      const label = RANK_LABEL[rank];
      deck.push({ id: `${label}${suit}`, rank, suit, label, texture: `${label}${suit}.png` });
    }
  }
  deck.push({ id: "joker_small", rank: 16, suit: "J", label: "小王", texture: "joker_small.png" });
  deck.push({ id: "joker_big", rank: 17, suit: "J", label: "大王", texture: "joker_big.png" });
  return deck;
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 手牌排序：点数升序，同点数按花色。 */
export function sortHand(cards: Card[]): Card[] {
  return cards.slice().sort((a, b) => a.rank - b.rank || a.suit.localeCompare(b.suit));
}

export function cardName(card: Card): string {
  return card.suit === "J" ? card.label : `${card.label}${card.suit === "S" ? "♠" : card.suit === "H" ? "♥" : card.suit === "C" ? "♣" : "♦"}`;
}
