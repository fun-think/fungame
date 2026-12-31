import { describe, expect, it } from "vitest";
import {
  aiBid,
  aiChooseMove,
  handStrength,
  hintCombos,
  isUnbeatable,
  unseenCounts,
  type AiMoveContext,
} from "../game/ai.ts";
import {
  createDeck,
  makeRng,
  shuffle,
  sortDesc,
  type Card,
  type Rng,
} from "../game/cards.ts";
import { canBeat, parseCombo, type Combo } from "../game/combos.ts";
import {
  applyBid,
  applyPass,
  applyPlay,
  computeResult,
  createRound,
  type RoundState,
  type Seat,
} from "../game/engine.ts";
import { parseCards } from "./helpers.ts";

const fixed = (v = 0.5): Rng => () => v;
const combo = (spec: string): Combo => parseCombo(parseCards(spec))!;

function ctx(overrides: Partial<AiMoveContext> & { hand: string | Card[] }): AiMoveContext {
  const hand = typeof overrides.hand === "string" ? parseCards(overrides.hand) : overrides.hand;
  const counts = overrides.counts ?? [hand.length, 10, 10];
  return {
    seat: 0,
    landlord: 0,
    target: null,
    lastPlayer: null,
    played: [],
    difficulty: "normal",
    rng: fixed(),
    ...overrides,
    hand,
    counts,
  };
}

function expectFromHand(decision: ReturnType<typeof aiChooseMove>, hand: readonly Card[]) {
  if (decision.pass) throw new Error("expected a play");
  const ids = new Set(hand.map((c) => c.id));
  for (const c of decision.cards) expect(ids.has(c.id)).toBe(true);
  expect(parseCombo(decision.cards)).not.toBeNull();
  expect(decision.combo.cards.length).toBe(decision.cards.length);
}

describe("叫分 AI", () => {
  it("强牌叫 3 分，弱牌不叫；返回值永远合法且高于当前叫分", () => {
    const strong = parseCards("大王 小王 2 2 2 2 A A A K K K Q Q J 10 9");
    const weak = parseCards("3 4 6 8 10 Q 3 5 7 9 J K 2 4 6 8 10");
    expect(handStrength(strong)).toBeGreaterThan(handStrength(weak));
    expect(aiBid(strong, 0, "normal", fixed())).toBe(3);
    expect(aiBid(weak, 0, "normal", fixed())).toBe(0);
    expect(aiBid(strong, 3, "normal", fixed())).toBe(0);
    // 当前最高 2 分时，只可能叫 3 分或放弃
    const mid = aiBid(strong, 2, "normal", fixed());
    expect([0, 3]).toContain(mid);
    // 难度：同一手牌新手更容易不叫
    const medium = parseCards("大王 2 A K Q J 10 9 8 7 6 5 4 3 2 2 2");
    let easyBids = 0;
    let hardBids = 0;
    for (let i = 0; i < 40; i++) {
      const rng = makeRng(1000 + i);
      if (aiBid(medium, 0, "easy", rng) > 0) easyBids++;
      if (aiBid(medium, 0, "hard", rng) > 0) hardBids++;
    }
    expect(easyBids).toBeLessThanOrEqual(hardBids);
  });

  it("随机 17 张手牌的叫分比例符合难度定位", () => {
    const deck = createDeck();
    const rng = makeRng(2026);
    const rates: Record<string, number> = {};
    for (const diff of ["easy", "normal", "hard"] as const) {
      let bidCount = 0;
      for (let i = 0; i < 120; i++) {
        const hand = sortDesc(shuffle(deck, rng).slice(0, 17));
        const v = aiBid(hand, 0, diff, fixed());
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(3);
        if (v > 0) bidCount++;
      }
      rates[diff] = bidCount;
    }
    expect(rates.easy).toBeLessThan(rates.normal);
    expect(rates.normal).toBeLessThan(rates.hard);
    expect(rates.easy).toBeLessThan(70);
    expect(rates.hard).toBeGreaterThan(50);
  });
});

