/** 镜头手感（不经过 React）：创伤震屏、FOV 冲击、落地下沉。 */

export const MAX_TRAUMA_OFFSET = 0.42;
export const MAX_TRAUMA_ROLL = 0.07;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 确定性值噪声 [-1, 1] */
export function pseudoNoise(t: number, seed: number): number {
  const x = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

class Feel {
  trauma = 0;
  time = 0;
  fovPunch = 0;
  /** 镜头额外下沉（落地 / 受击） */
  dip = 0;
  dipVel = 0;

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  punchFov(degrees: number): void {
    this.fovPunch = Math.min(10, this.fovPunch + degrees);
  }

  kickDip(amount: number): void {
    this.dipVel -= amount;
  }

  update(delta: number): void {
    this.time += delta;
    this.trauma = Math.max(0, this.trauma - 1.7 * delta);
    if (this.fovPunch > 0.001) {
      this.fovPunch *= Math.exp(-delta / 0.22);
      if (this.fovPunch < 0.001) this.fovPunch = 0;
    }
    // 阻尼弹簧回正
    const k = 90;
    const c = 13;
    this.dipVel += (-k * this.dip - c * this.dipVel) * delta;
    this.dip += this.dipVel * delta;
    if (Math.abs(this.dip) < 0.0005 && Math.abs(this.dipVel) < 0.002) {
      this.dip = 0;
      this.dipVel = 0;
    }
  }

  reset(): void {
    this.trauma = 0;
    this.fovPunch = 0;
    this.dip = 0;
    this.dipVel = 0;
  }
}

export const feel = new Feel();
