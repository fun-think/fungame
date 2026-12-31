/** 轻量“手感”模块：创伤震屏、主题色闪光，由 session 写入、相机与 UI 读取。 */

export interface FlashInfo {
  id: number;
  kind: "hit" | "star" | "bolt" | "boost" | "finish" | "pad" | "roulette";
}

export const feel = {
  trauma: 0,
  flash: null as FlashInfo | null,
  flashId: 0,
  time: 0,
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, Math.max(this.trauma, amount));
  },
  flashScreen(kind: FlashInfo["kind"]): void {
    this.flash = { id: ++this.flashId, kind };
  },
  reset(): void {
    this.trauma = 0;
  },
};

export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}