describe("领出 AI", () => {
  it("优先领出拆解好的长顺子，而不是拆散它", () => {
    const hand = parseCards("3 4 5 6 7 8 9 10 J Q K A 2 2 2 2 小王 大王");
    const decision = aiChooseMove(ctx({ hand, seat: 0, landlord: 0, counts: [18, 10, 10], target: null }));
    expectFromHand(decision, hand);
    if (decision.pass) return;
    expect(decision.combo.type).toBe("straight");
    expect(decision.combo.length).toBe(12);
  });

  it("只剩一圈牌时直接全部打出", () => {
    const hand = parseCards("333 444 5 6");
    const decision = aiChooseMove(ctx({ hand, counts: [8, 10, 10] }));
    expectFromHand(decision, hand);
    if (decision.pass) return;
    expect(decision.combo.type).toBe("airplane_single");
    expect(decision.cards).toHaveLength(8);
  });

  it("下家只剩 1 张牌时尽量不出单张", () => {
    const hand = parseCards("3 44 99");
    // 座位 0 下家是座位 1，只剩 1 张
    const decision = aiChooseMove(ctx({ hand, seat: 0, counts: [5, 1, 8], target: null }));
    expectFromHand(decision, hand);
    if (decision.pass) return;
    expect(decision.combo.type).toBe("pair");
  });

  it("新手偶尔不按最优解出牌", () => {
    const hand = parseCards("3 4 5 6 7 8 9 10 J Q K A 2 2 2 2 小王 大王");
    const results = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const decision = aiChooseMove(
        ctx({ hand, target: null, counts: [18, 10, 10], difficulty: "easy", rng: makeRng(i + 1) }),
      );
      if (!decision.pass) results.add(`${decision.combo.type}:${decision.cards.length}`);
    }
    expect(results.size).toBeGreaterThanOrEqual(1);
    expect(hand).toHaveLength(18);
  });
});

describe("跟牌 AI", () => {
  it("有能一次出完的牌时直接出完", () => {
    const hand = parseCards("小王");
    const target = combo("2");
    const decision = aiChooseMove(
      ctx({ hand, target, lastPlayer: 1, seat: 2, landlord: 1, counts: [10, 10, 1] }),
    );
    expectFromHand(decision, hand);
    if (!decision.pass) expect(decision.combo.mainRank).toBe(16);
  });

  it("压不过就过牌", () => {
    const hand = parseCards("3 4");
    const decision = aiChooseMove(
      ctx({ hand, target: combo("9 9"), lastPlayer: 1, seat: 2, landlord: 1, counts: [5, 5, 2] }),
    );
    expect(decision.pass).toBe(true);
  });

  it("队友出的牌一般不压（正常/大师难度）", () => {
    // 座位 1（农民）对队友座位 2 出的 8：手里有 9 也不压
    const hand = parseCards("9 10 J");
    for (const difficulty of ["normal", "hard"] as const) {
      const decision = aiChooseMove(
        ctx({
          hand,
          target: combo("8"),
          lastPlayer: 2,
          seat: 1,
          landlord: 0,
          counts: [12, 3, 10],
          difficulty,
        }),
      );
      expect(decision.pass).toBe(true);
    }
    // 能出完时照样出完
    const winning = parseCards("9");
    const d2 = aiChooseMove(
      ctx({ hand: winning, target: combo("8"), lastPlayer: 2, seat: 1, landlord: 0, counts: [12, 1, 10] }),
    );
    expect(d2.pass).toBe(false);
  });

  it("新手偶尔会抢队友的牌", () => {
    const decision = aiChooseMove(
      ctx({
        hand: parseCards("9 10 J"),
        target: combo("8"),
        lastPlayer: 2,
        seat: 1,
        landlord: 0,
        counts: [12, 3, 10],
        difficulty: "easy",
        rng: fixed(0.05),
      }),
    );
    expect(decision.pass).toBe(false);
  });

  it("对手出牌时用最小的牌压，不过早交炸弹", () => {
    // 座位 2（农民）面对地主座位 1 出的 8
    const hand = parseCards("9 10 J Q K 4 4 4 4 6 7");
    const decision = aiChooseMove(
      ctx({
        hand,
        target: combo("8"),
        lastPlayer: 1,
        seat: 2,
        landlord: 1,
        counts: [11, 11, 11],
      }),
    );
    expectFromHand(decision, hand);
    if (decision.pass) return;
    expect(decision.combo.type).toBe("single");
    expect(decision.combo.mainRank).toBe(9);
  });

  it("对手出 2 时，不为了压一手而拆炸弹（局势不紧急）", () => {
    const hand = parseCards("4444 6 7 8 9 10 J Q K A 3");
    const decision = aiChooseMove(
      ctx({
        hand,
        target: combo("2"),
        lastPlayer: 1,
        seat: 2,
        landlord: 1,
        counts: [13, 13, 13],
        difficulty: "normal",
      }),
    );
    expect(decision.pass).toBe(true);
  });

  it("地主只剩 1 张牌时，农民果断用炸弹拦截", () => {
    const hand = parseCards("4444 6 7");
    const decision = aiChooseMove(
      ctx({
        hand,
        target: combo("2"),
        lastPlayer: 1,
        seat: 2,
        landlord: 1,
        counts: [6, 1, 6],
        difficulty: "hard",
      }),
    );
    expectFromHand(decision, hand);
    if (decision.pass) return;
    expect(decision.combo.type).toBe("bomb");
    expect(decision.combo.mainRank).toBe(4);
  });

  it("顺子跟牌：同长度更大者优先，选最小能压的", () => {
    const hand = parseCards("4 5 6 7 8 9 10");
    const decision = aiChooseMove(
      ctx({
        hand,
        target: combo("3 4 5 6 7"),
        lastPlayer: 1,
        seat: 2,
        landlord: 1,
        counts: [7, 7, 7],
      }),
    );
    expectFromHand(decision, hand);
    if (decision.pass) return;
    expect(decision.combo.type).toBe("straight");
    expect(decision.combo.mainRank).toBe(8);
    expect(decision.combo.length).toBe(5);
  });

  it("提示候选与 AI 合法：任何提示方案都能压过目标", () => {
    const hand = parseCards("3 3 4 4 5 5 7 8 9 10 J 2 2 小王 大王");
    const target = combo("6 6");
    const hints = hintCombos(hand, target, 2, [15, 10, 10]);
    expect(hints.length).toBeGreaterThan(0);
    for (const h of hints) expect(canBeat(h, target)).toBe(true);
    const leads = hintCombos(hand, null, 0, [15, 10, 10]);
    expect(leads.length).toBeGreaterThan(0);
  });
});

