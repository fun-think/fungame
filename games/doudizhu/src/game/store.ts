/** 游戏状态机（zustand）：菜单 / 发牌 / 叫分 / 出牌 / 结算 / 暂停，AI 调度、横幅与音效场景。 */
import { create } from "zustand";
import { aiBid, aiChooseMove, hintCombos } from "./ai.ts";
import type { Card, Rng } from "./cards.ts";
import { audio } from "./audio.ts";
import { comboName, resolvePlay, type Combo, type ComboError } from "./combos.ts";
import {
  applyBid,
  applyPass,
  applyPlay,
  computeResult,
  createRound,
  HUMAN,
  type RoundResult,
  type RoundState,
  type Seat,
} from "./engine.ts";
import { i18n } from "./i18n.ts";
import { formatNumber, seatName, type Difficulty } from "./labels.ts";

export type Phase = "menu" | "playing" | "paused" | "over";

export interface PlayerStats {
  games: number;
  wins: number;
  losses: number;
  /** 单局最高赢豆 */
  bestWin: number;
  /** 当前连胜 */
  streak: number;
  bestStreak: number;
  /** 累计打出的炸弹 + 王炸 */
  bombs: number;
  /** 当地主的局数 / 胜场 */
  landlordGames: number;
  landlordWins: number;
}

export const DEFAULT_STATS: PlayerStats = {
  games: 0,
  wins: 0,
  losses: 0,
  bestWin: 0,
  streak: 0,
  bestStreak: 0,
  bombs: 0,
  landlordGames: 0,
  landlordWins: 0,
};

export type BannerTone = "info" | "gold" | "bomb" | "win" | "lose" | "warn";

export interface Banner {
  id: number;
  title: string;
  sub?: string;
  tone: BannerTone;
}

export type FxKind =
  | "deal"
  | "select"
  | "bid"
  | "landlord"
  | "flip"
  | "play"
  | "pass"
  | "bomb"
  | "rocket"
  | "spring"
  | "win"
  | "lose"
  | "turn";

export interface FxEvent {
  id: number;
  kind: FxKind;
  seat?: Seat;
  combo?: Combo;
}

const STATS_KEY = "doudizhu.stats.v1";

let fxSeq = 0;
let bannerSeq = 0;
const nextFx = (kind: FxKind, extra: Partial<FxEvent> = {}): FxEvent => ({
  id: ++fxSeq,
  kind,
  ...extra,
});

type PersistHook = (data: unknown) => void;
let persistHook: PersistHook | null = null;
/** 由 fungame.ts 注入，将战绩同步给宿主存档 */
export function setPersistHook(fn: PersistHook | null): void {
  persistHook = fn;
}

const clampInt = (n: unknown, min = 0): number =>
  typeof n === "number" && Number.isFinite(n) && n >= min ? Math.floor(n) : min;

function sanitizeStats(raw: unknown): PlayerStats | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const games = clampInt(r.games);
  if (games === 0 && r.games !== 0) return null;
  const wins = Math.min(games, clampInt(r.wins));
  const losses = Math.min(games - wins, clampInt(r.losses));
  return {
    games,
    wins,
    losses,
    bestWin: clampInt(r.bestWin),
    streak: clampInt(r.streak),
    bestStreak: clampInt(r.bestStreak),
    bombs: clampInt(r.bombs),
    landlordGames: clampInt(r.landlordGames),
    landlordWins: Math.min(clampInt(r.landlordGames), clampInt(r.landlordWins)),
  };
}

function loadStats(): PlayerStats {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_STATS };
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    return sanitizeStats(JSON.parse(raw)) ?? { ...DEFAULT_STATS };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

function storeStats(stats: PlayerStats): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // 忽略隐私模式 / 存储配额错误
  }
  try {
    persistHook?.({ v: 1, stats });
  } catch {
    // ignore
  }
}

function saveStats(stats: PlayerStats): void {
  storeStats(stats);
}

function currentTarget(round: RoundState): Combo | null {
  return round.lastPlay ? round.lastPlay.combo : null;
}

/** 根据当前选择计算牌型与是否可出（HUD 与 3D 牌桌共用） */
export function evaluateSelection(round: RoundState, selectedIds: readonly string[]): {
  cards: Card[];
  combo: Combo | null;
  error: ComboError | null;
  label: string;
} {
  const cards = pickSelected(round, selectedIds);
  if (cards.length === 0) {
    return { cards, combo: null, error: "empty", label: "" };
  }
  const target = currentTarget(round);
  const resolved = resolvePlay(cards, target);
  if (!resolved.combo) {
    const label =
      resolved.error === "too-small" && target
        ? i18n.t("hint.tooSmall", { combo: comboName(target) })
        : i18n.t("hint.invalid");
    return { cards, combo: null, error: resolved.error, label };
  }
  const combo = resolved.combo;
  const label = i18n.t(cards.length === 1 ? "hint.comboOne" : "hint.combo", {
    combo: comboName(combo),
    count: cards.length,
  });
  return { cards, combo, error: null, label };
}

