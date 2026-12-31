/** QA 探针（仅 ?debug=1 时安装 window.__doudizhu）：查询状态、快速摆出中局 / 结算画面用于截图与测试。 */
import { aiBid, aiChooseMove, hintCombos } from "./game/ai.ts";
import { audio } from "./game/audio.ts";
import { makeRng, type Card, type Rng } from "./game/cards.ts";
import {
  applyBid,
  applyPass,
  applyPlay,
  computeResult,
  createRound,
  HUMAN,
  type RoundResult,
  type RoundState,
} from "./game/engine.ts";
import { useGame } from "./game/store.ts";

function aiStep(round: RoundState, difficulty: "easy" | "normal" | "hard", rng: Rng) {
  const seat = round.turn;
  const decision = aiChooseMove({
    seat,
    landlord: round.landlord!,
    hand: round.hands[seat],
    target: round.lastPlay ? round.lastPlay.combo : null,
    lastPlayer: round.lastPlay ? round.lastPlay.seat : null,
    counts: round.hands.map((h) => h.length),
    played: round.played,
    difficulty,
    rng,
  });
  if (decision.pass) {
    const res = applyPass(round, seat);
    return res.ok ? res.state : null;
  }
  const res = applyPlay(round, seat, decision.cards);
  return res.ok ? res.state : null;
}

/** 摆出一个「轮到玩家、桌面上已有牌、手里有能压的牌」的中局 */
function buildMidGame(): RoundState | null {
  for (let seed = 1; seed < 400; seed++) {
    const deal = createRound((seed * 131 + 7) >>> 0, 1);
    const bid = applyBid(deal, 1, 2);
    if (!bid.ok) continue;
    const pass2 = applyBid(bid.state, 2, 0);
    if (!pass2.ok) continue;
    const pass0 = applyBid(pass2.state, 0, 0);
    if (!pass0.ok || pass0.outcome !== "landlord") continue;
    let round = pass0.state;
    const rng = makeRng((seed * 977 + 5) >>> 0);
    for (let step = 0; step < 120 && round.stage === "playing"; step++) {
      if (
        round.turn === HUMAN &&
        round.lastPlay !== null &&
        round.lastPlay.seat !== HUMAN &&
        round.trick.filter(Boolean).length >= 2 &&
        round.trick.some((slot) => slot?.kind === "pass") &&
        round.hands[HUMAN].length <= 14 &&
        round.hands[HUMAN].length >= 10 &&
        round.hands[1].length >= 6 &&
        round.hands[2].length >= 6 &&
        round.played.length >= 5
      ) {
        const hints = hintCombos(
          round.hands[HUMAN],
          round.lastPlay.combo,
          HUMAN,
          round.hands.map((h) => h.length),
        );
        if (hints.length > 0) return round;
      }
      const next = aiStep(round, "normal", rng);
      if (!next) break;
      round = next;
    }
  }
  return null;
}

/** 让三家 AI 跑完一整局，找到玩家获胜 / 落败的结算样本 */
function buildFinished(wantWin: boolean): { round: RoundState; result: RoundResult } | null {
  for (let seed = 1; seed < 500; seed++) {
    const base = (seed * 7919 + 11) >>> 0;
    const rng = makeRng(base);
    let round = createRound(base, 0);
    let guard = 0;
    let dead = false;
    while (round.stage === "bidding" && guard++ < 10) {
      const seat = round.bidTurn!;
      const value = aiBid(round.hands[seat], round.highestBid, "normal", rng);
      const res = applyBid(round, seat, value);
      if (!res.ok) {
        dead = true;
        break;
      }
      if (res.outcome === "redeal") {
        dead = true;
        break;
      }
      round = res.state;
    }
    if (dead) continue;
    let steps = 0;
    while (round.stage === "playing" && steps++ < 300) {
      const next = aiStep(round, "normal", rng);
      if (!next) {
        dead = true;
        break;
      }
      round = next;
    }
    if (dead || round.stage !== "finished") continue;
    const result = computeResult(round);
    if (result.humanWon === wantWin) return { round, result };
  }
  return null;
}

