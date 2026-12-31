/** 趣游盒子跨包共享类型：游戏元数据、宿主↔游戏协议、业务服务数据模型 */

/** 界面语言 */
export type Locale = "zh" | "en";

export const SUPPORTED_LOCALES: Locale[] = ["zh", "en"];

/* ------------------------------------------------------------------ */
/* 游戏注册表                                                          */
/* ------------------------------------------------------------------ */

export type GameCategoryId =
  | "arcade"
  | "action"
  | "shooter"
  | "sports"
  | "puzzle"
  | "board"
  | "horror";

export interface GameCategory {
  id: GameCategoryId;
  name: string;
  nameEn: string;
}

export const GAME_CATEGORIES: GameCategory[] = [
  { id: "arcade", name: "街机休闲", nameEn: "Arcade & Casual" },
  { id: "action", name: "动作冒险", nameEn: "Action & Adventure" },
  { id: "shooter", name: "射击对抗", nameEn: "Shooters" },
  { id: "sports", name: "竞速运动", nameEn: "Racing & Sports" },
  { id: "puzzle", name: "益智解谜", nameEn: "Puzzle" },
  { id: "board", name: "棋牌对弈", nameEn: "Board & Cards" },
  { id: "horror", name: "惊悚生存", nameEn: "Horror & Survival" },
];

export type GameInput = "keyboard" | "mouse" | "touch" | "gamepad";

export type ScoreType = "high" | "low" | "progress" | "none";

export interface ScoreRule {
  type: ScoreType;
  /** 分数单位：分 / 层 / 米 / 秒 ... */
  unit?: string;
  better: "higher" | "lower";
}

export interface GameMeta {
  id: string;
  title: string;
  subtitle: string;
  categories: GameCategoryId[];
  tags: string[];
  /** 卡片主题色（十六进制），用于封面占位与光晕 */
  accent: string;
  /** 渐变辅助色 */
  accent2: string;
  cover: string;
  screenshots: string[];
  description: string;
  howToPlay: string;
  input: GameInput[];
  orientation: "landscape" | "portrait" | "any";
  scoring: ScoreRule;
  /** 相对 shell 的入口，如 games/snake/index.html */
  entry: string;
  /** 旧版最高分在 localStorage 中的 key，用于迁移 */
  legacyStorageKey?: string;
  adPlacements: AdPlacement[];
  /** 是否支持宿主通过命令暂停 */
  supportsPause: boolean;
  /** 3D 资源较重，移动端可能降档 */
  heavy?: boolean;
  desktopRecommended?: boolean;
  featured?: boolean;
  /** 展示用评分（0~5） */
  rating: number;
  /** 展示用热度 */
  heat: number;
  sortWeight: number;
  version: string;
  online: boolean;
}

/* ------------------------------------------------------------------ */
/* 宿主 ↔ 游戏桥接协议                                                  */
/* ------------------------------------------------------------------ */

export const GAME_BRIDGE_VERSION = 1 as const;

export type PlayState = "menu" | "playing" | "paused" | "over";

export type GameQuality = "low" | "mid" | "high";

export interface HostSettings {
  muted: boolean;
  quality: GameQuality;
  /** 界面语言；宿主在 init / setLocale 中下发给游戏，用于游戏内文案国际化 */
  locale: Locale;
}

export interface GameResult {
  score: number;
  isRecord: boolean;
  extra?: Record<string, number>;
}

export type HostCommand =
  | { type: "init"; settings: HostSettings; save?: unknown }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "restart" }
  | { type: "nextLevel" }
  | { type: "setMute"; muted: boolean }
  | { type: "setLocale"; locale: Locale }
  | { type: "restore"; data: unknown }
  | {
      type: "adResult";
      requestId: string;
      placement: AdPlacement;
      completed: boolean;
      rewardToken?: string;
    };

export type GameEvent =
  | { type: "ready"; gameId: string }
  | { type: "state"; state: PlayState }
  | { type: "score"; score: number; best?: number; extra?: Record<string, number> }
  | { type: "gameOver"; result: GameResult }
  | { type: "save"; data: unknown }
  | { type: "requestAd"; requestId: string; placement: AdPlacement }
  | { type: "share"; payload: { score: number; extra?: Record<string, number> } }
  | { type: "error"; message: string };

export interface GameEnvelope {
  __fungame: typeof GAME_BRIDGE_VERSION;
  dir: "toHost";
  gameId: string;
  event: GameEvent;
}

export interface HostEnvelope {
  __fungame: typeof GAME_BRIDGE_VERSION;
  dir: "toGame";
  command: HostCommand;
}

