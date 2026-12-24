/** 斗地主对局状态机：发牌 → 叫分 → 出牌 → 结算。 */
import { chooseMove } from "./ai";
import type { Card } from "./cards";
import { createDeck, shuffle, sortHand } from "./cards";
import type { Combo } from "./combos";
import { beats, parseCombo } from "./combos";

export type Phase = "idle" | "bidding" | "playing" | "over";

export interface PlayerState {
  seat: number;
  name: string;
  isBot: boolean;
  hand: Card[];
  landlord: boolean;
  bid: number | null;
  /** 出过几手牌（春天判定用） */
  plays: number;
  passed: boolean;
}

export type GameEvent =
  | { type: "deal"; hands: Card[][]; bottom: Card[]; firstBidder: number }
  | { type: "bid"; seat: number; score: number }
  | { type: "landlord"; seat: number; bottom: Card[] }
  | { type: "turn"; seat: number }
  | { type: "play"; seat: number; combo: Combo }
  | { type: "pass"; seat: number }
  | { type: "redeal"; reason: string }
  | {
      type: "over";
      winner: number;
      landlordWin: boolean;
      multiplier: number;
      scores: number[];
      reason: string;
    }
  | { type: "message"; text: string };

const SEAT_NAMES = ["你", "阿右", "阿左"];
const FIRST_BIDDER_MIN = 0;

export class DdzGame {
  players: PlayerState[] = [];
  bottom: Card[] = [];
  phase: Phase = "idle";
  turn = 0;
  landlord: number | null = null;
  lastCombo: Combo | null = null;
  lastPlayer: number | null = null;
  passCount = 0;
  multiplier = 1;
  bombs = 0;
  baseBid = 0;
  winner: number | null = null;
  scores = [0, 0, 0];
  bidQueue: number[] = [];
  highestBid = 0;
  highestBidder: number | null = null;

  private listeners = new Set<(event: GameEvent) => void>();

  constructor(private random: () => number = Math.random) {
    this.players = SEAT_NAMES.map((name, seat) => ({
      seat,
      name,
      isBot: seat !== 0,
      hand: [],
      landlord: false,
      bid: null,
      plays: 0,
      passed: false,
    }));
  }

