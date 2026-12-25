import { getGame } from "@fungame/game-registry";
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
import { renderPoster } from "./poster";
import { buildShareText } from "./share-text";
import type {
  AdPresenter,
  AdProvider,
  Services,
} from "./types";

/**
 * HTTP 服务实现：与 apps/server（Rust axum + SQLite）的 /api/v1/* 接口对齐。
 * 默认走 Mock，设置 VITE_SERVICES_MODE=http 且 VITE_API_BASE=http://localhost:8787 后启用。
 * 令牌：以匿名 userId 作为 Bearer token（骨架服务端的简化鉴权，可平滑替换为 JWT）。
 */

interface ProgressDoc {
  bests: Record<string, number>;
  recent: RecentPlay[];
  favorites: string[];
  totalPlays: number;
}

interface WalletDoc extends WalletAccount {
  transactions: WalletTransaction[];
}

export function createHttpServices(
  baseUrl: string,
  platform: PlatformAdapter,
  options: { shareBaseUrl?: string; getLocale?: () => Locale } = {},
): Services {
  const api = baseUrl.replace(/\/+$/, "");
  const shareBaseUrl = options.shareBaseUrl ?? "https://fungame.app/";
  const getLocale = options.getLocale ?? (() => "zh" as Locale);
  let identityPromise: Promise<Identity> | null = null;
  let progressCache: ProgressDoc | null = null;

  async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      ...(init.headers as Record<string, string> | undefined),
    };
    const userId = token ?? (await auth.getIdentity()).userId;
    headers.authorization = `Bearer ${userId}`;
    const res = await fetch(`${api}/api/v1${path}`, { ...init, headers });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        getLocale() === "en"
          ? `API ${path} failed (${res.status}) ${text}`.trim()
          : `API ${path} 失败 (${res.status}) ${text}`.trim(),
      );
    }
    return (await res.json()) as T;
  }

  const auth: Services["auth"] = {
    getIdentity(): Promise<Identity> {
      if (!identityPromise) {
        identityPromise = (async () => {
          const deviceId = await platform.getDeviceId();
          const cached = await platform.storage.get<Identity>("http.identity");
          try {
            const identity = await request<Identity>(
              "/auth/guest",
              { method: "POST", body: JSON.stringify({ deviceId, nickname: cached?.nickname }) },
              "guest",
            );
            await platform.storage.set("http.identity", identity);
            return identity;
          } catch (err) {
            if (cached) return cached;
            throw err;
          }
        })();
      }
      return identityPromise;
    },
    async updateNickname(nickname: string): Promise<Identity> {
      const identity = await request<Identity>("/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ nickname }),
      });
      await platform.storage.set("http.identity", identity);
      return identity;
    },
    async bindAccount(): Promise<Identity> {
      const current = await auth.getIdentity();
      const next = { ...current, bound: true };
      await platform.storage.set("http.identity", next);
      return next;
    },
  };

  async function getProgress(): Promise<ProgressDoc> {
    if (!progressCache) {
      progressCache = await request<ProgressDoc>("/progress");
    }
    return progressCache;
  }
  async function putProgress(doc: ProgressDoc): Promise<void> {
    progressCache = doc;
    await request("/progress", { method: "PUT", body: JSON.stringify(doc) });
  }

  return {
    mode: "http",
    platform,

    config: {
      get: () => request<RemoteConfig>("/config"),
    },

    auth,

    progress: {
      async getBest(gameId) {
        return (await getProgress()).bests[gameId];
      },
      async getAllBests() {
        return { ...(await getProgress()).bests };
      },
      async setBest(gameId, score) {
        const doc = await getProgress();
        doc.bests[gameId] = score;
        await putProgress(doc);
      },
      async recordPlay(gameId) {
        const doc = await getProgress();
        const existing = doc.recent.find((r) => r.gameId === gameId);
        const entry: RecentPlay = { gameId, playedAt: Date.now(), playCount: (existing?.playCount ?? 0) + 1 };
        doc.recent = [entry, ...doc.recent.filter((r) => r.gameId !== gameId)].slice(0, 12);
        doc.totalPlays += 1;
        await putProgress(doc);
        return entry;
      },
      async getRecent(limit = 8) {
        return (await getProgress()).recent.slice(0, limit);
      },
      async getPlayCount(gameId) {
        return (await getProgress()).recent.find((r) => r.gameId === gameId)?.playCount ?? 0;
      },
      async getTotalPlays() {
        return (await getProgress()).totalPlays;
      },
      async getFavorites() {
        return (await getProgress()).favorites;
      },
      async toggleFavorite(gameId) {
        const doc = await getProgress();
        doc.favorites = doc.favorites.includes(gameId)
          ? doc.favorites.filter((id) => id !== gameId)
          : [...doc.favorites, gameId];
        await putProgress(doc);
        return doc.favorites;
      },
    },

    saves: {
      get: (gameId) => request<SaveRecord | null>(`/saves/${encodeURIComponent(gameId)}`),
      put: (gameId, data) =>
        request<SaveRecord>(`/saves/${encodeURIComponent(gameId)}`, {
          method: "PUT",
          body: JSON.stringify({ data }),
        }),
      list: () => request<SaveRecord[]>("/saves"),
      sync: () => request<{ synced: number; at: number }>("/saves/sync", { method: "POST" }),
    },

    leaderboard: {
      submit: (input: ScoreSubmission) =>
        request<ScoreSubmitResult>("/leaderboard/submit", { method: "POST", body: JSON.stringify(input) }),
      top: (gameId: string, period: LeaderboardPeriod, limit = 10) =>
        request<LeaderboardEntry[]>(
          `/leaderboard/${encodeURIComponent(gameId)}?period=${period}&limit=${limit}`,
        ),
      myRank: (gameId: string, period: LeaderboardPeriod) =>
        request<LeaderboardEntry | null>(
          `/leaderboard/${encodeURIComponent(gameId)}/me?period=${period}`,
        ),
    },

    wallet: {
      async getAccount() {
        const doc = await request<WalletDoc>("/wallet");
        return { coins: doc.coins, adsWatched: doc.adsWatched, invites: doc.invites };
      },
      async grant(amount, reason) {
        const doc = await request<WalletDoc>("/wallet/grant", {
          method: "POST",
          body: JSON.stringify({ amount, reason }),
        });
        return { coins: doc.coins, adsWatched: doc.adsWatched, invites: doc.invites };
      },
      async claimAdReward(placement: AdPlacement) {
        const doc = await request<WalletDoc>("/ads/reward", {
          method: "POST",
          body: JSON.stringify({ placement }),
        });
        return { coins: doc.coins, adsWatched: doc.adsWatched, invites: doc.invites };
      },
      async transactions(limit = 20) {
        return request<WalletTransaction[]>(`/wallet/transactions?limit=${limit}`);
      },
    },

    ads: (() => {
      let presenter: AdPresenter = async () => {
        await new Promise((r) => setTimeout(r, 600));
        return true;
      };
      const provider: AdProvider = {
        id: "http-mock",
        isAvailable: () => true,
        async showRewarded(placement: AdPlacement): Promise<AdResult> {
          const completed = await presenter(placement);
          if (!completed) {
            return { completed: false, error: getLocale() === "en" ? "Ad closed early by the user" : "用户提前关闭了广告" };
          }
          return { completed: true, rewardToken: `http-${placement}-${Date.now()}` };
        },
      };
      return {
        providerId: provider.id,
        setPresenter(p: AdPresenter) {
          presenter = p;
        },
        async isAvailable() {
          return provider.isAvailable("coins");
        },
        showRewarded: (placement: AdPlacement) => provider.showRewarded(placement),
      };
    })(),

    share: {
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
        void request("/share/event", {
          method: "POST",
          body: JSON.stringify({ gameId: gameId ?? "", channel: channel ?? "link", score: score ?? null }),
        }).catch(() => undefined);
        return { url, code: identity.inviteCode, text, gameId: gameId ?? "" };
      },
      claimInvite: (code: string) =>
        request<InviteClaimResult>("/invites/claim", { method: "POST", body: JSON.stringify({ code }) }),
      myInvites: () => request<InviteRecord[]>("/invites"),
    },

    analytics: {
      track(name, props) {
        const event: AnalyticsEvent = { name, props, at: Date.now() };
        void (async () => {
          try {
            await request("/events", { method: "POST", body: JSON.stringify(event) });
          } catch {
            // 埋点失败不影响主流程
          }
        })();
      },
      recent() {
        return [];
      },
    },

    poster: {
      render: (data) => renderPoster(data),
    },
  };
}

export type { AdProvider };