export function isGameEnvelope(data: unknown): data is GameEnvelope {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Partial<GameEnvelope>;
  return d.__fungame === GAME_BRIDGE_VERSION && d.dir === "toHost" && typeof d.event === "object";
}

export function isHostEnvelope(data: unknown): data is HostEnvelope {
  if (typeof data !== "object" || data === null) return false;
  const d = data as Partial<HostEnvelope>;
  return d.__fungame === GAME_BRIDGE_VERSION && d.dir === "toGame" && typeof d.command === "object";
}

/* ------------------------------------------------------------------ */
/* 平台与设置                                                          */
/* ------------------------------------------------------------------ */

export type PlatformName = "web" | "tauri" | "android" | "ios";

export interface AppSettings {
  muted: boolean;
  sfx: boolean;
  vibrate: boolean;
  quality: GameQuality;
  showRotateHint: boolean;
  locale: Locale;
}

export const DEFAULT_SETTINGS: AppSettings = {
  muted: false,
  sfx: true,
  vibrate: true,
  quality: "high",
  showRotateHint: true,
  locale: "zh",
};

/* ------------------------------------------------------------------ */
/* 身份 / 奖励 / 存档 / 排行 / 广告 / 分享 / 海报                          */
/* ------------------------------------------------------------------ */

export interface Identity {
  userId: string;
  nickname: string;
  inviteCode: string;
  createdAt: number;
  bound: boolean;
}

export interface RecentPlay {
  gameId: string;
  playedAt: number;
  playCount: number;
}

export interface SaveRecord {
  gameId: string;
  data: unknown;
  revision: number;
  updatedAt: number;
  syncedAt?: number;
}

export interface ScoreSubmission {
  gameId: string;
  score: number;
  extra?: Record<string, number>;
  playedAt?: number;
}

export interface ScoreSubmitResult {
  accepted: boolean;
  rank: number;
  best: number;
  isRecord: boolean;
}

export type LeaderboardPeriod = "daily" | "weekly" | "all";

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  nickname: string;
  score: number;
  updatedAt: number;
  isMe?: boolean;
  avatarColor?: string;
}

export type AdPlacement = "revive" | "double" | "coins" | "unlock" | "extra";

export const AD_PLACEMENT_LABEL: Record<AdPlacement, string> = {
  revive: "复活一次",
  double: "结算金币翻倍",
  coins: "领取金币",
  unlock: "解锁皮肤",
  extra: "额外奖励",
};

export const AD_PLACEMENT_LABEL_EN: Record<AdPlacement, string> = {
  revive: "Revive once",
  double: "Double result coins",
  coins: "Claim coins",
  unlock: "Unlock a skin",
  extra: "Extra reward",
};

export function getAdPlacementLabel(placement: AdPlacement, locale: Locale = "zh"): string {
  return (locale === "en" ? AD_PLACEMENT_LABEL_EN : AD_PLACEMENT_LABEL)[placement];
}

export interface AdResult {
  completed: boolean;
  rewardToken?: string;
  error?: string;
}

export interface WalletAccount {
  coins: number;
  adsWatched: number;
  invites: number;
}

export interface WalletTransaction {
  id: string;
  amount: number;
  reason: string;
  at: number;
}

export interface ShareResult {
  url: string;
  code: string;
  text: string;
  gameId: string;
}

export interface InviteRecord {
  code: string;
  invitedUserId: string;
  invitedNickname: string;
  reward: number;
  at: number;
}

export interface InviteClaimResult {
  ok: boolean;
  message: string;
  reward?: number;
}

export interface PosterData {
  gameId: string;
  gameTitle: string;
  gameSubtitle: string;
  coverUrl: string;
  accent: string;
  accent2: string;
  score: number;
  scoreUnit: string;
  isRecord: boolean;
  best: number;
  rank: number;
  nickname: string;
  inviteCode: string;
  inviteUrl: string;
  date: string;
  platform: PlatformName;
  locale: Locale;
}

export interface RemoteConfig {
  /** 首页 Banner 推荐游戏 id，按顺序 */
  featuredGameIds: string[];
  announcements: { id: string; title: string; body: string; tone: "info" | "success" | "warning" }[];
  adsEnabled: boolean;
  shareRewardCoins: number;
  adRewardCoins: number;
  dailyBaseCoins: number;
  serverMode: "mock" | "http";
}

export interface AnalyticsEvent {
  name: string;
  props?: Record<string, string | number | boolean | undefined>;
  at: number;
}
