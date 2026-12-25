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
  PosterData,
  RecentPlay,
  RemoteConfig,
  SaveRecord,
  ScoreSubmission,
  ScoreSubmitResult,
  ShareResult,
  WalletAccount,
  WalletTransaction,
} from "@fungame/shared-types";
import type { PlatformAdapter } from "@fungame/platform";

export type AdPresenter = (placement: AdPlacement) => Promise<boolean>;

export interface ConfigService {
  get(): Promise<RemoteConfig>;
}

export interface AuthService {
  getIdentity(): Promise<Identity>;
  updateNickname(nickname: string): Promise<Identity>;
  bindAccount(): Promise<Identity>;
}

export interface ProgressService {
  getBest(gameId: string): Promise<number | undefined>;
  getAllBests(): Promise<Record<string, number>>;
  setBest(gameId: string, score: number): Promise<void>;
  recordPlay(gameId: string): Promise<RecentPlay>;
  getRecent(limit?: number): Promise<RecentPlay[]>;
  getPlayCount(gameId: string): Promise<number>;
  getTotalPlays(): Promise<number>;
  getFavorites(): Promise<string[]>;
  toggleFavorite(gameId: string): Promise<string[]>;
}

export interface SaveService {
  get(gameId: string): Promise<SaveRecord | null>;
  put(gameId: string, data: unknown): Promise<SaveRecord>;
  list(): Promise<SaveRecord[]>;
  sync(): Promise<{ synced: number; at: number }>;
}

export interface LeaderboardService {
  submit(input: ScoreSubmission): Promise<ScoreSubmitResult>;
  top(gameId: string, period: LeaderboardPeriod, limit?: number): Promise<LeaderboardEntry[]>;
  myRank(gameId: string, period: LeaderboardPeriod): Promise<LeaderboardEntry | null>;
}

export interface WalletService {
  getAccount(): Promise<WalletAccount>;
  grant(amount: number, reason: string): Promise<WalletAccount>;
  claimAdReward(placement: AdPlacement): Promise<WalletAccount>;
  transactions(limit?: number): Promise<WalletTransaction[]>;
}

export interface AdProvider {
  readonly id: string;
  isAvailable(placement: AdPlacement): boolean;
  showRewarded(placement: AdPlacement): Promise<AdResult>;
}

export interface AdService {
  readonly providerId: string;
  setPresenter(presenter: AdPresenter): void;
  isAvailable(placement: AdPlacement): Promise<boolean>;
  showRewarded(placement: AdPlacement): Promise<AdResult>;
}

export interface ShareService {
  getInviteCode(): Promise<string>;
  createShare(input: { gameId?: string; score?: number; channel?: string; locale?: Locale }): Promise<ShareResult>;
  claimInvite(code: string): Promise<InviteClaimResult>;
  myInvites(): Promise<InviteRecord[]>;
}

export interface AnalyticsService {
  track(name: string, props?: Record<string, string | number | boolean | undefined>): void;
  recent(): AnalyticsEvent[];
}

export interface PosterService {
  render(data: PosterData): Promise<Blob>;
}

export interface Services {
  readonly mode: "mock" | "http";
  readonly platform: PlatformAdapter;
  readonly config: ConfigService;
  readonly auth: AuthService;
  readonly progress: ProgressService;
  readonly saves: SaveService;
  readonly leaderboard: LeaderboardService;
  readonly wallet: WalletService;
  readonly ads: AdService;
  readonly share: ShareService;
  readonly analytics: AnalyticsService;
  readonly poster: PosterService;
}