function pickSelected(round: RoundState, selectedIds: readonly string[]): Card[] {
  const hand = round.hands[HUMAN] ?? [];
  const set = new Set(selectedIds);
  return hand.filter((c) => set.has(c.id));
}

export function selectionCanPlay(
  round: RoundState,
  selectedIds: readonly string[],
  opts: { humanTurn: boolean; busy: boolean },
): boolean {
  if (!opts.humanTurn || opts.busy) return false;
  const info = evaluateSelection(round, selectedIds);
  return info.combo !== null;
}

export interface StartOptions {
  difficulty?: Difficulty;
}

export interface DoudizhuStore {
  phase: Phase;
  difficulty: Difficulty;
  round: RoundState;
  selected: string[];
  hintOptions: Combo[];
  hintCursor: number;
  /** 发牌动画中，暂不能叫分 */
  dealing: boolean;
  /** 地主拿底牌展示中，暂不能出牌 */
  revealing: boolean;
  /** 本局已结束，等待切到结算界面 */
  settling: boolean;
  /** 正在思考 / 托管中的座位（用于名称牌与 HUD） */
  thinkingSeat: Seat | null;
  /** 托管：玩家由 AI 代打 */
  auto: boolean;
  banner: Banner | null;
  fx: FxEvent;
  result: RoundResult | null;
  /** 每开一局（含流局重发）递增，供动画与 UI 重置 */
  dealSeq: number;
  gameId: number;
  muted: boolean;
  stats: PlayerStats;

  startGame: (opts?: StartOptions) => void;
  toMenu: () => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  bid: (value: number) => void;
  toggleCard: (id: string) => void;
  playSelected: () => void;
  pass: () => void;
  hint: () => void;
  toggleAuto: () => void;
  toggleMute: () => void;
  applyMuted: (muted: boolean) => void;
  importSave: (data: unknown) => void;
}

const AI_DELAY: Record<Difficulty, [number, number]> = {
  easy: [520, 800],
  normal: [620, 940],
  hard: [700, 1040],
};

const DEAL_MS = 1250;
const REVEAL_MS = 1250;
const SETTLE_MS = 1500;
const REDEAL_MS = 1400;

function randomInt(min: number, max: number): number {
  return Math.round(min + Math.random() * (max - min));
}

