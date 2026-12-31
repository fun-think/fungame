/** 单局斗地主规则引擎（纯函数）：发牌、叫分、出牌、过牌、结算。 */
import {
  createDeck,
  hasCards,
  makeRng,
  removeCards,
  shuffle,
  sortDesc,
  type Card,
} from "./cards.ts";
import { canBeat, resolvePlay, type Combo } from "./combos.ts";

export type Seat = 0 | 1 | 2;
export const HUMAN: Seat = 0;
export const RIGHT: Seat = 1;
export const LEFT: Seat = 2;
export const SEATS: Seat[] = [0, 1, 2];

export type Stage = "bidding" | "playing" | "finished";

export type TrickSlot = { kind: "play"; combo: Combo } | { kind: "pass" } | null;

export interface RoundState {
  stage: Stage;
  /** 三家的手牌（降序） */
  hands: Card[][];
  /** 三张底牌 */
  bottom: Card[];
  landlord: Seat | null;
  bidTurn: Seat | null;
  /** 本轮叫分：null 未叫、0 不叫、1/2/3 叫分 */
  bids: (number | null)[];
  bidHistory: { seat: Seat; value: number }[];
  highestBid: number;
  highestBidder: Seat | null;
  /** 当前行动方（叫分阶段为 bidTurn，出牌阶段为 turn） */
  turn: Seat;
  lastPlay: { seat: Seat; combo: Combo } | null;
  /** 本墩各家最近一次动作（出牌或「不出」），新的一墩领出时清空 */
  trick: [TrickSlot, TrickSlot, TrickSlot];
  passes: number;
  /** 各家累计出牌手数（用于春天判定） */
  playCounts: [number, number, number];
  played: Card[];
  /** 已打出的炸弹 + 王炸总数 */
  bombs: number;
  winner: Seat | null;
}

export type SpringKind = "none" | "spring" | "anti-spring";

export interface RoundResult {
  winner: Seat;
  winnerSide: "landlord" | "peasants";
  landlord: Seat;
  humanWon: boolean;
  bid: number;
  bombs: number;
  bombMultiplier: number;
  springKind: SpringKind;
  /** 总倍数 = 2^炸弹数 ×（春天/反春再 ×2） */
  multiplier: number;
  /** 每份底豆 */
  unit: number;
  /** 农民单份输赢 = 叫分 × 总倍数 × unit；地主为其两倍 */
  stake: number;
  landlordDelta: number;
  humanCoins: number;
  /** 排行榜分数：本局赢豆（落败为 0） */
  score: number;
  hands: Card[][];
  playCounts: [number, number, number];
  bidHistory: { seat: Seat; value: number }[];
}

export function nextSeat(seat: Seat): Seat {
  return ((seat + 1) % 3) as Seat;
}

export function prevSeat(seat: Seat): Seat {
  return ((seat + 2) % 3) as Seat;
}

function emptyTrick(): [TrickSlot, TrickSlot, TrickSlot] {
  return [null, null, null];
}

/** 洗牌发牌并进入叫分阶段；firstBidder 缺省时随机 */
export function createRound(seed: number, firstBidder?: Seat): RoundState {
  const rng = makeRng(seed);
  const deck = shuffle(createDeck(), rng);
  const hands: Card[][] = [
    sortDesc(deck.slice(0, 17)),
    sortDesc(deck.slice(17, 34)),
    sortDesc(deck.slice(34, 51)),
  ];
  const bottom = sortDesc(deck.slice(51, 54));
  const first = firstBidder ?? ((Math.floor(rng() * 3) % 3) as Seat);
  return {
    stage: "bidding",
    hands,
    bottom,
    landlord: null,
    bidTurn: first,
    bids: [null, null, null],
    bidHistory: [],
    highestBid: 0,
    highestBidder: null,
    turn: first,
    lastPlay: null,
    trick: emptyTrick(),
    passes: 0,
    playCounts: [0, 0, 0],
    played: [],
    bombs: 0,
    winner: null,
  };
}

export type BidOutcome = "continue" | "landlord" | "redeal";

