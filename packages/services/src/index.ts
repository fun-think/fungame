import type { PlatformAdapter } from "@fungame/platform";
import type { Locale } from "@fungame/shared-types";
import { createHttpServices } from "./http";
import { createMockServices } from "./mock";
import type { Services } from "./types";

export * from "./types";
export { createMockServices } from "./mock";
export { createHttpServices } from "./http";
export { renderPoster, posterFileName } from "./poster";
export { buildShareText } from "./share-text";

export interface CreateServicesOptions {
  /** mock（默认，零后端）或 http（对接 apps/server） */
  mode?: "mock" | "http";
  apiBaseUrl?: string;
  shareBaseUrl?: string;
  /** 读取当前界面语言，用于生成本地化的 Mock 文案 */
  getLocale?: () => Locale;
}

export function createServices(platform: PlatformAdapter, options: CreateServicesOptions = {}): Services {
  if (options.mode === "http" && options.apiBaseUrl) {
    return createHttpServices(options.apiBaseUrl, platform, {
      shareBaseUrl: options.shareBaseUrl,
      getLocale: options.getLocale,
    });
  }
  return createMockServices(platform, { shareBaseUrl: options.shareBaseUrl, getLocale: options.getLocale });
}