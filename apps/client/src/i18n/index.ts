import { useMemo } from "react";
import { getGame, localizeGame, localizeGames } from "@fungame/game-registry";
import type { GameMeta, Locale } from "@fungame/shared-types";
import { useAppStore } from "../store/appStore";
import { translate, type MessageKey } from "./core";

export * from "./core";

export type TranslateFn = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** 当前界面语言（订阅设置，切换后自动重渲染） */
export function useLocale(): Locale {
  return useAppStore((s) => s.settings.locale);
}

/** 返回翻译函数与当前语言 */
export function useT(): { t: TranslateFn; locale: Locale } {
  const locale = useLocale();
  return useMemo(() => ({ locale, t: (key, vars) => translate(locale, key, vars) }), [locale]);
}

/** 本地化后的全部游戏列表 */
export function useGames(): GameMeta[] {
  const locale = useLocale();
  return useMemo(() => localizeGames(locale), [locale]);
}

/** 按 id 获取本地化后的游戏元数据 */
export function useGame(id: string | undefined): GameMeta | undefined {
  const locale = useLocale();
  return useMemo(() => {
    const game = getGame(id);
    return game ? localizeGame(game, locale) : undefined;
  }, [id, locale]);
}

/** 将已有的 GameMeta 转换为当前语言副本 */
export function useLocalizedGame(game: GameMeta | undefined): GameMeta | undefined {
  const locale = useLocale();
  return useMemo(() => (game ? localizeGame(game, locale) : undefined), [game, locale]);
}
