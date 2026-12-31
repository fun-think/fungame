import { createPlatformAdapter } from "@fungame/platform";
import { createServices } from "@fungame/services";
import { getLocale } from "../i18n/core";

/** 全局唯一平台适配器（Web / Tauri） */
export const platform = createPlatformAdapter();

const shareBaseUrl = platform.isNative
  ? "https://fungame.app/"
  : `${window.location.origin}${window.location.pathname}`;

const env = import.meta.env;
const mode = (env.VITE_SERVICES_MODE as "mock" | "http" | undefined) ?? "mock";
const apiBaseUrl = env.VITE_API_BASE as string | undefined;

export const services = createServices(platform, { mode, apiBaseUrl, shareBaseUrl, getLocale });

/** 资源路径：相对 shell 根，兼容 Web 子路径与 Tauri 协议 */
export function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || "./";
  const clean = relativePath.replace(/^\/+/, "");
  return `${base}${clean}`;
}

/** Hero 大图：无文字主视觉（covers/<id>.hero.jpg），避免封面上的标题与页面文案重叠 */
export function heroUrl(cover: string): string {
  const stem = cover.replace(/\.en\.jpg$/i, "").replace(/\.jpe?g$/i, "");
  return assetUrl(`${stem}.hero.jpg`);
}

export { posterFileName } from "@fungame/services";
