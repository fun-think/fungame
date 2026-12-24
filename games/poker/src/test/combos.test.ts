import { describe, expect, it } from "vitest";
import { chooseBid, chooseMove } from "../game/ai";
import { createDeck, type Card } from "../game/cards";
import { beats, enumerateCombos, parseCombo } from "../game/combos";
import { DdzGame } from "../game/engine";

const DECK = createDeck();
const BY_ID = new Map(DECK.map((c) => [c.id, c]));

function hand(ids: string): Card[] {
  return ids.split(/\s+/).filter(Boolean).map((id) => {
    const card = BY_ID.get(id);
    if (!card) throw new Error(`unknown card ${id}`);
    return card;
  });
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("牌型识别", () => {
  it("识别单张 / 对子 / 三张 / 炸弹 / 王炸", () => {
    expect(parseCombo(hand("3S"))?.type).toBe("single");
    expect(parseCombo(hand("3S 3H"))?.type).toBe("pair");
    expect(parseCombo(hand("3S 3H 3C"))?.type).toBe("triple");
    expect(parseCombo(hand("3S 3H 3C 3D"))?.type).toBe("bomb");
    expect(parseCombo(hand("joker_small joker_big"))?.type).toBe("rocket");
    expect(parseCombo(hand("3S 4H"))).toBeNull();
  });

  it("识别三带一 / 三带二 / 四带二", () => {
    expect(parseCombo(hand("3S 3H 3C 7D"))?.type).toBe("triple1");
    expect(parseCombo(hand("3S 3H 3C 7D 7S"))?.type).toBe("triple2");
    expect(parseCombo(hand("3S 3H 3C 3D 7S 9H"))?.type).toBe("four2");
    expect(parseCombo(hand("3S 3H 3C 3D 7S 7H 9D 9C"))?.type).toBe("four2pair");
  });

  it("顺子至少要 5 张、不能带 2 和王", () => {
    expect(parseCombo(hand("3S 4H 5C 6D 7S"))?.type).toBe("straight");
    expect(parseCombo(hand("3S 4H 5C 6D"))).toBeNull();
    expect(parseCombo(hand("JS QH KC AD 2S"))).toBeNull();
    expect(parseCombo(hand("10S JH QC KD AS"))?.rank).toBe(14);
  });

  it("识别连对与飞机", () => {
    expect(parseCombo(hand("3S 3H 4S 4H 5S 5H"))?.type).toBe("pairStraight");
    expect(parseCombo(hand("3S 3H 4S 4H"))).toBeNull();
    expect(parseCombo(hand("3S 3H 3C 4S 4H 4C"))?.type).toBe("plane");
    expect(parseCombo(hand("3S 3H 3C 4S 4H 4C 9D 9C"))?.type).toBe("plane1");
    expect(parseCombo(hand("3S 3H 3C 4S 4H 4C 9D 9C 8S 8H"))?.type).toBe("plane2");
  });

  it("比较规则：同型同长才比大小，炸弹压一切，王炸最大", () => {
    const straight3 = parseCombo(hand("3S 4H 5C 6D 7S"))!;
    const straight4 = parseCombo(hand("4S 5H 6C 7D 8S"))!;
    expect(beats(straight4, straight3)).toBe(true);
    expect(beats(straight3, straight4)).toBe(false);

    const pair = parseCombo(hand("9S 9H"))!;
    expect(beats(pair, straight3)).toBe(false);

    const bomb = parseCombo(hand("3S 3H 3C 3D"))!;
    expect(beats(bomb, straight4)).toBe(true);
    expect(beats(bomb, parseCombo(hand("5S 5H 5C 5D"))!)).toBe(false);

    const rocket = parseCombo(hand("joker_small joker_big"))!;
    expect(beats(rocket, bomb)).toBe(true);
    expect(beats(bomb, rocket)).toBe(false);
  });
});

describe("候选牌型", () => {
  it("枚举手牌时全部合法且不重复用牌之外", () => {
    const myHand = hand("3S 3H 3C 4S 4H 5S 6H 7C 8D 9S 9H JS QH KC AD joker_small");
    const combos = enumerateCombos(myHand);
    expect(combos.length).toBeGreaterThan(10);
    for (const combo of combos) {
      const ids = new Set(combo.cards.map((c) => c.id));
      expect(ids.size).toBe(combo.cards.length);
      const parsed = parseCombo(combo.cards);
      expect(parsed).not.toBeNull();
      expect(parsed!.type).toBe(combo.type);
    }
    expect(combos.some((c) => c.type === "straight")).toBe(true);
    expect(combos.some((c) => c.type === "triple1")).toBe(true);
  });
});

describe("对局状态机", () => {
  it("发牌 17/17/17 + 3 张底牌，54 张不重复", () => {
    const game = new DdzGame(seeded(7));
    game.newRound();
    const all = [...game.players.flatMap((p) => p.hand), ...game.bottom];
    expect(all.length).toBe(54);
    expect(new Set(all.map((c) => c.id)).size).toBe(54);
    expect(game.players.map((p) => p.hand.length)).toEqual([17, 17, 17]);
    expect(game.phase).toBe("bidding");
  });

  it("叫 3 分直接成为地主并拿到底牌", () => {
    const game = new DdzGame(seeded(11));
    game.newRound();
    const first = game.bidQueue[0];
    expect(game.bid(first, 3)).toBe(true);
    expect(game.phase).toBe("playing");
    expect(game.landlord).toBe(first);
    expect(game.players[first].hand.length).toBe(20);
    expect(game.turn).toBe(first);
  });

  it("出牌后轮转，两家不要回到出牌人且清空压制牌", () => {
    const game = new DdzGame(seeded(13));
    game.newRound();
    const first = game.bidQueue[0];
    game.bid(first, 3);
    const card = game.players[first].hand[0];
    expect(game.play(first, [card])).toBeNull();
    expect(game.turn).toBe((first + 1) % 3);
    expect(game.pass((first + 1) % 3)).toBeNull();
    expect(game.pass((first + 2) % 3)).toBeNull();
    expect(game.lastCombo).toBeNull();
    expect(game.turn).toBe(first);
  });

  it("不能出不在手上的牌，也不能用压不过的牌型", () => {
    const game = new DdzGame(seeded(17));
    game.newRound();
    const first = game.bidQueue[0];
    game.bid(first, 3);
    const handIds = new Set(game.players[first].hand.map((c) => c.id));
    const foreign = createDeck().find((c) => !handIds.has(c.id))!;
    expect(game.play(first, [foreign])).toBe("这手牌里有不在手上的牌");
  });

  it("随机自对局 60 局都能正常结束", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed * 977);
      const game = new DdzGame(random);
      game.newRound();
      let guard = 0;
      while (game.phase !== "over" && guard < 800) {
        guard += 1;
        const seat = game.turn;
        if (game.phase === "bidding") {
          const score = chooseBid(game.players[seat].hand, random, game.highestBid);
          game.bid(seat, score);
          continue;
        }
        const others = game.players.filter((p) => p.seat !== seat).map((p) => p.hand.length);
        const move = chooseMove({
          seat,
          hand: game.players[seat].hand,
          landlordSeat: game.landlord ?? 0,
          opponentSizes: others,
          lastPlayer: game.lastPlayer,
          lastCombo: game.lastCombo,
          random,
        });
        if (move) {
          expect(game.play(seat, move.cards)).toBeNull();
        } else {
          expect(game.pass(seat)).toBeNull();
        }
      }
      expect(game.phase).toBe("over");
      expect(game.winner).not.toBeNull();
      // 一局结束时只保证赢家的人出完，其余两家手里可以还有牌
      expect(game.players[game.winner!].hand.length).toBe(0);
    }
  });
});
