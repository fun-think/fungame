import { GAMES, getGame, isBetterScore } from "@fungame/game-registry";
import type { PlatformAdapter } from "@fungame/platform";
import type {
  AdPlacement,
  AdResult,
  AnalyticsEvent,
  Identity,
  InviteClaimResult,
  InviteRecord,
  LeaderboardEntry,
  LeaderboardPeriod,
  Locale,
  RecentPlay,
  RemoteConfig,
  SaveRecord,
  ScoreSubmission,
  ScoreSubmitResult,
  ShareResult,
  WalletAccount,
  WalletTransaction,
} from "@fungame/shared-types";
import { getAdPlacementLabel } from "@fungame/shared-types";
import { posterFileName, renderPoster } from "./poster";
import { buildShareText } from "./share-text";
import type {
  AdPresenter,
  AdProvider,
  AdService,
  AnalyticsService,
  AuthService,
  ConfigService,
  LeaderboardService,
  PosterService,
  ProgressService,
  SaveService,
  Services,
  ShareService,
  WalletService,
} from "./types";

const DEFAULT_CONFIG: Omit<RemoteConfig, "serverMode"> = {
  featuredGameIds: ["topdown", "bird", "zombie"],
  announcements: [
    {
      id: "welcome",
      title: "趣游盒子 0.1.0 上线",
      body: "22 款 3D 游戏已全部接入，支持 Web、Windows 桌面与 Android。选一款开始吧！",
      tone: "info",
    },
  ],
  adsEnabled: true,
  shareRewardCoins: 50,
  adRewardCoins: 60,
  dailyBaseCoins: 10,
};

/** 每个游戏模拟榜单的分数区间，仅用于本地 Mock 排行展示 */
const SCORE_RANGE: Record<string, [number, number]> = {
  "3dball": [4, 46],
  bird: [12000, 82000],
  cube: [18000, 92000],
  flappy: [6, 64],
  football: [0, 6],
  fps: [3200, 42000],
  fruit: [80, 1600],
  game3: [2600, 16800],
  horror: [0, 5],
  jumper: [20, 420],
  match3: [60, 1400],
  platformer: [1, 3],
  racing: [63000, 96000],
  runner: [300, 6800],
  slide: [180, 2400],
  snake: [6, 58],
  tetris: [1500, 36000],
  topdown: [600, 24000],
  tps: [1800, 32000],
  zombie: [1, 3],
};

const BOT_NAMES = [
  "霓虹骑士", "夜行猫", "小方块", "风暴之眼", "PixelFan", "星辰大海", "闪电手", "阿追",
  "Kira", "隔壁老王", "一只柠檬", "Mochi", "火焰杯", "午夜场", "阿呆", "零号玩家",
  "Luna", "电光火石", "小霸王", "咚咚", "Ghost", "可乐加冰", "天涯", "Riven",
];

const AD_COIN_REWARDS: Record<AdPlacement, number> = {
  revive: 40,
  double: 60,
  coins: 60,
  unlock: 80,
  extra: 50,
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeInviteCode(seed: string): string {
  const rand = mulberry32(hashString(`invite:${seed}`));
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  }
  return code;
}

