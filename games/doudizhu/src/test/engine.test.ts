import { describe, expect, it } from "vitest";
import { createDeck, removeCards, sortDesc, type Card } from "../game/cards.ts";
import {
  applyBid,
  applyPass,
  applyPlay,
  computeResult,
  createRound,
  currentTarget,
  nextSeat,
  prevSeat,
  type RoundState,
  type Seat,
} from "../game/engine.ts";
import { idsOf, parseCards } from "./helpers.ts";

function playing(hands: string[], landlord: Seat = 0, bid = 2): RoundState {
  const parsed = hands.map((spec) => sortDesc(parseCards(spec)));
  const bidHistory = [
    { seat: landlord, value: bid },
    ...([0, 1, 2] as Seat[]).filter((s) => s !== landlord).map((seat) => ({ seat, value: 0 })),
  ];
  return {
    stage: "playing",
    hands: parsed,
    bottom: [],
    landlord,
    bidTurn: null,
    bids: [null, null, null],
    bidHistory,
    highestBid: bid,
    highestBidder: landlord,
    turn: landlord,
    lastPlay: null,
    trick: [null, null, null],
    passes: 0,
    playCounts: [0, 0, 0],
    played: [],
    bombs: 0,
    winner: null,
  };
}

function mustPlay(state: RoundState, seat: Seat, spec: string): RoundState {
  const res = applyPlay(state, seat, parseCards(spec));
  if (!res.ok) throw new Error(`play failed: ${res.error}`);
  return res.state;
}

function mustPass(state: RoundState, seat: Seat): RoundState {
  const res = applyPass(state, seat);
  if (!res.ok) throw new Error(`pass failed: ${res.error}`);
  return res.state;
}

describe("发牌与座位", () => {
  it("一副 54 张牌发成 17×3 + 3 张底牌，无重复且降序", () => {
    const round = createRound(12345, 1);
    expect(round.stage).toBe("bidding");
    expect(round.bidTurn).toBe(1);
    expect(round.hands.map((h) => h.length)).toEqual([17, 17, 17]);
    expect(round.bottom).toHaveLength(3);
    const all: Card[] = [...round.hands.flat(), ...round.bottom];
    expect(new Set(idsOf(all)).size).toBe(54);
    expect(new Set(idsOf(all))).toEqual(new Set(idsOf(createDeck())));
    for (const hand of round.hands) {
      for (let i = 1; i < hand.length; i++) expect(hand[i - 1].rank).toBeGreaterThanOrEqual(hand[i].rank);
    }
  });

  it("相同种子发牌一致，不同种子不同", () => {
    expect(idsOf(createRound(777, 0).hands.flat())).toEqual(idsOf(createRound(777, 0).hands.flat()));
    expect(idsOf(createRound(777, 0).hands.flat())).not.toEqual(idsOf(createRound(778, 0).hands.flat()));
  });

  it("座位顺序：0 → 1 → 2 → 0", () => {
    expect(nextSeat(0)).toBe(1);
    expect(nextSeat(1)).toBe(2);
    expect(nextSeat(2)).toBe(0);
    expect(prevSeat(0)).toBe(2);
  });
});

describe("叫分阶段", () => {
  it("三家都不叫则流局重发", () => {
    let round = createRound(1, 0);
    let r = applyBid(round, 0, 0);
    expect(r.ok && r.outcome).toBe("continue");
    if (!r.ok) return;
    round = r.state;
    expect(round.bidTurn).toBe(1);
    r = applyBid(round, 1, 0);
    if (!r.ok) return;
    round = r.state;
    r = applyBid(round, 2, 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome).toBe("redeal");
      expect(r.state.stage).toBe("finished");
      expect(r.state.landlord).toBeNull();
    }
  });

  it("叫 1 分后其余两家不叫，叫分者成为地主并拿到底牌", () => {
    let round = createRound(2, 0);
    const r1 = applyBid(round, 0, 1);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const bottomIds = idsOf(round.bottom);
    round = r1.state;
    expect(applyBid(round, 1, 0)).toMatchObject({ ok: true, outcome: "continue" });
    const r3 = applyBid({ ...(applyBid(round, 1, 0) as { ok: true; state: RoundState }).state }, 2, 0);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    expect(r3.outcome).toBe("landlord");
    const st = r3.state;
    expect(st.landlord).toBe(0);
    expect(st.highestBid).toBe(1);
    expect(st.stage).toBe("playing");
    expect(st.turn).toBe(0);
    expect(st.hands[0]).toHaveLength(20);
    for (const id of bottomIds) expect(idsOf(st.hands[0])).toContain(id);
    expect(st.lastPlay).toBeNull();
    expect(st.trick).toEqual([null, null, null]);
  });

  it("叫分必须递增；后续更高叫分者当地主", () => {
    let round = createRound(3, 0);
    const a = applyBid(round, 0, 1);
    if (!a.ok) throw new Error("bid 1");
    round = a.state;
    expect(applyBid(round, 1, 1)).toMatchObject({ ok: false, error: "bid-too-low" });
    const b = applyBid(round, 1, 2);
    if (!b.ok) throw new Error("bid 2");
    round = b.state;
    const c = applyBid(round, 2, 0);
    if (!c.ok) throw new Error("pass");
    expect(c.outcome).toBe("landlord");
    expect(c.state.landlord).toBe(1);
    expect(c.state.highestBid).toBe(2);
    expect(c.state.hands[1]).toHaveLength(20);
  });

  it("叫 3 分立即结束叫分", () => {
    let round = createRound(4, 2);
    const a = applyBid(round, 2, 2);
    if (!a.ok) throw new Error("bid 2");
    round = a.state;
    const b = applyBid(round, 0, 3);
    expect(b.ok && b.outcome).toBe("landlord");
    if (!b.ok) return;
    expect(b.state.landlord).toBe(0);
    expect(b.state.highestBid).toBe(3);
    expect(applyBid(b.state, 1, 3)).toMatchObject({ ok: false, error: "not-bidding" });
  });

  it("非法叫分与越位叫分被拒绝", () => {
    const round = createRound(5, 1);
    expect(applyBid(round, 0, 1)).toMatchObject({ ok: false, error: "not-your-bid" });
    expect(applyBid(round, 1, 4)).toMatchObject({ ok: false, error: "bad-bid" });
    expect(applyBid(round, 1, -1)).toMatchObject({ ok: false, error: "bad-bid" });
  });
});

