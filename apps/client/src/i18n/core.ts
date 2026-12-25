import type { Locale } from "@fungame/shared-types";
import { en, zh, type MessageKey } from "./messages";

export type { Locale, MessageKey };

let currentLocale: Locale = "zh";

/** 读取当前界面语言（供非 React 模块如 services、format 使用） */
export function getLocale(): Locale {
  return currentLocale;
}

/** 设置当前界面语言并同步 <html lang> */
export function setCurrentLocale(locale: Locale): void {
  currentLocale = locale;
  if (typeof document !== "undefined") {
    document.documentElement.lang = locale === "en" ? "en" : "zh-CN";
  }
}

/** 首次启动时根据浏览器/系统语言推断界面语言，默认中文 */
export function detectLocale(): Locale {
  if (typeof navigator === "undefined") return "zh";
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const lang of languages) {
    if (/^zh/i.test(lang)) return "zh";
    if (/^en/i.test(lang)) return "en";
  }
  return "zh";
}

export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const dict = locale === "en" ? en : zh;
  let text: string = dict[key] ?? zh[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}
