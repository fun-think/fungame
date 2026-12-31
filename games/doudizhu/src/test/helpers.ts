/** 测试辅助：把简写（"3 3 3 4 5" 或 "S3 H3 SJ BJ"）解析成牌。 */
import { createDeck, type Card } from "../game/cards.ts";

const deck = createDeck();

/**
 * 解析牌面简写：
 * - 裸点数 "3" "10" "J" "Q" "K" "A" "2"：自动分配尚未使用的花色
 * - 带花色 "S3" / "H10" / "CJ" / "DQ" / "SK" / "SA" / "H2"（"SJ" 是黑桃 J）
 * - 大小王写作 "小王"、"大王"
 */
export function parseCards(spec: string): Card[] {
  const used = new Set<string>();
  const out: Card[] = [];
  const rawTokens = spec.trim().split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (const token of rawTokens) {
    // 连写简写（如 "666"、"33"）展开成单张
    if (/^[3-9JQKA2]{2,4}$/.test(token)) tokens.push(...token.split(""));
    else tokens.push(token);
  }
  for (const token of tokens) {
    if (token === "小王" || token === "大王") {
      const id = token === "小王" ? "JOKER_S" : "JOKER_B";
      if (used.has(id)) throw new Error(`duplicate card ${id}`);
      used.add(id);
      out.push(deck.find((c) => c.id === id)!);
      continue;
    }
    const explicit = /^([SHCD])(10|[3-9JQKA2])$/.exec(token);
    if (explicit) {
      const id = `${explicit[1]}${explicit[2]}`;
      if (used.has(id)) throw new Error(`duplicate card ${id}`);
      used.add(id);
      out.push(deck.find((c) => c.id === id)!);
      continue;
    }
    if (!/^(10|[3-9JQKA2])$/.test(token)) throw new Error(`bad card token: ${token}`);
    const found = deck.find(
      (c) => c.suit !== "joker" && c.id.endsWith(token) && !used.has(c.id) && c.id.slice(0, -token.length).length === 1,
    );
    if (!found) throw new Error(`no free suit for rank ${token}`);
    used.add(found.id);
    out.push(found);
  }
  return out;
}

export const idsOf = (cards: readonly Card[]): string[] => cards.map((c) => c.id);