describe("出牌与过牌", () => {
  it("地主先出，不能不出；压牌后两家不出则上一手重新领出", () => {
    let st = playing(["3 4 5", "6 7 J", "8 9"], 0, 1);
    expect(applyPass(st, 0)).toMatchObject({ ok: false, error: "cannot-pass" });
    expect(applyPlay(st, 1, parseCards("6"))).toMatchObject({ ok: false, error: "not-your-turn" });

    st = mustPlay(st, 0, "3");
    expect(st.turn).toBe(1);
    expect(currentTarget(st)?.mainRank).toBe(3);
    expect(st.trick[0]).toMatchObject({ kind: "play" });

    st = mustPlay(st, 1, "6");
    st = mustPass(st, 2);
    expect(st.turn).toBe(0);
    expect(st.lastPlay).not.toBeNull();
    st = mustPass(st, 0);
    // 两家连续不出：墩面清零，由最后出牌者（座位 1）领出
    expect(st.lastPlay).toBeNull();
    expect(st.turn).toBe(1);
    expect(st.trick[1]).toMatchObject({ kind: "play" });
    expect(st.trick[2]).toEqual({ kind: "pass" });
    expect(st.trick[0]).toEqual({ kind: "pass" });
    expect(st.passes).toBe(0);

    // 新的一墩领出时清空旧墩面
    st = mustPlay(st, 1, "7");
    expect(st.trick[0]).toBeNull();
    expect(st.trick[1]).toMatchObject({ kind: "play" });
    expect(st.trick[2]).toBeNull();
    expect(st.turn).toBe(2);
  });

  it("炸弹与王炸会使倍数翻倍；炸弹压普通牌，王炸压炸弹", () => {
    let st = playing(["3 4 5 6 7 8 9 10", "4444 3", "小王 大王 3"], 0, 1);
    st = mustPlay(st, 0, "3");
    st = mustPlay(st, 1, "4444");
    expect(st.bombs).toBe(1);
    expect(currentTarget(st)?.type).toBe("bomb");
    st = mustPlay(st, 2, "小王 大王");
    expect(st.bombs).toBe(2);
    expect(currentTarget(st)?.type).toBe("rocket");
    // 没有人能压王炸
    expect(applyPlay(st, 0, parseCards("5"))).toMatchObject({ ok: false, error: "too-small" });
    st = mustPass(st, 0);
    st = mustPass(st, 1);
    expect(st.lastPlay).toBeNull();
    expect(st.turn).toBe(2);
  });

  it("手牌不在手中、牌型非法、压不过都会报错且不改变状态", () => {
    let st = playing(["3 3 3 4 5 6", "7 7 7 7 8 9", "10 10 10 10 J J"], 0, 1);
    expect(applyPlay(st, 0, parseCards("3 4 6"))).toMatchObject({ ok: false, error: "invalid" });
    expect(applyPlay(st, 0, parseCards("7 7"))).toMatchObject({ ok: false, error: "not-in-hand" });
    expect(applyPlay(st, 0, [])).toMatchObject({ ok: false, error: "empty" });
    st = mustPlay(st, 0, "4");
    // 7 7 不在手牌中？在。但牌型不同（对子压单张）→ too-small
    expect(applyPlay(st, 1, parseCards("7 7"))).toMatchObject({ ok: false, error: "too-small" });
    expect(applyPlay(st, 1, parseCards("5"))).toMatchObject({ ok: false, error: "not-in-hand" });
    st = mustPlay(st, 1, "8");
    expect(currentTarget(st)?.mainRank).toBe(8);
    expect(st.turn).toBe(2);
  });

  it("出完手牌即结束，并记录春天（地主胜、农民一张未出）", () => {
    let st = playing(["3 4 5 6 7", "8 9 10 J Q", "K A 2 小王 大王"], 0, 3);
    const res = applyPlay(st, 0, parseCards("3 4 5 6 7"));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.finished).toBe(true);
    st = res.state;
    expect(st.stage).toBe("finished");
    expect(st.winner).toBe(0);
    const result = computeResult(st);
    expect(result.winnerSide).toBe("landlord");
    expect(result.springKind).toBe("spring");
    expect(result.bombs).toBe(0);
    expect(result.bombMultiplier).toBe(1);
    expect(result.multiplier).toBe(2);
    expect(result.stake).toBe(3 * 2 * 100);
    expect(result.landlordDelta).toBe(1200);
    expect(result.humanCoins).toBe(1200);
    expect(result.score).toBe(1200);
  });

  it("反春：农民获胜且地主只出过一手牌", () => {
    let st = playing(["3 4", "2", "5 6"], 0, 1);
    st = mustPlay(st, 0, "3");
    st = mustPlay(st, 1, "2");
    expect(st.stage).toBe("finished");
    expect(st.winner).toBe(1);
    const result = computeResult(st);
    expect(result.winnerSide).toBe("peasants");
    expect(result.springKind).toBe("anti-spring");
    expect(result.multiplier).toBe(2);
    expect(result.stake).toBe(200);
    expect(result.humanCoins).toBe(-400);
    expect(result.score).toBe(0);
    expect(result.humanWon).toBe(false);
  });

  it("农民获胜且地主出过两手以上不算反春；玩家是农民时按单份结算", () => {
    // 座位 1 为地主；座位 0 为玩家（农民）
    let st = playing(["S2 H2", "6 7 8 10", "9 9 J"], 1, 2);
    st = mustPlay(st, 1, "6");
    st = mustPlay(st, 2, "9");
    st = mustPass(st, 0);
    st = mustPlay(st, 1, "10"); // 地主第 2 手
    st = mustPass(st, 2);
    st = mustPlay(st, 0, "S2");
    st = mustPass(st, 1);
    st = mustPass(st, 2);
    expect(st.turn).toBe(0); // 两家不出，座位 0 领出
    expect(st.lastPlay).toBeNull();
    st = mustPlay(st, 0, "H2"); // 玩家出完
    expect(st.stage).toBe("finished");
    expect(st.winner).toBe(0);
    const result = computeResult(st);
    expect(result.winnerSide).toBe("peasants");
    expect(result.springKind).toBe("none");
    expect(result.multiplier).toBe(1);
    expect(result.stake).toBe(200);
    expect(result.humanCoins).toBe(200);
    expect(result.score).toBe(200);
    expect(result.humanWon).toBe(true);
    // 地主（座位 1）出过 2 手，不构成反春
    expect(result.playCounts[1]).toBe(2);
  });

  it("炸弹 + 春天叠加结算，未结束不能结算", () => {
    let st = playing(["3333 4", "5 6 7 8 9 10", "J Q K A 2 小王"], 0, 2);
    expect(() => computeResult(st)).toThrow();
    st = mustPlay(st, 0, "3333");
    expect(st.bombs).toBe(1);
    st = mustPass(st, 1);
    st = mustPass(st, 2);
    expect(st.lastPlay).toBeNull();
    const res = applyPlay(st, 0, parseCards("4"));
    if (!res.ok) throw new Error(res.error);
    st = res.state;
    const result = computeResult(st);
    expect(result.bombs).toBe(1);
    expect(result.bombMultiplier).toBe(2);
    expect(result.springKind).toBe("spring");
    expect(result.multiplier).toBe(4);
    expect(result.stake).toBe(2 * 4 * 100);
    expect(result.landlordDelta).toBe(1600);
    expect(result.humanCoins).toBe(1600);
  });

  it("自己手牌与出牌引用不被修改", () => {
    const st = playing(["3 4 5 6 7", "8 9", "10 J"], 0, 1);
    const before = st.hands[0].slice();
    const cards = parseCards("3 4 5 6 7");
    const res = applyPlay(st, 0, cards);
    expect(res.ok).toBe(true);
    expect(st.hands[0]).toHaveLength(5);
    expect(st.stage).toBe("playing");
    expect(res.ok && res.state.hands[0]).toHaveLength(0);
    expect(removeCards(before, before)).toEqual([]);
  });
});