export const useGame = create<DoudizhuStore>((set, get) => {
  let timers: ReturnType<typeof setTimeout>[] = [];
  let epoch = 0;

  const clearTimers = () => {
    for (const t of timers) clearTimeout(t);
    timers = [];
    epoch++;
  };

  const after = (ms: number, fn: () => void) => {
    const my = epoch;
    const id = setTimeout(() => {
      timers = timers.filter((t) => t !== id);
      if (my === epoch) fn();
    }, ms);
    timers.push(id);
  };

  const isHumanUp = (round: RoundState): boolean => {
    if (round.stage === "bidding") return round.bidTurn === HUMAN;
    if (round.stage === "playing") return round.turn === HUMAN;
    return false;
  };

  const announceHumanTurn = (round: RoundState) => {
    if (isHumanUp(round) && !get().auto) audio.sfx("turn");
  };

  /* ---------------- 发牌 ---------------- */

  const beginDeal = (difficulty: Difficulty) => {
    clearTimers();
    const round = createRound(((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
    set({
      phase: "playing",
      difficulty,
      round,
      selected: [],
      hintOptions: [],
      hintCursor: 0,
      dealing: true,
      revealing: false,
      settling: false,
      thinkingSeat: null,
      auto: false,
      banner: null,
      result: null,
      dealSeq: get().dealSeq + 1,
      fx: nextFx("deal"),
    });
    audio.unlock();
    audio.startBgm();
    audio.setScene("playing");
    audio.sfx("deal");
    after(DEAL_MS, () => {
      set({ dealing: false });
      announceHumanTurn(get().round);
      scheduleBid();
    });
  };

  /* ---------------- 叫分 ---------------- */

  const scheduleBid = () => {
    const s = get();
    if (s.phase !== "playing" || s.dealing || s.round.stage !== "bidding" || s.round.bidTurn === null) return;
    const seat = s.round.bidTurn;
    if (seat === HUMAN) return;
    if (s.thinkingSeat === seat) return;
    set({ thinkingSeat: seat });
    const [lo, hi] = AI_DELAY[s.difficulty];
    after(randomInt(lo * 0.8, hi * 0.9), () => {
      const cur = get();
      if (cur.phase !== "playing" || cur.round.stage !== "bidding" || cur.round.bidTurn !== seat) return;
      const value = aiBid(cur.round.hands[seat], cur.round.highestBid, cur.difficulty, Math.random);
      commitBid(seat, value);
    });
  };

  const beginLandlord = (seat: Seat, bid: number) => {
    const name = seatName(seat);
    set({
      revealing: true,
      thinkingSeat: null,
      selected: [],
      banner: {
        id: ++bannerSeq,
        title: seat === HUMAN ? i18n.t("banner.youLandlord") : i18n.t("banner.seatLandlord", { name }),
        sub: i18n.t("banner.landlordSub", { bid }),
        tone: "gold",
      },
      fx: nextFx("landlord", { seat }),
    });
    audio.sfx("landlord");
    globalThis.setTimeout(() => audio.sfx("select"), 380);
    after(REVEAL_MS, () => {
      set({ revealing: false });
      const cur = get();
      if (cur.phase === "playing") {
        announceHumanTurn(cur.round);
        schedulePlay();
      }
    });
  };

  const commitBid = (seat: Seat, value: number) => {
    const s = get();
    if (s.round.stage !== "bidding") return;
    const res = applyBid(s.round, seat, value);
    if (!res.ok) return;
    const name = seatName(seat);
    set({
      round: res.state,
      thinkingSeat: null,
      fx: nextFx("bid", { seat }),
    });
    if (value === 0) {
      audio.sfx("pass");
    } else {
      audio.sfx("bid");
      set({
        banner: {
          id: ++bannerSeq,
          title: i18n.t("banner.seatBid", { name, value }),
          sub: value === 3 ? i18n.t("banner.bidThree") : i18n.t("banner.bidHighest", { value }),
          tone: value === 3 ? "bomb" : "gold",
        },
      });
    }

    if (res.outcome === "redeal") {
      set({
        banner: { id: ++bannerSeq, title: i18n.t("banner.noBid"), sub: i18n.t("banner.redeal"), tone: "info" },
      });
      after(REDEAL_MS, () => {
        if (get().phase === "playing") beginDeal(get().difficulty);
      });
      return;
    }
    if (res.outcome === "landlord") {
      beginLandlord(res.landlord!, res.bid!);
      return;
    }
    announceHumanTurn(res.state);
    scheduleBid();
  };

  /* ---------------- 出牌 ---------------- */

  const schedulePlay = () => {
    const s = get();
    if (s.phase !== "playing" || s.dealing || s.revealing || s.settling || s.round.stage !== "playing") return;
    const seat = s.round.turn;
    const isAi = seat !== HUMAN;
    if (!isAi && !s.auto) return;
    if (s.thinkingSeat === seat) return;
    set({ thinkingSeat: seat });
    const delay = isAi
      ? randomInt(...AI_DELAY[s.difficulty])
      : randomInt(460, 700);
    after(delay, () => {
      const cur = get();
      if (cur.phase !== "playing" || cur.round.stage !== "playing" || cur.round.turn !== seat) return;
      const decision = aiChooseMove({
        seat,
        landlord: cur.round.landlord!,
        hand: cur.round.hands[seat],
        target: currentTarget(cur.round),
        lastPlayer: cur.round.lastPlay ? cur.round.lastPlay.seat : null,
        counts: cur.round.hands.map((h) => h.length),
        played: cur.round.played,
        difficulty: cur.difficulty,
        rng: Math.random as Rng,
      });
      if (decision.pass) commitPass(seat);
      else commitPlay(seat, decision.cards);
    });
  };

  const markOver = () => {
    const s = get();
    if (s.phase === "menu" || !s.result) return;
    set({ phase: "over", settling: false, thinkingSeat: null });
    audio.setScene("over");
  };

  const finishRound = (next: RoundState, combo: Combo) => {
    const result = computeResult(next);
    const s = get();
    const stats: PlayerStats = { ...s.stats };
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
    saveStats(stats);

    let title: string;
    let summary: string;
    if (result.springKind === "spring") {
      title = i18n.t("banner.spring");
      summary = i18n.t("banner.springSub");
    } else if (result.springKind === "anti-spring") {
      title = i18n.t("banner.antiSpring");
      summary = i18n.t("banner.antiSpringSub");
    } else if (result.winnerSide === "landlord") {
      title = i18n.t("banner.landlordWin");
      summary = result.landlord === HUMAN ? i18n.t("banner.landlordWinSelf") : i18n.t("banner.landlordWinOther");
    } else {
      title = i18n.t("banner.peasantWin");
      summary = result.landlord === HUMAN ? i18n.t("banner.peasantWinLandlord") : i18n.t("banner.peasantWinSelf");
    }
    const amount = formatNumber(Math.abs(result.humanCoins));

    set({
      round: next,
      result,
      settling: true,
      thinkingSeat: null,
      selected: [],
      hintOptions: [],
      hintCursor: 0,
      auto: false,
      stats,
      banner: {
        id: ++bannerSeq,
        title,
        sub: i18n.t(result.humanWon ? "banner.resultSubWin" : "banner.resultSubLose", { summary, amount }),
        tone: result.humanWon ? "win" : "lose",
      },
      fx: nextFx(result.springKind !== "none" ? "spring" : result.humanWon ? "win" : "lose", {
        seat: result.winner,
        combo,
      }),
    });
    if (result.springKind !== "none") {
      globalThis.setTimeout(() => audio.sfx("spring"), 420);
    }
    globalThis.setTimeout(() => audio.sfx(result.humanWon ? "win" : "lose"), 620);
    after(SETTLE_MS, markOver);
  };

  const commitPlay = (seat: Seat, cards: Parameters<typeof applyPlay>[2]): boolean => {
    const s = get();
    if (s.round.stage !== "playing") return false;
    const res = applyPlay(s.round, seat, cards);
    if (!res.ok) {
      if (seat === HUMAN) audio.sfx("invalid");
      return false;
    }
    const { combo, bomb, rocket, finished } = res;
    const fxKind: FxKind = rocket ? "rocket" : bomb ? "bomb" : "play";
    const base = {
      round: res.state,
      selected: [] as string[],
      hintOptions: [] as Combo[],
      hintCursor: 0,
      thinkingSeat: null as Seat | null,
      fx: nextFx(fxKind, { seat, combo }),
    };

    if (rocket || bomb) {
      const mult = 2 ** res.state.bombs;
      const label = rocket ? i18n.t("banner.rocket") : i18n.t("banner.bomb");
      set({
        ...base,
        banner: {
          id: ++bannerSeq,
          title: label,
          sub: i18n.t("banner.bombSub", { name: seatName(seat), combo: comboName(combo), mult }),
          tone: "bomb",
        },
      });
      audio.sfx(rocket ? "rocket" : "bomb");
    } else {
      set(base);
      audio.sfx("play");
    }

    if (finished) {
      finishRound(res.state, combo);
      return true;
    }
    announceHumanTurn(res.state);
    schedulePlay();
    return true;
  };

  const commitPass = (seat: Seat) => {
    const s = get();
    const res = applyPass(s.round, seat);
    if (!res.ok) return;
    set({
      round: res.state,
      selected: [],
      hintOptions: [],
      hintCursor: 0,
      thinkingSeat: null,
      fx: nextFx("pass", { seat }),
    });
    audio.sfx("pass");
    announceHumanTurn(res.state);
    schedulePlay();
  };

  /* ---------------- 人类操作守卫 ---------------- */

  const humanTurnReady = (): boolean => {
    const s = get();
    return (
      s.phase === "playing" &&
      !s.dealing &&
      !s.revealing &&
      !s.settling &&
      s.round.stage === "playing" &&
      s.round.turn === HUMAN &&
      !s.thinkingSeat
    );
  };

  const bidReady = (): boolean => {
    const s = get();
    return (
      s.phase === "playing" &&
      !s.dealing &&
      s.round.stage === "bidding" &&
      s.round.bidTurn === HUMAN
    );
  };

  return {
    phase: "menu",
    difficulty: "normal",
    round: createRound(1, 0),
    selected: [],
    hintOptions: [],
    hintCursor: 0,
    dealing: false,
    revealing: false,
    settling: false,
    thinkingSeat: null,
    auto: false,
    banner: null,
    fx: { id: 0, kind: "deal" },
    result: null,
    dealSeq: 0,
    gameId: 0,
    muted: false,
    stats: loadStats(),

    startGame: (opts = {}) => {
      const difficulty = opts.difficulty ?? get().difficulty;
      set({ gameId: get().gameId + 1 });
      beginDeal(difficulty);
    },

    toMenu: () => {
      clearTimers();
      set({
        phase: "menu",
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
        round: createRound(1, 0),
      });
      audio.setScene("menu");
      audio.startBgm();
    },

    pause: () => {
      const s = get();
      if (s.phase !== "playing") return;
      clearTimers();
      set({ phase: "paused", thinkingSeat: null });
      audio.setScene("paused");
    },

    resume: () => {
      const s = get();
      if (s.phase !== "paused") return;
      set({ phase: "playing" });
      audio.setScene("playing");
      if (s.settling) {
        after(450, markOver);
        return;
      }
      if (s.dealing) {
        after(450, () => {
          if (get().phase !== "playing") return;
          set({ dealing: false });
          announceHumanTurn(get().round);
          scheduleBid();
        });
        return;
      }
      if (s.revealing) {
        after(450, () => {
          if (get().phase !== "playing") return;
          set({ revealing: false });
          announceHumanTurn(get().round);
          schedulePlay();
        });
        return;
      }
      if (s.round.stage === "bidding") {
        scheduleBid();
      } else if (s.round.stage === "playing") {
        schedulePlay();
      } else if (s.round.stage === "finished" && !s.result) {
        // 流局重发途中被暂停
        after(450, () => {
          if (get().phase === "playing") beginDeal(get().difficulty);
        });
      }
    },

    restart: () => {
      set({ gameId: get().gameId + 1 });
      beginDeal(get().difficulty);
    },

    bid: (value: number) => {
      if (!bidReady()) return;
      if (!Number.isInteger(value) || value < 0 || value > 3) return;
      if (value > 0 && value <= get().round.highestBid) return;
      commitBid(HUMAN, value);
    },

    toggleCard: (id: string) => {
      if (!humanTurnReady()) return;
      const s = get();
      const card = s.round.hands[HUMAN].find((c) => c.id === id);
      if (!card) return;
      const has = s.selected.includes(id);
      const selected = has ? s.selected.filter((x) => x !== id) : [...s.selected, id];
      set({
        selected,
        hintOptions: [],
        hintCursor: 0,
        fx: nextFx("select", { seat: HUMAN }),
      });
      audio.sfx("select");
    },

    playSelected: () => {
      if (!humanTurnReady()) return;
      const s = get();
      const cards = pickSelected(s.round, s.selected);
      if (cards.length === 0) {
        audio.sfx("invalid");
        return;
      }
      commitPlay(HUMAN, cards);
    },

    pass: () => {
      if (!humanTurnReady()) return;
      const s = get();
      if (!s.round.lastPlay) {
        audio.sfx("invalid");
        return;
      }
      commitPass(HUMAN);
    },

    hint: () => {
      if (!humanTurnReady()) return;
      const s = get();
      const hand = s.round.hands[HUMAN];
      const options = hintCombos(
        hand,
        currentTarget(s.round),
        HUMAN,
        s.round.hands.map((h) => h.length),
      );
      if (options.length === 0) {
        audio.sfx("invalid");
        return;
      }
      const curIds = [...s.selected].sort().join(",");
      let next = 0;
      if (curIds) {
        const idx = options.findIndex((c) => c.cards.map((x) => x.id).sort().join(",") === curIds);
        if (idx >= 0) next = (idx + 1) % options.length;
      }
      const combo = options[next];
      set({
        selected: combo.cards.map((c) => c.id),
        hintOptions: options.length > 1 ? options : [],
        hintCursor: next,
        fx: nextFx("select", { seat: HUMAN }),
      });
      audio.sfx("select");
    },

    toggleAuto: () => {
      const s = get();
      if (s.phase !== "playing" || s.dealing || s.revealing || s.settling || s.round.stage !== "playing") {
        return;
      }
      clearTimers();
      const auto = !s.auto;
      set({ auto, thinkingSeat: null, selected: [], hintOptions: [], hintCursor: 0 });
      if (auto) {
        set({
          banner: { id: ++bannerSeq, title: i18n.t("banner.auto"), sub: i18n.t("banner.autoSub"), tone: "info" },
        });
      } else {
        announceHumanTurn(s.round);
      }
      // 取消托管时若正轮到 AI，需要重新排上刚才被清掉的 AI 计时器
      schedulePlay();
    },

    toggleMute: () => {
      const next = !get().muted;
      audio.setMuted(next);
      set({ muted: next });
    },

    applyMuted: (muted: boolean) => {
      audio.setMuted(muted);
      set({ muted });
    },

    importSave: (data: unknown) => {
      if (!data || typeof data !== "object") return;
      const payload = data as { stats?: unknown };
      const incoming = sanitizeStats(payload.stats ?? data);
      if (!incoming) return;
      if (incoming.games >= get().stats.games) {
        set({ stats: incoming });
        storeStats(incoming);
      }
    },
  };
});
