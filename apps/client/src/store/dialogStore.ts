import { create } from "zustand";
import type { AdPlacement } from "@fungame/shared-types";

/** 全局激励广告弹层状态：AdService 的 Mock Presenter 通过这里展示模拟广告 */
interface AdState {
  opened: boolean;
  placement: AdPlacement;
  request(placement: AdPlacement): Promise<boolean>;
  finish(completed: boolean): void;
}

let pendingResolve: ((completed: boolean) => void) | null = null;

export const useAdStore = create<AdState>((set) => ({
  opened: false,
  placement: "coins",
  request(placement) {
    return new Promise<boolean>((resolve) => {
      pendingResolve = resolve;
      set({ opened: true, placement });
    });
  },
  finish(completed) {
    const resolve = pendingResolve;
    pendingResolve = null;
    set({ opened: false });
    resolve?.(completed);
  },
}));

export interface ShareDialogOptions {
  gameId?: string;
  score?: number;
  initialInvite?: string;
}

interface ShareState {
  opened: boolean;
  options: ShareDialogOptions;
  open(options?: ShareDialogOptions): void;
  close(): void;
}

export const useShareStore = create<ShareState>((set) => ({
  opened: false,
  options: {},
  open(options = {}) {
    set({ opened: true, options });
  },
  close() {
    set({ opened: false });
  },
}));
