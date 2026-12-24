import type { PlatformAdapter } from "@fungame/platform";
import { createHttpServices } from "./http";
import { createMockServices } from "./mock";
import type { Services } from "./types";

export * from "./types";
export { createMockServices } from "./mock";
export { createHttpServices } from "./http";
export { renderPoster, posterFileName } from "./poster";

export interface CreateServicesOptions {
  /** mock（默认，零后端）或 http（对接 apps/server） */
  mode?: "mock" | "http";
  apiBaseUrl?: string;
  shareBaseUrl?: string;
}

export function createServices(platform: PlatformAdapter, options: CreateServicesOptions = {}): Services {
  if (options.mode === "http" && options.apiBaseUrl) {
    return createHttpServices(options.apiBaseUrl, platform, { shareBaseUrl: options.shareBaseUrl });
  }
  return createMockServices(platform, { shareBaseUrl: options.shareBaseUrl });
}