function periodStart(period: LeaderboardPeriod, now = Date.now()): number {
  if (period === "all") return 0;
  if (period === "weekly") return now - 7 * 86400000;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/* ------------------------------------------------------------------ */
/* 持久化数据结构                                                       */
/* ------------------------------------------------------------------ */

interface ProgressData {
  bests: Record<string, number>;
  recent: RecentPlay[];
  favorites: string[];
  totalPlays: number;
}

interface LocalScore {
  score: number;
  at: number;
}

interface WalletData extends WalletAccount {
  transactions: WalletTransaction[];
}

interface StoredInvite extends InviteRecord {
  claimed: boolean;
}

/* ------------------------------------------------------------------ */
/* Mock 服务实现                                                        */
/* ------------------------------------------------------------------ */

export interface MockServicesOptions {
  /** 分享链接的站点根地址，如 https://fungame.example.com/ */
  shareBaseUrl?: string;
  /** 读取当前界面语言（默认中文） */
  getLocale?: () => Locale;
}

const DEFAULT_ANNOUNCEMENT_EN: RemoteConfig["announcements"] = [
  {
    id: "welcome",
    title: "FunGame 0.1.0 is live",
    body: "All 22 3D games are ready to play on Web, Windows desktop and Android. Pick one and jump in!",
    tone: "info",
  },
];

export function createMockServices(platform: PlatformAdapter, options: MockServicesOptions = {}): Services {
  const shareBaseUrl = options.shareBaseUrl ?? "https://fungame.app/";
  const getLocale = options.getLocale ?? (() => "zh" as Locale);

  /* ---------------- 配置 ---------------- */
  const config: ConfigService = {
    async get(): Promise<RemoteConfig> {
      const override = await platform.storage.get<Partial<RemoteConfig>>("config");
      const locale = getLocale();
      const announcements = override?.announcements ?? (locale === "en" ? DEFAULT_ANNOUNCEMENT_EN : DEFAULT_CONFIG.announcements);
      return { ...DEFAULT_CONFIG, ...override, announcements, serverMode: "mock" };
    },
  };

  /* ---------------- 身份 ---------------- */
  const identityCache: { current: Identity | null } = { current: null };

  const auth: AuthService = {
    async getIdentity(): Promise<Identity> {
      if (identityCache.current) return identityCache.current;
      const stored = await platform.storage.get<Identity>("identity");
      if (stored) {
        identityCache.current = stored;
        return stored;
      }
      const deviceId = await platform.getDeviceId();
      const suffix = deviceId.replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase();
      const rand = mulberry32(hashString(deviceId));
      const identity: Identity = {
        userId: `u-${suffix.toLowerCase() || "guest"}`,
        nickname: `${getLocale() === "en" ? "Player" : "玩家"}${String(1000 + Math.floor(rand() * 9000))}`,
        inviteCode: makeInviteCode(deviceId),
        createdAt: Date.now(),
        bound: false,
      };
      await platform.storage.set("identity", identity);
      identityCache.current = identity;
      return identity;
    },
    async updateNickname(nickname: string): Promise<Identity> {
      const current = await auth.getIdentity();
      const clean = nickname.trim().slice(0, 16) || current.nickname;
      const next = { ...current, nickname: clean };
      identityCache.current = next;
      await platform.storage.set("identity", next);
      return next;
    },
    async bindAccount(): Promise<Identity> {
      const current = await auth.getIdentity();
      const next = { ...current, bound: true };
      identityCache.current = next;
      await platform.storage.set("identity", next);
      return next;
    },
  };

  /* ---------------- 进度 / 最高分 ----------------
   * 首次读取时兼容旧版各游戏散落在 localStorage 的最高分 key                     */
  let legacyChecked = false;
  async function readProgress(): Promise<ProgressData> {
    const stored = await platform.storage.get<ProgressData>("progress");
    const data: ProgressData = {
      bests: { ...(stored?.bests ?? {}) },
      recent: stored?.recent ?? [],
      favorites: stored?.favorites ?? [],
      totalPlays: stored?.totalPlays ?? 0,
    };
    if (!legacyChecked && typeof window !== "undefined") {
      legacyChecked = true;
      let changed = false;
      for (const meta of GAMES) {
        if (!meta.legacyStorageKey) continue;
        if (data.bests[meta.id] !== undefined) continue;
        try {
          const raw = window.localStorage.getItem(meta.legacyStorageKey);
          if (raw === null) continue;
          const value = Number.parseFloat(raw);
          if (Number.isFinite(value)) {
            data.bests[meta.id] = value;
            changed = true;
          }
        } catch {
          // 忽略 localStorage 不可用
        }
      }
      if (changed) await platform.storage.set("progress", data);
    }
    return data;
  }

  const progress: ProgressService = {
    async getBest(gameId) {
      const data = await readProgress();
      return data.bests[gameId];
    },
    async getAllBests() {
      const data = await readProgress();
      return { ...data.bests };
    },
    async setBest(gameId, score) {
      const data = await readProgress();
      const meta = getGame(gameId);
      const prev = data.bests[gameId];
      if (!meta || isBetterScore(meta, score, prev)) {
        data.bests[gameId] = score;
        await platform.storage.set("progress", data);
      }
    },
    async recordPlay(gameId) {
      const data = await readProgress();
      const now = Date.now();
      const existing = data.recent.find((r) => r.gameId === gameId);
      const entry: RecentPlay = {
        gameId,
        playedAt: now,
        playCount: (existing?.playCount ?? 0) + 1,
      };
      data.recent = [entry, ...data.recent.filter((r) => r.gameId !== gameId)].slice(0, 12);
      data.totalPlays += 1;
      await platform.storage.set("progress", data);
      return entry;
    },
    async getRecent(limit = 8) {
      const data = await readProgress();
      return data.recent.slice(0, limit);
    },
    async getPlayCount(gameId) {
      const data = await readProgress();
      return data.recent.find((r) => r.gameId === gameId)?.playCount ?? 0;
    },
    async getTotalPlays() {
      const data = await readProgress();
      return data.totalPlays;
    },
    async getFavorites() {
      const data = await readProgress();
      return data.favorites;
    },
    async toggleFavorite(gameId) {
      const data = await readProgress();
      data.favorites = data.favorites.includes(gameId)
        ? data.favorites.filter((id) => id !== gameId)
        : [...data.favorites, gameId];
      await platform.storage.set("progress", data);
      return data.favorites;
    },
  };

  /* ---------------- 云存档 ---------------- */
  const saves: SaveService = {
    async get(gameId) {
      const all = (await platform.storage.get<Record<string, SaveRecord>>("saves")) ?? {};
      return all[gameId] ?? null;
    },
    async put(gameId, data) {
      const all = (await platform.storage.get<Record<string, SaveRecord>>("saves")) ?? {};
      const prev = all[gameId];
      const record: SaveRecord = {
        gameId,
        data,
        revision: (prev?.revision ?? 0) + 1,
        updatedAt: Date.now(),
        syncedAt: prev?.syncedAt,
      };
      all[gameId] = record;
      await platform.storage.set("saves", all);
      return record;
    },
    async list() {
      const all = (await platform.storage.get<Record<string, SaveRecord>>("saves")) ?? {};
      return Object.values(all).sort((a, b) => b.updatedAt - a.updatedAt);
    },
    async sync() {
      const all = (await platform.storage.get<Record<string, SaveRecord>>("saves")) ?? {};
      const now = Date.now();
      let synced = 0;
      for (const record of Object.values(all)) {
        record.syncedAt = now;
        synced += 1;
      }
      await platform.storage.set("saves", all);
      await delay(260);
      return { synced, at: now };
    },
  };

  /* ---------------- 排行榜 ---------------- */
  function botEntries(gameId: string, now: number): LeaderboardEntry[] {
    const meta = getGame(gameId);
    if (!meta || meta.scoring.type === "none") return [];
    const range = SCORE_RANGE[gameId] ?? [50, 3000];
    const rand = mulberry32(hashString(`board:${gameId}`));
    const usedNames = new Set<string>();
    const entries: LeaderboardEntry[] = [];
    for (let i = 0; i < 24; i++) {
      let name = BOT_NAMES[Math.floor(rand() * BOT_NAMES.length)];
      let guard = 0;
      while (usedNames.has(name) && guard < 10) {
        name = BOT_NAMES[Math.floor(rand() * BOT_NAMES.length)];
        guard++;
      }
      usedNames.add(name);
      const raw = range[0] + rand() * (range[1] - range[0]);
      const score = meta.scoring.type === "low" ? Math.round(raw / 100) * 100 : Math.round(raw);
      const at = Date.now();
      let updatedAt: number;
      if (i < 6) {
        const dayStart = periodStart("daily", now);
        updatedAt = Math.max(dayStart + 60000, now - i * 23 * 60000 - Math.floor(rand() * 600000));
      } else if (i < 16) {
        updatedAt = now - (i - 5) * 12 * 3600000;
      } else {
        updatedAt = now - (i - 15) * 30 * 3600000 + Math.floor(rand() * 3600000);
      }
      entries.push({
        rank: 0,
        userId: `bot-${gameId}-${i}`,
        nickname: name,
        score,
        updatedAt,
        avatarColor: `hsl(${Math.floor(rand() * 360)} 70% 58%)`,
      });
    }
    return entries;
  }

  async function readScoreLog(): Promise<Record<string, LocalScore[]>> {
    return (await platform.storage.get<Record<string, LocalScore[]>>("scoreLog")) ?? {};
  }

  async function mergedBoard(
    gameId: string,
    period: LeaderboardPeriod,
  ): Promise<{ entries: LeaderboardEntry[]; mine: LeaderboardEntry | null; meta: ReturnType<typeof getGame> }> {
    const meta = getGame(gameId);
    const now = Date.now();
    if (!meta) return { entries: [], mine: null, meta };
    const identity = await auth.getIdentity();
    const log = (await readScoreLog())[gameId] ?? [];
    const start = periodStart(period, now);
    const inPeriod = log.filter((s) => s.at >= start);
    let myBest: LocalScore | undefined;
    for (const item of inPeriod) {
      if (!myBest) myBest = item;
      else if (meta.scoring.type === "low" ? item.score < myBest.score : item.score > myBest.score) myBest = item;
    }
    const bots = botEntries(gameId, now).filter((b) => b.updatedAt >= start);
    const all: LeaderboardEntry[] = [...bots];
    let mine: LeaderboardEntry | null = null;
    if (myBest) {
      mine = {
        rank: 0,
        userId: identity.userId,
        nickname: identity.nickname,
        score: myBest.score,
        updatedAt: myBest.at,
        isMe: true,
      };
      all.push(mine);
    }
    all.sort((a, b) => {
      if (a.score === b.score) return b.updatedAt - a.updatedAt;
      return meta.scoring.type === "low" ? a.score - b.score : b.score - a.score;
    });
    all.forEach((entry, idx) => {
      entry.rank = idx + 1;
    });
    return { entries: all, mine, meta };
  }

  const leaderboard: LeaderboardService = {
    async submit(input: ScoreSubmission): Promise<ScoreSubmitResult> {
      const meta = getGame(input.gameId);
      if (!meta || meta.scoring.type === "none" || !Number.isFinite(input.score) || input.score < 0) {
        return { accepted: false, rank: 0, best: 0, isRecord: false };
      }
      const log = await readScoreLog();
      const list = log[input.gameId] ?? [];
      let prevBest: number | undefined;
      for (const item of list) {
        if (prevBest === undefined || isBetterScore(meta, item.score, prevBest)) prevBest = item.score;
      }
      const at = input.playedAt ?? Date.now();
      list.push({ score: input.score, at });
      log[input.gameId] = list.slice(-60);
      await platform.storage.set("scoreLog", log);
      const isRecord = prevBest === undefined ? input.score > 0 || meta.scoring.type === "low" : isBetterScore(meta, input.score, prevBest);
      const best =
        prevBest === undefined || isBetterScore(meta, input.score, prevBest) ? input.score : prevBest;
      // 同步刷新本地最高分
      const progressData = await readProgress();
      if (isBetterScore(meta, best, progressData.bests[input.gameId]) || progressData.bests[input.gameId] === undefined) {
        progressData.bests[input.gameId] = best;
        await platform.storage.set("progress", progressData);
      }
      const board = await mergedBoard(input.gameId, "all");
      return { accepted: true, rank: board.mine?.rank ?? 0, best, isRecord };
    },
    async top(gameId, period, limit = 10) {
      const { entries } = await mergedBoard(gameId, period);
      return entries.slice(0, limit);
    },
    async myRank(gameId, period) {
      const { mine } = await mergedBoard(gameId, period);
      return mine;
    },
  };

  /* ---------------- 钱包 / 奖励 ---------------- */
  async function readWallet(): Promise<WalletData> {
    const stored = await platform.storage.get<WalletData>("wallet");
    return {
      coins: stored?.coins ?? 0,
      adsWatched: stored?.adsWatched ?? 0,
      invites: stored?.invites ?? 0,
      transactions: stored?.transactions ?? [],
    };
  }

  async function writeWallet(data: WalletData): Promise<void> {
    await platform.storage.set("wallet", data);
  }

  function pushTransaction(data: WalletData, amount: number, reason: string): WalletData {
    data.coins = Math.max(0, data.coins + amount);
    data.transactions = [
      { id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, amount, reason, at: Date.now() },
      ...data.transactions,
    ].slice(0, 60);
    return data;
  }

  async function grantCoins(amount: number, reason: string): Promise<WalletAccount> {
    const data = await readWallet();
    pushTransaction(data, amount, reason);
    await writeWallet(data);
    return { coins: data.coins, adsWatched: data.adsWatched, invites: data.invites };
  }

  const wallet: WalletService = {
    async getAccount() {
      const data = await readWallet();
      return { coins: data.coins, adsWatched: data.adsWatched, invites: data.invites };
    },
    async grant(amount, reason) {
      return grantCoins(amount, reason);
    },
    async claimAdReward(placement) {
      const base = await config.get();
      const amount = AD_COIN_REWARDS[placement] ?? base.adRewardCoins;
      const data = await readWallet();
      data.adsWatched += 1;
      const locale = getLocale();
      const label = getAdPlacementLabel(placement, locale);
      pushTransaction(data, amount, locale === "en" ? `Rewarded ad · ${label}` : `观看激励广告 · ${label}`);
      await writeWallet(data);
      return { coins: data.coins, adsWatched: data.adsWatched, invites: data.invites };
    },
    async transactions(limit = 20) {
      const data = await readWallet();
      return data.transactions.slice(0, limit);
    },
  };

  /* ---------------- 激励广告（Mock + Provider 接口） ---------------- */
  class MockAdProvider implements AdProvider {
    readonly id = "mock";
    private presenter: AdPresenter = async () => {
      await delay(600);
      return true;
    };

    setPresenter(presenter: AdPresenter): void {
      this.presenter = presenter;
    }

    isAvailable(): boolean {
      return true;
    }

    async showRewarded(placement: AdPlacement): Promise<AdResult> {
      const completed = await this.presenter(placement);
      if (!completed) {
        return { completed: false, error: getLocale() === "en" ? "Ad closed early by the user" : "用户提前关闭了广告" };
      }
      return { completed: true, rewardToken: `mock-${placement}-${Date.now()}` };
    }
  }

  const adProvider = new MockAdProvider();
  const ads: AdService = {
    providerId: adProvider.id,
    setPresenter(presenter) {
      adProvider.setPresenter(presenter);
    },
    async isAvailable() {
      const cfg = await config.get();
      return cfg.adsEnabled && adProvider.isAvailable();
    },
    showRewarded(placement) {
      return adProvider.showRewarded(placement);
    },
  };

  /* ---------------- 分享有礼 ---------------- */
  const share: ShareService = {
    async getInviteCode() {
      return (await auth.getIdentity()).inviteCode;
    },
    async createShare({ gameId, score, channel, locale }): Promise<ShareResult> {
      const identity = await auth.getIdentity();
      const params = new URLSearchParams();
      params.set("invite", identity.inviteCode);
      if (gameId) params.set("game", gameId);
      if (score !== undefined) params.set("score", String(score));
      const route = gameId ? `#/games/${gameId}?${params.toString()}` : `#/?${params.toString()}`;
      const url = `${shareBaseUrl}${route}`;
      const text = buildShareText({
        gameId,
        score,
        inviteCode: identity.inviteCode,
        locale: locale ?? getLocale(),
      });
      void analytics.track("share_create", { gameId: gameId ?? "home", channel: channel ?? "link" });
      return { url, code: identity.inviteCode, text, gameId: gameId ?? "" };
    },
    async claimInvite(code: string): Promise<InviteClaimResult> {
      const locale = getLocale();
      const clean = code.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(clean)) {
        return {
          ok: false,
          message: locale === "en" ? "Invalid invite code (6 letters or digits)" : "邀请码格式不正确（6 位字母数字）",
        };
      }
      const identity = await auth.getIdentity();
      if (clean === identity.inviteCode) {
        return { ok: false, message: locale === "en" ? "You can't use your own invite code" : "不能填写自己的邀请码" };
      }
      const stored = (await platform.storage.get<StoredInvite[]>("invites")) ?? [];
      if (stored.some((inv) => inv.invitedUserId === identity.userId && inv.claimed)) {
        return {
          ok: false,
          message: locale === "en" ? "You've already linked an inviter" : "你已经绑定过邀请人了",
        };
      }
      const cfg = await config.get();
      const record: StoredInvite = {
        code: clean,
        invitedUserId: identity.userId,
        invitedNickname: identity.nickname,
        reward: cfg.shareRewardCoins,
        at: Date.now(),
        claimed: true,
      };
      await platform.storage.set("invites", [record, ...stored]);
      const data = await readWallet();
      data.invites += 1;
      pushTransaction(
        data,
        cfg.shareRewardCoins,
        locale === "en" ? `Redeemed invite code ${clean}` : `填写邀请码 ${clean}`,
      );
      await writeWallet(data);
      return {
        ok: true,
        message:
          locale === "en"
            ? `Linked! +${cfg.shareRewardCoins} coins added`
            : `绑定成功，获得 ${cfg.shareRewardCoins} 金币`,
        reward: cfg.shareRewardCoins,
      };
    },
    async myInvites(): Promise<InviteRecord[]> {
      const stored = (await platform.storage.get<StoredInvite[]>("invites")) ?? [];
      return stored.map(({ claimed: _claimed, ...rest }) => rest);
    },
  };

  /* ---------------- 埋点 ---------------- */
  const analytics: AnalyticsService = {
    track(name, props) {
      const event: AnalyticsEvent = { name, props, at: Date.now() };
      void (async () => {
        const list = (await platform.storage.get<AnalyticsEvent[]>("analytics")) ?? [];
        list.push(event);
        await platform.storage.set("analytics", list.slice(-150));
      })();
    },
    recent() {
      return [];
    },
  };

  /* ---------------- 成绩海报 ---------------- */
  const poster: PosterService = {
    render(data) {
      return renderPoster(data);
    },
  };

  return {
    mode: "mock",
    platform,
    config,
    auth,
    progress,
    saves,
    leaderboard,
    wallet,
    ads,
    share,
    analytics,
    poster,
  };
}

export { posterFileName };