export function installDebug(): void {
  const api = {
    store: useGame,
    info() {
      const s = useGame.getState();
      return {
        phase: s.phase,
        dealing: s.dealing,
        revealing: s.revealing,
        settling: s.settling,
        auto: s.auto,
        stage: s.round.stage,
        turn: s.round.turn,
        bidTurn: s.round.bidTurn,
        landlord: s.round.landlord,
        highestBid: s.round.highestBid,
        bombs: s.round.bombs,
        hand: s.round.hands[HUMAN].length,
        counts: s.round.hands.map((h) => h.length),
        selected: s.selected,
        result: s.result
          ? {
              humanWon: s.result.humanWon,
              score: s.result.score,
              coins: s.result.humanCoins,
              multiplier: s.result.multiplier,
              bid: s.result.bid,
              spring: s.result.springKind,
            }
          : null,
        stats: s.stats,
      };
    },
    select(ids: string[]) {
      useGame.setState({ selected: ids });
    },
    audioInfo() {
      return { unlocked: audio.isUnlocked(), buffers: audio.buffersLoaded(), bgm: audio.isBgmPlaying(), muted: audio.isMuted() };
    },
    demoPlay() {
      const round = buildMidGame();
      if (!round) return false;
      const target = round.lastPlay!.combo;
      const hints = hintCombos(round.hands[HUMAN], target, HUMAN, round.hands.map((h) => h.length));
      const pick: Card[] = hints[0]?.cards ?? [round.hands[HUMAN][round.hands[HUMAN].length - 1]];
      const cur = useGame.getState();
      useGame.setState({
        phase: "playing",
        difficulty: "normal",
        round,
        selected: pick.map((c) => c.id),
        hintOptions: [],
        hintCursor: 0,
        dealing: false,
        revealing: false,
        settling: false,
        thinkingSeat: null,
        auto: false,
        result: null,
        banner: null,
        dealSeq: cur.dealSeq + 1,
        gameId: cur.gameId + 1,
      });
      return true;
    },
    demoFull(seed = 5) {
      // 玩家当地主、握满 20 张牌的开局画面（检查最长手牌布局）
      const deal = createRound((seed * 911 + 3) >>> 0, 0);
      const res = applyBid(deal, 0, 3);
      if (!res.ok || res.outcome !== "landlord") return false;
      const round = res.state;
      const cur = useGame.getState();
      useGame.setState({
        phase: "playing",
        difficulty: "hard",
        round,
        selected: [],
        hintOptions: [],
        hintCursor: 0,
        dealing: false,
        revealing: false,
        settling: false,
        thinkingSeat: null,
        auto: false,
        result: null,
        banner: null,
        dealSeq: cur.dealSeq + 1,
        gameId: cur.gameId + 1,
      });
      return true;
    },
    demoResult(won = true) {
      const sample = buildFinished(won);
      if (!sample) return false;
      const { round, result } = sample;
      const cur = useGame.getState();
      const stats = { ...cur.stats };
      stats.games += 1;
      if (result.humanWon) {
        stats.wins += 1;
        stats.streak += 1;
        stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
      } else {
        stats.losses += 1;
        stats.streak = 0;
      }
      if (result.landlord === HUMAN) {
        stats.landlordGames += 1;
        if (result.humanWon) stats.landlordWins += 1;
      }
      stats.bombs += result.bombs;
      stats.bestWin = Math.max(stats.bestWin, result.score);
      useGame.setState({
        phase: "over",
        difficulty: "normal",
        round,
        result,
        stats,
        selected: [],
        hintOptions: [],
        hintCursor: 0,
        dealing: false,
        revealing: false,
        settling: false,
        thinkingSeat: null,
        auto: false,
        banner: null,
        dealSeq: cur.dealSeq + 1,
        gameId: cur.gameId + 1,
      });
      return true;
    },
    openRules() {
      window.dispatchEvent(new CustomEvent("doudizhu:open-rules"));
    },
  };
  (window as unknown as { __doudizhu?: typeof api }).__doudizhu = api;
}