export type BidApplyResult =
  | { ok: true; state: RoundState; outcome: BidOutcome; landlord?: Seat; bid?: number }
  | { ok: false; error: "not-bidding" | "not-your-bid" | "bad-bid" | "bid-too-low" };

function makeLandlord(state: RoundState, seat: Seat, bid: number): RoundState {
  const hands = state.hands.map((h) => [...h]);
  hands[seat] = sortDesc([...hands[seat], ...state.bottom]);
  return {
    ...state,
    stage: "playing",
    hands,
    landlord: seat,
    highestBid: bid,
    highestBidder: seat,
    bidTurn: null,
    turn: seat,
    lastPlay: null,
    trick: emptyTrick(),
    passes: 0,
    playCounts: [0, 0, 0],
    played: [],
    bombs: 0,
    winner: null,
  };
}

/** 叫分：0 表示不叫；必须高于当前最高叫分；叫 3 分立即成为地主；三家叫完由最高者当地主，全不叫则流局重发 */
export function applyBid(state: RoundState, seat: Seat, value: number): BidApplyResult {
  if (state.stage !== "bidding" || state.bidTurn === null) return { ok: false, error: "not-bidding" };
  if (seat !== state.bidTurn) return { ok: false, error: "not-your-bid" };
  if (!Number.isInteger(value) || value < 0 || value > 3) return { ok: false, error: "bad-bid" };
  if (value > 0 && value <= state.highestBid) return { ok: false, error: "bid-too-low" };

  const bids = [...state.bids];
  bids[seat] = value;
  const bidHistory = [...state.bidHistory, { seat, value }];
  const bidCount = bidHistory.length;
  const highestBid = Math.max(state.highestBid, value);
  const highestBidder = value > state.highestBid ? seat : state.highestBidder;

  const interim: RoundState = {
    ...state,
    bids,
    bidHistory,
    highestBid,
    highestBidder,
  };

  if (value === 3) {
    return { ok: true, state: makeLandlord(interim, seat, 3), outcome: "landlord", landlord: seat, bid: 3 };
  }
  if (bidCount >= 3) {
    if (highestBidder === null) {
      return {
        ok: true,
        state: { ...interim, stage: "finished", bidTurn: null },
        outcome: "redeal",
      };
    }
    return {
      ok: true,
      state: makeLandlord(interim, highestBidder, highestBid),
      outcome: "landlord",
      landlord: highestBidder,
      bid: highestBid,
    };
  }
  return {
    ok: true,
    state: { ...interim, bidTurn: nextSeat(seat), turn: nextSeat(seat) },
    outcome: "continue",
  };
}

export type PlayError = "not-playing" | "not-your-turn" | "not-in-hand" | "empty" | "invalid" | "too-small";

export type PlayApplyResult =
  | {
      ok: true;
      state: RoundState;
      combo: Combo;
      /** 本次是否打出炸弹或王炸 */
      bomb: boolean;
      rocket: boolean;
      finished: boolean;
      /** 是否开启了新的一墩（清空此前墩面上的牌） */
      newTrick: boolean;
    }
  | { ok: false; error: PlayError };

/** 出牌：校验牌型与大小，更新墩面、炸弹计数与春天计数 */
export function applyPlay(state: RoundState, seat: Seat, cards: readonly Card[]): PlayApplyResult {
  if (state.stage !== "playing") return { ok: false, error: "not-playing" };
  if (state.turn !== seat) return { ok: false, error: "not-your-turn" };
  if (cards.length === 0) return { ok: false, error: "empty" };
  if (!hasCards(state.hands[seat], cards)) return { ok: false, error: "not-in-hand" };

  const target = state.lastPlay ? state.lastPlay.combo : null;
  const resolved = resolvePlay(cards, target);
  if (!resolved.combo) return { ok: false, error: resolved.error ?? "invalid" };
  const combo = resolved.combo;
  if (!canBeat(combo, target)) return { ok: false, error: "too-small" };

  const hands = state.hands.map((h) => [...h]);
  hands[seat] = sortDesc(removeCards(hands[seat], cards));
  const newTrick = state.lastPlay === null;
  const trick: [TrickSlot, TrickSlot, TrickSlot] = newTrick
    ? emptyTrick()
    : [state.trick[0], state.trick[1], state.trick[2]];
  trick[seat] = { kind: "play", combo };

  const rocket = combo.type === "rocket";
  const bomb = combo.type === "bomb";
  const bombs = state.bombs + (bomb || rocket ? 1 : 0);
  const playCounts: [number, number, number] = [
    state.playCounts[0],
    state.playCounts[1],
    state.playCounts[2],
  ];
  playCounts[seat] += 1;
  const played = [...state.played, ...combo.cards];
  const finished = hands[seat].length === 0;

  const next: RoundState = {
    ...state,
    hands,
    trick,
    passes: 0,
    playCounts,
    played,
    bombs,
    lastPlay: { seat, combo },
    turn: finished ? seat : nextSeat(seat),
    stage: finished ? "finished" : "playing",
    winner: finished ? seat : null,
  };

  return { ok: true, state: next, combo, bomb, rocket, finished, newTrick };
}

