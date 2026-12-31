import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyBid, computeResult, createRound, HUMAN, type RoundState } from "../game/engine.ts";
import { DEFAULT_STATS, evaluateSelection, useGame } from "../game/store.ts";

function humanLandlord(seed: number): RoundState {
  const deal = createRound(seed, 0);
  const res = applyBid(deal, 0, 3);
  if (!res.ok || res.outcome !== "landlord") throw new Error("bid 3 should make landlord");
  return res.state;
}

function readyPlaying(round: RoundState): void {
  useGame.setState({
    phase: "playing",
    difficulty: "normal",
    round,
    selected: [],
    hintOptions: [],
    hintCursor: 0,
    dealing: false,
    revealing: false,
    settling: false,
    thinkingSeat: null,
    auto: false,
    banner: null,
    result: null,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  useGame.getState().toMenu();
  vi.clearAllTimers();
  useGame.setState({ stats: { ...DEFAULT_STATS }, muted: false, selected: [], hintOptions: [], hintCursor: 0, auto: false });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("store 开局与叫分流程", () => {
  it("初始为菜单状态，默认无战绩", () => {
    const s = useGame.getState();
    expect(s.phase).toBe("menu");
    expect(s.stats.games).toBe(0);
  });

  it("startGame 进入发牌，延迟后开始叫分；AI 会自动叫分直到轮到玩家", () => {
    useGame.getState().startGame({ difficulty: "normal" });
    let s = useGame.getState();
    expect(s.phase).toBe("playing");
    expect(s.dealing).toBe(true);
    expect(s.difficulty).toBe("normal");
    expect(s.round.stage).toBe("bidding");
    expect(s.round.hands.map((h) => h.length)).toEqual([17, 17, 17]);

    // 发牌结束
    vi.advanceTimersByTime(1300);
    s = useGame.getState();
    expect(s.dealing).toBe(false);

    // AI 自动叫分；轮到玩家时叫当前最高分 + 1（或 3 分），直到定下地主
    let guard = 0;
    while (guard++ < 16) {
      s = useGame.getState();
      if (s.round.stage !== "bidding") break;
      if (s.round.bidTurn === HUMAN && !s.revealing) {
        useGame.getState().bid(Math.min(3, s.round.highestBid + 1));
        vi.advanceTimersByTime(400);
        continue;
      }
      vi.advanceTimersByTime(1000);
    }
    s = useGame.getState();
    expect(s.round.bidHistory.length).toBeGreaterThanOrEqual(1);
    expect(s.round.landlord).not.toBeNull();
    expect(s.round.stage === "playing" || s.revealing).toBe(true);
    expect(s.round.hands[s.round.landlord!]).toHaveLength(20);
    vi.advanceTimersByTime(1500);
    expect(useGame.getState().revealing).toBe(false);
  });

  it("玩家叫 3 分后经过亮底牌延迟进入出牌阶段，玩家手牌 20 张且先出", () => {
    const base = humanLandlord(11);
    readyPlaying(base);
    // 用叫分阶段状态起步：手工构造一个「轮到玩家叫分」的 round
    const deal = createRound(11, 0);
    useGame.setState({ round: deal });
    useGame.getState().bid(3);
    let s = useGame.getState();
    expect(s.round.landlord).toBe(0);
    expect(s.round.hands[0]).toHaveLength(20);
    expect(s.revealing).toBe(true);
    vi.advanceTimersByTime(1400);
    s = useGame.getState();
    expect(s.revealing).toBe(false);
    expect(s.round.stage).toBe("playing");
    expect(s.round.turn).toBe(0);
    expect(s.thinkingSeat).toBeNull();
  });
});

describe("store 选牌 / 提示 / 出牌", () => {
  it("evaluateSelection 判断合法牌型与压牌", () => {
    const round = humanLandlord(21);
    readyPlaying(round);
    const hand = round.hands[HUMAN];
    const low = hand[hand.length - 1];
    const info = evaluateSelection(round, [low.id]);
    expect(info.combo?.type).toBe("single");
    expect(info.label).toContain("单张");
    // 两张不同点数的牌必不合法
    const other = hand.find((c) => c.rank !== low.rank)!;
    const bad = evaluateSelection(round, [low.id, other.id]);
    expect(bad.combo).toBeNull();
    expect(bad.error).toBe("invalid");
    expect(evaluateSelection(round, []).error).toBe("empty");
  });

  it("toggleCard 只在轮到玩家时生效，提示给出的选择总是可出", () => {
    // 选一个玩家先手（地主）且牌较多的局面
    const round = humanLandlord(33);
    readyPlaying(round);
    const hand = round.hands[HUMAN];
    const first = hand[0];
    useGame.getState().toggleCard(first.id);
    expect(useGame.getState().selected).toEqual([first.id]);
    useGame.getState().toggleCard(first.id);
    expect(useGame.getState().selected).toEqual([]);

    // 提示循环 5 次：每次选择都应是合法牌型
    for (let i = 0; i < 5; i++) {
      useGame.getState().hint();
      const s = useGame.getState();
      expect(s.selected.length).toBeGreaterThan(0);
      const info = evaluateSelection(s.round, s.selected);
      expect(info.combo).not.toBeNull();
    }
  });

  it("玩家领出：选中单张即可出牌并减少手牌，随后轮到下家", () => {
    const round = humanLandlord(45);
    readyPlaying(round);
    const hand = round.hands[HUMAN];
    const low = hand[hand.length - 1];
    useGame.getState().toggleCard(low.id);
    useGame.getState().playSelected();
    const s = useGame.getState();
    expect(s.round.hands[HUMAN]).toHaveLength(19);
    expect(s.round.turn).toBe(1);
    expect(s.selected).toEqual([]);
    expect(s.round.lastPlay?.seat).toBe(HUMAN);
    expect(s.thinkingSeat).toBe(1);
  });

  it("领出时不能不出；跟牌时可以选择不出", () => {
    const round = humanLandlord(52);
    readyPlaying(round);
    useGame.getState().pass();
    expect(useGame.getState().round.lastPlay).toBeNull();
    expect(useGame.getState().round.hands[HUMAN]).toHaveLength(20);

    // 玩家出最小单张 → AI 依次行动后回到玩家或进入新的一墩
    const hand = round.hands[HUMAN];
    useGame.getState().toggleCard(hand[hand.length - 1].id);
    useGame.getState().playSelected();
    vi.advanceTimersByTime(5000);
    const s = useGame.getState();
    expect(s.round.stage === "playing" || s.round.stage === "finished").toBe(true);
  });
});

describe("store 暂停 / 托管 / 完整一局", () => {
  it("暂停后 AI 计时器停止，继续后恢复行动", () => {
    const round = humanLandlord(61);
    readyPlaying(round);
    const hand = round.hands[HUMAN];
    useGame.getState().toggleCard(hand[hand.length - 1].id);
    useGame.getState().playSelected();
    expect(useGame.getState().thinkingSeat).toBe(1);

    useGame.getState().pause();
    expect(useGame.getState().phase).toBe("paused");
    const snapshot = useGame.getState().round;
    vi.advanceTimersByTime(8000);
    expect(useGame.getState().phase).toBe("paused");
    expect(useGame.getState().round).toBe(snapshot);

    useGame.getState().resume();
    expect(useGame.getState().phase).toBe("playing");
    vi.advanceTimersByTime(2500);
    const after = useGame.getState();
    expect(after.phase).toBe("playing");
    expect(after.round).not.toBe(snapshot);
    expect(after.round.trick[1] !== null || after.round.trick[2] !== null || after.round.lastPlay?.seat === 1).toBe(true);
  });

  it("托管：AI 代替玩家行动，再次点击取消", () => {
    const round = humanLandlord(71);
    readyPlaying(round);
    useGame.getState().toggleAuto();
    expect(useGame.getState().auto).toBe(true);
    expect(useGame.getState().thinkingSeat).toBe(HUMAN);
    vi.advanceTimersByTime(900);
    const s = useGame.getState();
    // 玩家已被代打：手牌减少或牌局推进
    expect(s.round.hands[HUMAN].length < 20 || s.round.stage !== "playing" || s.round.lastPlay !== null).toBe(true);

    // 取消托管后 AI 仍会继续行动，但轮到玩家时会停下来等玩家操作
    if (s.phase === "playing" && s.round.stage === "playing" && !s.settling) {
      useGame.getState().toggleAuto();
      expect(useGame.getState().auto).toBe(false);
      vi.advanceTimersByTime(6000);
      const mid = useGame.getState();
      if (mid.phase === "playing" && mid.round.stage === "playing" && mid.round.turn === HUMAN && !mid.settling) {
        vi.advanceTimersByTime(6000);
        const later = useGame.getState();
        expect(later.round).toBe(mid.round);
        expect(later.auto).toBe(false);
      }
    }
  });

  it("完整一局：提示 + 出牌（由 AI 操作其余两家），结算并更新战绩，再来一局重置", () => {
    const round = humanLandlord(2026);
    readyPlaying(round);
    let guard = 0;
    while (guard++ < 160) {
      const s = useGame.getState();
      if (s.phase === "over") break;
      if (s.settling) {
        vi.advanceTimersByTime(1600);
        continue;
      }
      if (s.round.stage === "playing" && s.round.turn === HUMAN && !s.thinkingSeat && !s.auto) {
        const before = s.round.hands[HUMAN].length;
        s.hint();
        const hinted = useGame.getState();
        if (hinted.selected.length > 0) hinted.playSelected();
        else hinted.pass();
        const after = useGame.getState();
        // 要么手牌减少、要么进入结算、要么不出后换人
        expect(
          after.round.hands[HUMAN].length < before ||
            after.settling ||
            after.round.turn !== HUMAN ||
            after.round.stage === "finished",
        ).toBe(true);
        vi.advanceTimersByTime(3000);
      } else {
        vi.advanceTimersByTime(1500);
      }
    }
    vi.advanceTimersByTime(2000);
    const s = useGame.getState();
    expect(s.phase).toBe("over");
    expect(s.result).not.toBeNull();
    const result = s.result!;
    expect(result.score).toBe(Math.max(0, result.humanCoins));
    expect(result.stake).toBe(result.bid * result.multiplier * 100);
    expect(result.multiplier).toBe((result.springKind === "none" ? 1 : 2) * 2 ** result.bombs);
    expect(computeResult(s.round).humanCoins).toBe(result.humanCoins);
    expect(s.stats.games).toBe(1);
    expect(s.stats.wins + s.stats.losses).toBe(1);
    expect(s.stats.bestWin).toBeGreaterThanOrEqual(result.score);
    expect(s.stats.landlordGames).toBe(1);

    // 再来一局
    useGame.getState().restart();
    const next = useGame.getState();
    expect(next.phase).toBe("playing");
    expect(next.dealing).toBe(true);
    expect(next.result).toBeNull();
    expect(next.round.hands[0]).toHaveLength(17);
    expect(next.stats.games).toBe(1);
    vi.advanceTimersByTime(1400);
    expect(useGame.getState().dealing).toBe(false);
  });
});

describe("store 菜单 / 静音 / 存档", () => {
  it("toMenu 清理状态并保留战绩；静音可切换", () => {
    useGame.setState({ stats: { ...DEFAULT_STATS, games: 4, wins: 3, losses: 1, bestWin: 800 } });
    readyPlaying(humanLandlord(81));
    useGame.getState().toggleMute();
    expect(useGame.getState().muted).toBe(true);
    useGame.getState().applyMuted(false);
    expect(useGame.getState().muted).toBe(false);
    useGame.getState().toMenu();
    const s = useGame.getState();
    expect(s.phase).toBe("menu");
    expect(s.result).toBeNull();
    expect(s.selected).toEqual([]);
    expect(s.stats.games).toBe(4);
    expect(s.stats.bestWin).toBe(800);
  });

  it("importSave 校验并合并战绩，较旧的存档不会覆盖本地", () => {
    useGame.setState({ stats: { ...DEFAULT_STATS } });
    useGame.getState().importSave({ v: 1, stats: { games: 5, wins: 3, losses: 2, bestWin: 1200, streak: 1, bestStreak: 2, bombs: 4, landlordGames: 2, landlordWins: 1 } });
    expect(useGame.getState().stats).toMatchObject({ games: 5, wins: 3, losses: 2, bestWin: 1200 });
    // 更旧（局数更少）的存档被忽略
    useGame.getState().importSave({ v: 1, stats: { games: 2, wins: 2, losses: 0, bestWin: 9999 } });
    expect(useGame.getState().stats.games).toBe(5);
    expect(useGame.getState().stats.bestWin).toBe(1200);
    // 非法数据被忽略
    useGame.getState().importSave(null);
    useGame.getState().importSave("oops");
    useGame.getState().importSave({ v: 1, stats: { games: "many" } });
    expect(useGame.getState().stats.games).toBe(5);
    // 直接传 stats 对象也兼容，且胜场不会超过局数
    useGame.getState().importSave({ games: 8, wins: 99, losses: 99, bestWin: 300 });
    const st = useGame.getState().stats;
    expect(st.games).toBe(8);
    expect(st.wins).toBe(8);
    expect(st.losses).toBe(0);
  });
});
