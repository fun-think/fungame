import { create } from "zustand";
import type {
  AppSettings,
  Identity,
  RecentPlay,
  RemoteConfig,
  WalletAccount,
} from "@fungame/shared-types";
import { DEFAULT_SETTINGS } from "@fungame/shared-types";
import { detectLocale, setCurrentLocale } from "../i18n/core";
import { platform, services } from "../lib/services";
import { useAdStore } from "./dialogStore";

interface AppState {
  booted: boolean;
  identity: Identity | null;
  settings: AppSettings;
  config: RemoteConfig | null;
  wallet: WalletAccount;
  bests: Record<string, number>;
  recent: RecentPlay[];
  favorites: string[];
  totalPlays: number;
  boot(): Promise<void>;
  setIdentity(identity: Identity): void;
  updateSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void>;
  refreshWallet(): Promise<void>;
  refreshProgress(): Promise<void>;
  recordPlay(gameId: string): Promise<void>;
  setBest(gameId: string, score: number): Promise<void>;
  toggleFavorite(gameId: string): Promise<string[]>;
}

let bootPromise: Promise<void> | null = null;

export const useAppStore = create<AppState>((set, get) => ({
  booted: false,
  identity: null,
  settings: { ...DEFAULT_SETTINGS },
  config: null,
  wallet: { coins: 0, adsWatched: 0, invites: 0 },
  bests: {},
  recent: [],
  favorites: [],
  totalPlays: 0,

  boot() {
    if (!bootPromise) {
      bootPromise = (async () => {
        // 让激励广告服务通过全局 Modal 展示模拟广告
        services.ads.setPresenter((placement) => useAdStore.getState().request(placement));
        const storedSettings = await platform.storage.get<Partial<AppSettings>>("settings");
        // 未设置过语言时按浏览器语言推断，并同步给 services / format 等非 React 模块
        const locale = storedSettings?.locale ?? detectLocale();
        setCurrentLocale(locale);
        const [identity, config, wallet, bests, recent, favorites, totalPlays] = await Promise.all([
          services.auth.getIdentity(),
          services.config.get().catch(() => null),
          services.wallet.getAccount(),
          services.progress.getAllBests(),
          services.progress.getRecent(8),
          services.progress.getFavorites(),
          services.progress.getTotalPlays(),
        ]);
        set({
          booted: true,
          settings: { ...DEFAULT_SETTINGS, ...(storedSettings ?? {}), locale },
          identity,
          config,
          wallet,
          bests,
          recent,
          favorites,
          totalPlays,
        });
      })().catch((err) => {
        bootPromise = null;
        console.error("[fungame] 初始化失败", err);
        set({ booted: true });
      });
    }
    return bootPromise;
  },

  setIdentity(identity) {
    set({ identity });
  },

  async updateSetting(key, value) {
    const next = { ...get().settings, [key]: value };
    if (key === "locale") setCurrentLocale(value as AppSettings["locale"]);
    set({ settings: next });
    await platform.storage.set("settings", next);
  },

  async refreshWallet() {
    const wallet = await services.wallet.getAccount();
    set({ wallet });
  },

  async refreshProgress() {
    const [bests, recent, favorites, totalPlays] = await Promise.all([
      services.progress.getAllBests(),
      services.progress.getRecent(8),
      services.progress.getFavorites(),
      services.progress.getTotalPlays(),
    ]);
    set({ bests, recent, favorites, totalPlays });
  },

  async recordPlay(gameId) {
    await services.progress.recordPlay(gameId);
    await get().refreshProgress();
  },

  async setBest(gameId, score) {
    await services.progress.setBest(gameId, score);
    const bests = await services.progress.getAllBests();
    set({ bests });
  },

  async toggleFavorite(gameId) {
    const favorites = await services.progress.toggleFavorite(gameId);
    set({ favorites });
    return favorites;
  },
}));