export type PassApplyResult =
  | { ok: true; state: RoundState; /** 两家连续不出，墩面清零、由上次出牌者重新领出 */ trickReset: boolean }
  | { ok: false; error: "not-playing" | "not-your-turn" | "cannot-pass" };

/** 不出：仅在跟牌时可用；两家连续不出后由最后出牌者领出下一墩 */
export function applyPass(state: RoundState, seat: Seat): PassApplyResult {
  if (state.stage !== "playing") return { ok: false, error: "not-playing" };
  if (state.turn !== seat) return { ok: false, error: "not-your-turn" };
  if (!state.lastPlay) return { ok: false, error: "cannot-pass" };

  const trick: [TrickSlot, TrickSlot, TrickSlot] = [state.trick[0], state.trick[1], state.trick[2]];
  trick[seat] = { kind: "pass" };
  const passes = state.passes + 1;
  const next = nextSeat(seat);
  const trickReset = passes >= 2 || next === state.lastPlay.seat;
  if (trickReset) {
    return {
      ok: true,
      state: { ...state, trick, passes: 0, lastPlay: null, turn: next },
      trickReset: true,
    };
  }
  return {
    ok: true,
    state: { ...state, trick, passes, turn: next },
    trickReset: false,
  };
}

/** 终局结算（仅在 stage === "finished" 且 winner 非空时有效） */
export function computeResult(state: RoundState): RoundResult {
  if (state.stage !== "finished" || state.winner === null || state.landlord === null) {
    throw new Error("round is not finished");
  }
  const winner = state.winner;
  const landlord = state.landlord;
  const winnerSide: "landlord" | "peasants" = winner === landlord ? "landlord" : "peasants";
  const peasants: Seat[] = SEATS.filter((s) => s !== landlord);
  let springKind: SpringKind = "none";
  if (winnerSide === "landlord") {
    if (peasants.every((s) => state.playCounts[s] === 0)) springKind = "spring";
  } else if (state.playCounts[landlord] <= 1) {
    springKind = "anti-spring";
  }
  const bid = state.highestBid;
  const bombMultiplier = 2 ** state.bombs;
  const multiplier = bombMultiplier * (springKind === "none" ? 1 : 2);
  const unit = 100;
  const stake = bid * multiplier * unit;
  const landlordDelta = winnerSide === "landlord" ? stake * 2 : -stake * 2;
  const humanWon = HUMAN === landlord ? winnerSide === "landlord" : winnerSide === "peasants";
  const humanCoins = HUMAN === landlord ? landlordDelta : humanWon ? stake : -stake;

  return {
    winner,
    winnerSide,
    landlord,
    humanWon,
    bid,
    bombs: state.bombs,
    bombMultiplier,
    springKind,
    multiplier,
    unit,
    stake,
    landlordDelta,
    humanCoins,
    score: Math.max(0, humanCoins),
    hands: state.hands.map((h) => [...h]),
    playCounts: [...state.playCounts] as [number, number, number],
    bidHistory: [...state.bidHistory],
  };
}

/** 当前需要压过的牌（没有人出过牌时为 null） */
export function currentTarget(state: RoundState): Combo | null {
  return state.lastPlay ? state.lastPlay.combo : null;
}