  subscribe(listener: (event: GameEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: GameEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  get human(): PlayerState {
    return this.players[0];
  }

  get current(): PlayerState {
    return this.players[this.turn];
  }

  /** 新的一局：洗牌、发牌、进入叫分。 */
  newRound(): void {
    this.phase = "idle";
    this.landlord = null;
    this.lastCombo = null;
    this.lastPlayer = null;
    this.passCount = 0;
    this.multiplier = 1;
    this.bombs = 0;
    this.baseBid = 0;
    this.winner = null;
    this.scores = [0, 0, 0];
    this.highestBid = 0;
    this.highestBidder = null;
    for (const player of this.players) {
      player.hand = [];
      player.landlord = false;
      player.bid = null;
      player.plays = 0;
      player.passed = false;
    }

    const deck = shuffle(createDeck(), this.random);
    for (let seat = 0; seat < 3; seat += 1) {
      this.players[seat].hand = sortHand(deck.slice(seat * 17, seat * 17 + 17));
    }
    this.bottom = sortHand(deck.slice(51, 54));

    this.phase = "bidding";
    const first = FIRST_BIDDER_MIN + Math.floor(this.random() * 3);
    this.bidQueue = [first, (first + 1) % 3, (first + 2) % 3];
    this.turn = first;

    this.emit({ type: "deal", hands: this.players.map((p) => p.hand.slice()), bottom: this.bottom.slice(), firstBidder: first });
    this.emit({ type: "turn", seat: this.turn });
  }

  /** 叫分：1/2/3，0 表示不叫。 */
  bid(seat: number, score: number): boolean {
    if (this.phase !== "bidding") return false;
    if (seat !== this.turn) return false;
    if (score < 0 || score > 3) return false;
    if (score > 0 && score <= this.highestBid) return false;

    const player = this.players[seat];
    player.bid = score;
    if (score > 0) {
      this.highestBid = score;
      this.highestBidder = seat;
    }
    this.emit({ type: "bid", seat, score });

    const index = this.bidQueue.indexOf(seat);
    if (score === 3) {
      this.assignLandlord(seat, 3);
      return true;
    }
    if (index === this.bidQueue.length - 1) {
      if (this.highestBidder !== null) {
        this.assignLandlord(this.highestBidder, this.highestBid);
      } else {
        this.emit({ type: "redeal", reason: "三家都不叫，重新发牌" });
        this.newRound();
      }
      return true;
    }
    this.turn = this.bidQueue[index + 1];
    this.emit({ type: "turn", seat: this.turn });
    return true;
  }

  private assignLandlord(seat: number, bid: number): void {
    this.landlord = seat;
    this.baseBid = bid;
    this.multiplier = bid;
    this.players[seat].landlord = true;
    this.players[seat].hand = sortHand([...this.players[seat].hand, ...this.bottom]);
    this.phase = "playing";
    this.turn = seat;
    this.lastCombo = null;
    this.lastPlayer = null;
    this.passCount = 0;
    this.emit({ type: "landlord", seat, bottom: this.bottom.slice() });
    this.emit({ type: "turn", seat });
  }

  /** 出牌。返回错误信息字符串，成功返回 null。 */
  play(seat: number, cards: Card[]): string | null {
    if (this.phase !== "playing") return "现在不能出牌";
    if (seat !== this.turn) return "还没轮到你";
    if (cards.length === 0) return "请选择要出的牌";

    const hand = this.players[seat].hand;
    const handIds = new Set(hand.map((c) => c.id));
    for (const card of cards) {
      if (!handIds.has(card.id)) return "这手牌里有不在手上的牌";
    }
    const combo = parseCombo(cards);
    if (!combo) return "牌型不合法";
    const against = this.lastCombo;
    if (!beats(combo, against)) return "压不过上家";

    const removeIds = new Set(cards.map((c) => c.id));
    this.players[seat].hand = hand.filter((c) => !removeIds.has(c.id));
    this.players[seat].plays += 1;
    this.players[seat].passed = false;

    this.lastCombo = combo;
    this.lastPlayer = seat;
    this.passCount = 0;

    if (combo.type === "bomb" || combo.type === "rocket") {
      this.bombs += 1;
      this.multiplier *= 2;
    }

    this.emit({ type: "play", seat, combo });

    if (this.players[seat].hand.length === 0) {
      this.finish(seat);
      return null;
    }

    this.turn = (seat + 1) % 3;
    this.emit({ type: "turn", seat: this.turn });
    return null;
  }

  /** 不要。 */
  pass(seat: number): string | null {
    if (this.phase !== "playing") return "现在不能过牌";
    if (seat !== this.turn) return "还没轮到你";
    if (!this.lastCombo) return "你是先手，必须出牌";

    this.players[seat].passed = true;
    this.passCount += 1;
    this.emit({ type: "pass", seat });

    if (this.passCount >= 2) {
      this.passCount = 0;
      this.lastCombo = null;
      this.turn = this.lastPlayer ?? seat;
    } else {
      this.turn = (seat + 1) % 3;
    }
    this.emit({ type: "turn", seat: this.turn });
    return null;
  }

  /** 提示：给当前玩家一手能出的牌。 */
  hint(seat: number): Combo | null {
    if (this.phase !== "playing" || seat !== this.turn) return null;
    const others = this.players.filter((p) => p.seat !== seat).map((p) => p.hand.length);
    return chooseMove({
      seat,
      hand: this.players[seat].hand,
      landlordSeat: this.landlord ?? seat,
      opponentSizes: others,
      lastPlayer: this.lastPlayer,
      lastCombo: this.lastCombo,
    });
  }

  private finish(winner: number): void {
    this.phase = "over";
    this.winner = winner;
    const landlord = this.landlord ?? -1;
    const landlordWin = winner === landlord;
    const farmers = [0, 1, 2].filter((s) => s !== landlord);
    const landlordPlays = this.players[landlord]?.plays ?? 0;
    const farmerPlays = farmers.reduce((sum, s) => sum + this.players[s].plays, 0);

    let spring = false;
    if (landlordWin && farmerPlays === 0) spring = true;
    if (!landlordWin && landlordPlays <= 1) spring = true;
    if (spring) this.multiplier *= 2;

    const unit = this.multiplier;
    this.scores = [0, 0, 0];
    for (const seat of [0, 1, 2]) {
      if (seat === landlord) this.scores[seat] = landlordWin ? 2 * unit : -2 * unit;
      else this.scores[seat] = landlordWin ? -unit : unit;
    }

    this.emit({
      type: "over",
      winner,
      landlordWin,
      multiplier: this.multiplier,
      scores: this.scores.slice(),
      reason: spring ? (landlordWin ? "春天" : "反春") : "",
    });
  }
}
