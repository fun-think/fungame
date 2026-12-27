import { describe, expect, it } from "vitest";
import { chooseBid, chooseMove } from "../game/ai";
import { createDeck, type Card } from "../game/cards";
import { beats, checkPlay, enumerateCombos, parseCombo } from "../game/combos";
import { remainingCounts } from "../game/counter";
import { DdzGame } from "../game/engine";
import { hintsFor } from "../game/hints";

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

  it("飞机带翅膀的边界判定", () => {
    // 翅膀是一对，也算飞机带单
    expect(parseCombo(hand("3S 3H 3C 4S 4H 4C 9D 9C"))?.type).toBe("plane1");
    // 四张同点的翅膀不能拆成三张去打飞机
    expect(parseCombo(hand("3S 3H 3C 3D 4S 4H 4C 5S 5H 5C"))).toBeNull();
    // 四张同点带一张单牌不合法（四带二需要两张带牌，三带一不能拆炸弹）
    expect(parseCombo(hand("3S 3H 3C 3D 5S"))).toBeNull();
    // 长飞机带单
    expect(parseCombo(hand("3S 3H 3C 4S 4H 4C 5S 5H 5C 6S 6H 6C 7D 8D 9D 10D"))?.type).toBe("plane1");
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

describe("出牌校验", () => {
  it("合法且能压过时返回牌型，否则返回原因", () => {
    const last = parseCombo(hand("5S"))!;
    expect(checkPlay(hand("8H"), last)).toMatchObject({ error: null });
    expect(checkPlay(hand("8H"), last).combo?.type).toBe("single");
    expect(checkPlay(hand("8H 8C"), last).error).toBe("压不过上家的单张");
    expect(checkPlay(hand("3S 4H"), last).error).toBe("牌型不合法");
    expect(checkPlay([], last).error).toBe("请选择要出的牌");
    expect(checkPlay(hand("6H 6C 6S 6D"), last).error).toBeNull();
  });
});

describe("提示与记牌器", () => {
  it("先手提示给出合法牌型，并优先不拆对子", () => {
    const hints = hintsFor(hand("3S 3H 5C 9D KS"), null);
    expect(hints.length).toBeGreaterThan(0);
    for (const combo of hints) expect(parseCombo(combo.cards)).not.toBeNull();
    expect(hints[0].type).toBe("pair");
    expect(hints.find((c) => c.type === "single")?.cards[0].id).toBe("5C");
  });

  it("跟牌提示只返回能压过的牌，普通牌型排在炸弹前面", () => {
    const last = parseCombo(hand("6S"))!;
    const hints = hintsFor(hand("3S 7H 9C 2D 5S 5H 5C 5D"), last);
    expect(hints.length).toBeGreaterThan(0);
    for (const combo of hints) expect(beats(combo, last)).toBe(true);
    expect(hints[0].type).toBe("single");
    expect(hints[0].rank).toBe(7); // 7 是零散单张
    expect(hints[hints.length - 1].type).toBe("bomb");
  });

  it("压不过时返回空数组", () => {
    const last = parseCombo(hand("2S"))!;
    expect(hintsFor(hand("3S 4H 5C"), last)).toEqual([]);
  });

  it("记牌器扣除手牌、已出牌与亮出的底牌", () => {
    const deck = createDeck();
    const myHand = deck.slice(0, 17);
    const played = deck.slice(17, 20);
    const bottom = deck.slice(51, 54);
    const total = (counts: Map<number, number>): number => [...counts.values()].reduce((a, b) => a + b, 0);

    expect(total(remainingCounts({ myHand, played, bottom, bottomRevealed: false, landlord: null }))).toBe(34);
    // 地主是对家且底牌已亮：底牌属于已出现的牌
    expect(total(remainingCounts({ myHand, played, bottom, bottomRevealed: true, landlord: 1 }))).toBe(31);
    // 地主是自己：底牌已经在手牌里，不重复扣
    expect(total(remainingCounts({ myHand, played, bottom, bottomRevealed: true, landlord: 0 }))).toBe(34);
  });
});

describe("机器人", () => {
  it("跟单张时用最小能压的牌，不拆对子", () => {
    const last = parseCombo(hand("6S"))!;
    const move = chooseMove({
      seat: 0,
      hand: hand("3S 7H 7D 9C 2D"),
      landlordSeat: 0,
      opponentSizes: [10, 10],
      lastPlayer: 1,
      lastCombo: last,
      random: () => 0.99,
    });
    expect(move?.type).toBe("single");
    expect(move?.rank).toBe(9);
  });

  it("队友出的牌不压；地主只剩一张时用 2/王 顶住单张", () => {
    const last = parseCombo(hand("8S"))!;
    const ctx = {
      seat: 1,
      hand: hand("3S 9H 9C 2D 5S 6H"),
      landlordSeat: 0,
      opponentSizes: [8, 5],
      lastPlayer: 2,
      lastCombo: last,
      random: () => 0.99,
    };
    expect(chooseMove(ctx)).toBeNull();
    const block = chooseMove({ ...ctx, opponentSizes: [1, 5] });
    expect(block?.type).toBe("single");
    expect(block?.rank).toBe(15);
  });

  it("对手只剩一张且出的是单张时，用最大的单张压住", () => {
    const last = parseCombo(hand("8S"))!;
    const move = chooseMove({
      seat: 1,
      hand: hand("3S 9H 9C KD 2D 5S 6H"),
      landlordSeat: 0,
      opponentSizes: [1, 8],
      lastPlayer: 0,
      lastCombo: last,
      random: () => 0.99,
    });
    expect(move?.type).toBe("single");
    expect(move?.rank).toBe(15);
  });

  it("对手只剩一张时舍得用炸弹", () => {
    const last = parseCombo(hand("AS"))!;
    const move = chooseMove({
      seat: 1,
      hand: hand("5S 5H 5C 5D 7S 8H 9C"),
      landlordSeat: 0,
      opponentSizes: [1, 8],
      lastPlayer: 0,
      lastCombo: last,
      random: () => 0.99,
    });
    expect(move?.type).toBe("bomb");
  });

  it("先手优先走长牌型，不拆对子凑顺子", () => {
    const move = chooseMove({
      seat: 0,
      hand: hand("3S 3H 4S 5H 6C 7D 8S"),
      landlordSeat: 0,
      opponentSizes: [10, 10],
      lastPlayer: null,
      lastCombo: null,
      random: () => 0.5,
    });
    expect(move?.type).toBe("straight");
    expect(move?.rank).toBe(8);
    expect(move?.cards.some((c) => c.rank === 3)).toBe(false);
  });

  it("叫分：强牌叫 3 分，弱牌不叫，压不过最高分只能不叫", () => {
    const strong = hand("joker_big joker_small 2S 2H 2C 2D AS AH AC KS KH QS QH JS JH 10S 10H");
    const weak = hand("3S 4H 5C 6D 8S 9H 10C JC QD KS 3H 4C 5D 6S 8H 9D 10S");
    const mid = hand("2S 2H AS AH 3S 4H 5C 6D 8S 9H 10C JC QD KS 3H 5D 9D");
    expect(chooseBid(strong, () => 0.5)).toBe(3);
    expect(chooseBid(weak, () => 0.5)).toBe(0);
    const wanted = chooseBid(mid, () => 0.5);
    expect(wanted).toBeGreaterThanOrEqual(1);
    expect(chooseBid(mid, () => 0.5, wanted)).toBe(0);
    expect(chooseBid(strong, () => 0.5, 3)).toBe(0);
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

  it("提示按当前玩家的手牌给出所有可出牌型，不依赖 AI 随机过牌", () => {
    const game = new DdzGame(seeded(23));
    game.newRound();
    const first = game.bidQueue[0];
    game.bid(first, 3);
    const leading = game.hints(first);
    expect(leading.length).toBeGreaterThan(0);
    // 先手出最小单张，下家跟牌时只能被给出能压过的牌
    const single = leading.find((combo) => combo.type === "single" && combo.rank === Math.min(...leading.filter((c) => c.type === "single").map((c) => c.rank)));
    expect(single).toBeDefined();
    expect(game.play(first, single!.cards)).toBeNull();
    const next = game.turn;
    for (const combo of game.hints(next)) expect(beats(combo, game.lastCombo)).toBe(true);

    // 残局：手里全是小牌、上家出了 2，提示应为空
    const seat = (first + 1) % 3;
    game.players[seat].hand = hand("3S 4H 5C");
    game.turn = seat;
    game.lastCombo = parseCombo(hand("2S"));
    game.lastPlayer = first;
    expect(game.hints(seat)).toEqual([]);
    // 不是自己的回合不给提示
    expect(game.hints((seat + 1) % 3)).toEqual([]);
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