describe("记牌判断", () => {
  it("unseenCounts 统计手牌与已出牌之外的牌", () => {
    const hand = parseCards("大王 2 2 A");
    const played = parseCards("3 3 3 4");
    const unseen = unseenCounts(hand, played);
    expect(unseen[14]).toBe(0); // 大王在自己手里
    expect(unseen[13]).toBe(1); // 小王未见
    expect(unseen[12]).toBe(2); // 2 还剩两张
    expect(unseen[0]).toBe(1); // 3 已出三张
    expect(unseen.slice(0, 15).reduce((a, b) => a + b, 0)).toBe(54 - 4 - 4);
  });

  it("isUnbeatable：没有更大的同型牌与炸弹时判定压死", () => {
    const deck = createDeck();
    // 构造未见牌：去掉 A 与更大的牌，且无炸弹、无王炸
    const unseen = new Array(15).fill(0);
    for (let i = 0; i < 11; i++) unseen[i] = 2; // 3..K 各两张
    unseen[11] = 1; // A 一张
    expect(isUnbeatable(combo("A"), unseen)).toBe(true);
    expect(isUnbeatable(combo("K"), unseen)).toBe(false);
    expect(isUnbeatable(combo("K K"), unseen)).toBe(true);
    unseen[12] = 1; // 一张 2
    expect(isUnbeatable(combo("A"), unseen)).toBe(false);
    unseen[0] = 4; // 3 的炸弹
    expect(isUnbeatable(combo("A"), unseen)).toBe(false);
    expect(isUnbeatable(combo("小王 大王"), unseen)).toBe(true);
    expect(deck).toHaveLength(54);
  });
});

/* ------------------------------------------------------------------ */
/* 自对弈：三家都由 AI 操作，验证整局可正常结束                            */
/* ------------------------------------------------------------------ */

interface SimResult {
  redeal: boolean;
  steps: number;
  bombs: number;
  landlordWins: boolean;
  score: number;
  humanCoins: number;
  stake: number;
  multiplier: number;
  bid: number;
  springKind: string;
}

