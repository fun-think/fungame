/**
 * 游戏内轻量国际化：宿主在 init / setLocale 指令里下发界面语言，
 * 各游戏维护 zh / en 两份文案字典即可实时切换。
 *
 * 不使用 React，框架无关；React 游戏可用 useSyncExternalStore 包一层 hook：
 *
 *   export const i18n = createGameI18n({ zh, en });
 *   export function useT() {
 *     const locale = useSyncExternalStore(i18n.subscribe, i18n.getLocale, i18n.getLocale);
 *     return { locale, t: i18n.t };
 *   }
 */
import type { Locale } from "@fungame/shared-types";

export type GameMessageDict = Record<string, string>;

export interface GameMessages {
  zh: GameMessageDict;
  en: GameMessageDict;
}

export interface GameI18n {
  /** 当前语言（"zh" | "en"） */
  readonly getLocale: () => Locale;
  /** 切换语言并通知所有订阅者（init / setLocale 指令调用） */
  readonly setLocale: (locale: Locale) => void;
  /** 订阅语言变化，返回取消订阅函数（可直接传给 useSyncExternalStore） */
  readonly subscribe: (listener: () => void) => () => void;
  /** 取文案：{name} 占位符会被 vars 替换；缺键时依次回退 en / zh / key 本身 */
  readonly t: (key: string, vars?: Record<string, string | number>) => string;
  readonly has: (key: string) => boolean;
}

/** 独立运行（非宿主内嵌）时的初始语言：?locale=zh|en → 本地保存 → 浏览器语言 → 默认 zh */
export function detectInitialLocale(): Locale {
  if (typeof window !== "undefined") {
    try {
      const query = new URLSearchParams(window.location.search).get("locale");
      if (query === "en" || query === "zh") return query;
      const saved = window.localStorage?.getItem("fungame.locale");
      if (saved === "en" || saved === "zh") return saved;
      const nav = (window.navigator?.language ?? "").toLowerCase();
      if (nav.startsWith("zh")) return "zh";
      if (nav) return "en";
    } catch {
      // 隐私模式等环境访问 localStorage 可能抛错
    }
  }
  return "zh";
}

export function createGameI18n(messages: GameMessages): GameI18n {
  let locale: Locale = detectInitialLocale();
  const listeners = new Set<() => void>();

  const t = (key: string, vars?: Record<string, string | number>): string => {
    let text = messages[locale][key] ?? messages.en[key] ?? messages.zh[key] ?? key;
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.split(`{${name}}`).join(String(value));
      }
    }
    return text;
  };

  return {
    getLocale: () => locale,
    setLocale: (next) => {
      if (next !== "zh" && next !== "en") return;
      if (next === locale) return;
      locale = next;
      for (const listener of listeners) {
        try {
          listener();
        } catch (err) {
          console.error("[fungame-sdk] locale listener error", err);
        }
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    t,
    has: (key) => key in messages[locale] || key in messages.en || key in messages.zh,
  };
}
