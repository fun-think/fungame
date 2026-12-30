/** 镜头震动（trauma 模型）与动态效果偏好。 */
let trauma = 0;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function addTrauma(amount: number): void {
  if (prefersReducedMotion()) return;
  trauma = Math.min(1, Math.max(0, trauma + amount));
}

/** 按真实时间衰减，返回当前帧的震动强度（0..1） */
export function sampleTrauma(dt: number): number {
  if (trauma <= 0) return 0;
  trauma = Math.max(0, trauma - dt * 1.6);
  return trauma * trauma;
}

export function resetTrauma(): void {
  trauma = 0;
}

export function currentTrauma(): number {
  return trauma;
}
