import type { PlatformName } from "@fungame/shared-types";

export interface PlatformInfo {
  name: PlatformName;
  appVersion: string;
  os: string;
  arch: string;
  userAgent: string;
}

export interface SaveImageResult {
  ok: boolean;
  path?: string;
  via: "download" | "tauri" | "failed";
  message?: string;
}

export interface PlatformStorage {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface ShareInput {
  title: string;
  text: string;
  url?: string;
  blob?: Blob;
  filename?: string;
}

export interface PlatformAdapter {
  readonly name: PlatformName;
  readonly isNative: boolean;
  readonly storage: PlatformStorage;
  getDeviceId(): Promise<string>;
  getInfo(): Promise<PlatformInfo>;
  share(input: ShareInput): Promise<boolean>;
  vibrate(pattern: number | number[]): void;
  toggleFullscreen(element?: HTMLElement | null): Promise<boolean>;
  saveImage(blob: Blob, filename: string): Promise<SaveImageResult>;
  openExternal(url: string): Promise<void>;
  copyText(text: string): Promise<boolean>;
}

const STORAGE_PREFIX = "fungame:";

function getLocalStorage(): Storage | null {
  try {
    const probe = "__fungame_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

const memoryStore = new Map<string, string>();

function readRaw(key: string): string | null {
  const ls = getLocalStorage();
  if (ls) return ls.getItem(STORAGE_PREFIX + key);
  return memoryStore.get(key) ?? null;
}

function writeRaw(key: string, value: string): void {
  const ls = getLocalStorage();
  if (ls) {
    ls.setItem(STORAGE_PREFIX + key, value);
  } else {
    memoryStore.set(key, value);
  }
}

function removeRaw(key: string): void {
  const ls = getLocalStorage();
  if (ls) ls.removeItem(STORAGE_PREFIX + key);
  else memoryStore.delete(key);
}

const storage: PlatformStorage = {
  async get<T>(key: string): Promise<T | null> {
    const raw = readRaw(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  async set<T>(key: string, value: T): Promise<void> {
    writeRaw(key, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    removeRaw(key);
  },
};

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 继续尝试降级方案
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("读取文件失败"));
    reader.readAsDataURL(blob);
  });
}

class WebPlatformAdapter implements PlatformAdapter {
  readonly name: PlatformName = "web";
  readonly isNative: boolean = false;
  readonly storage = storage;

  async getDeviceId(): Promise<string> {
    let id = await storage.get<string>("deviceId");
    if (!id) {
      id = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await storage.set("deviceId", id);
    }
    return id;
  }

  async getInfo(): Promise<PlatformInfo> {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    return {
      name: this.name,
      appVersion: "0.1.0",
      os: /Windows/i.test(ua) ? "Windows" : /Android/i.test(ua) ? "Android" : /Mac OS X|Macintosh/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "Unknown",
      arch: "web",
      userAgent: ua,
    };
  }

  async share(input: ShareInput): Promise<boolean> {
    const text = input.url ? `${input.text} ${input.url}` : input.text;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        if (input.blob && typeof navigator.canShare === "function") {
          const file = new File([input.blob], input.filename ?? "share.png", { type: input.blob.type || "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ title: input.title, text: input.text, files: [file] });
            return true;
          }
        }
        await navigator.share({ title: input.title, text: input.text, url: input.url });
        return true;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return false;
    }
    return copyToClipboard(text);
  }

  vibrate(pattern: number | number[]): void {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // 忽略不支持震动的环境
    }
  }

  async toggleFullscreen(element?: HTMLElement | null): Promise<boolean> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return false;
      }
      const target = element ?? document.documentElement;
      await target.requestFullscreen();
      return true;
    } catch {
      return false;
    }
  }

  async saveImage(blob: Blob, filename: string): Promise<SaveImageResult> {
    triggerDownload(blob, filename);
    return { ok: true, via: "download" };
  }

  async openExternal(url: string): Promise<void> {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async copyText(text: string): Promise<boolean> {
    return copyToClipboard(text);
  }
}

class TauriPlatformAdapter extends WebPlatformAdapter {
  override readonly name: PlatformName = "tauri";
  override readonly isNative: boolean = true;

  override async getInfo(): Promise<PlatformInfo> {
    const base = await super.getInfo();
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const info = await invoke<{ os: string; arch: string; version: string }>("platform_info");
      return {
        name: this.name,
        appVersion: info.version || base.appVersion,
        os: info.os || base.os,
        arch: info.arch || base.arch,
        userAgent: base.userAgent,
      };
    } catch {
      return { ...base, name: this.name };
    }
  }

  override async saveImage(blob: Blob, filename: string): Promise<SaveImageResult> {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const dataBase64 = await blobToBase64(blob);
      const path = await invoke<string>("save_poster", { filename, dataBase64 });
      return { ok: true, path, via: "tauri" };
    } catch (err) {
      const fallback = await super.saveImage(blob, filename);
      return { ...fallback, message: String(err) };
    }
  }

  override async openExternal(url: string): Promise<void> {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_external", { url });
    } catch {
      await super.openExternal(url);
    }
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);
}

export function createPlatformAdapter(): PlatformAdapter {
  if (isTauriRuntime()) return new TauriPlatformAdapter();
  return new WebPlatformAdapter();
}