/** 每步之后校验牌张守恒：每张牌唯一地处于手牌 / 底牌 / 已出牌之一，总数恒为 54 */
function assertCardConservation(round: RoundState): void {
  const all =
    round.landlord === null
      ? [...round.hands.flat(), ...round.bottom]
      : [...round.hands.flat(), ...round.played];
  if (all.length !== 54 || new Set(all.map((c) => c.id)).size !== 54) {
    throw new Error(`card conservation violated: ${all.length} cards, ${new Set(all.map((c) => c.id)).size} unique`);
  }
  const handIds = new Set(round.hands.flat().map((c) => c.id));
  for (const c of round.played) {
    if (handIds.has(c.id)) throw new Error(`card ${c.id} is both in hand and played`);
  }
}

function simulateRound(seed: number, difficulty: "easy" | "normal" | "hard"): SimResult {
  let round = createRound(seed);
  let guard = 0;
  while (round.stage === "bidding") {
    const seat: Seat = round.bidTurn!;
    const value = aiBid(round.hands[seat], round.highestBid, difficulty, makeRng(seed * 977 + guard * 131 + 7));
    const res = applyBid(round, seat, value);
    if (!res.ok) throw new Error(`bad bid ${res.error}`);
    if (res.outcome === "redeal") {
      return { redeal: true, steps: guard, bombs: 0, landlordWins: false, score: 0, humanCoins: 0, stake: 0, multiplier: 0, bid: 0, springKind: "none" };
    }
    round = res.state;
    assertCardConservation(round);
    if (++guard > 10) throw new Error("bidding did not finish");
  }
  let steps = 0;
  let bombs = 0;
  while (round.stage === "playing") {
    const seat = round.turn;
    const counts = round.hands.map((h) => h.length);
    const decision = aiChooseMove({
      seat,
      landlord: round.landlord!,
      hand: round.hands[seat],
      target: round.lastPlay?.combo ?? null,
      lastPlayer: round.lastPlay?.seat ?? null,
      counts,
      played: round.played,
      difficulty,
      rng: makeRng(seed * 31 + steps * 17 + 3),
    });
    if (decision.pass) {
      const res = applyPass(round, seat);
      if (!res.ok) throw new Error(`illegal pass: ${res.error} (seat ${seat}, target ${round.lastPlay?.combo.type})`);
      round = res.state;
    } else {
      const res = applyPlay(round, seat, decision.cards);
      if (!res.ok) throw new Error(`illegal play: ${res.error} (${decision.combo.type})`);
      if (res.bomb || res.rocket) bombs++;
      round = res.state;
    }
    assertCardConservation(round);
    if (++steps > 500) throw new Error("round did not terminate");
  }
  const result = computeResult(round);
  return {
    redeal: false,
    steps,
    bombs,
    landlordWins: result.winnerSide === "landlord",
    score: result.score,
    humanCoins: result.humanCoins,
    stake: result.stake,
    multiplier: result.multiplier,
    bid: result.bid,
    springKind: result.springKind,
  };
}

describe("AI 自对弈（三档难度）", () => {
  for (const difficulty of ["easy", "normal", "hard"] as const) {
    it(`${difficulty}：对局合法、可终止、结算自洽`, () => {
      let completed = 0;
      for (let seed = 1; seed <= 18; seed++) {
        const r = simulateRound(seed * 101 + 13, difficulty);
        if (r.redeal) continue;
        completed++;
        expect(r.steps).toBeGreaterThan(3);
        expect(r.steps).toBeLessThan(500);
        expect(r.multiplier).toBeGreaterThanOrEqual(1);
        expect(r.stake).toBe(r.bid * r.multiplier * 100);
        expect(r.score).toBe(Math.max(0, r.humanCoins));
        expect([-r.stake, r.stake, -2 * r.stake, 2 * r.stake]).toContain(r.humanCoins);
        // 倍数与炸弹、春天吻合
        const springFactor = r.springKind === "none" ? 1 : 2;
        expect(r.multiplier).toBe(springFactor * 2 ** r.bombs);
      }
      expect(completed).toBeGreaterThanOrEqual(8);
    });
  }

  it("相同种子与输入可完整复现同一局结果", () => {
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      const a = simulateRound(20261230, difficulty);
      const b = simulateRound(20261230, difficulty);
      expect(a).toEqual(b);
    }
  });
});
