/** 火势网格：草地火沿风向蔓延、限时熄灭并记录焦土（纯逻辑，可单测）。 */
import { FIRE } from "./config";
import { mulberry32 } from "./math";

export interface FireCellView {
  x: number;
  z: number;
  y: number;
  life: number;
}

export interface FireGridOptions {
  minX?: number;
  minZ?: number;
  cell?: number;
  n?: number;
  burnTime?: number;
  dps?: number;
  maxActive?: number;
  windX: number;
  windZ: number;
  seed?: number;
  flammable?: (ix: number, iz: number) => boolean;
  /** 可复用的可燃掩码（世界静态数据，多个 Engine 实例共享） */
  flammableMask?: Uint8Array;
  heightAt: (x: number, z: number) => number;
}

export interface FireStepResult {
  ignited: number;
  burnedOut: number;
}

const NEIGHBORS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export class FireGrid {
  readonly minX: number;
  readonly minZ: number;
  readonly cell: number;
  readonly n: number;
  readonly burnTime: number;
  readonly dps: number;
  readonly maxActive: number;
  /** 0 = 未燃，1 = 燃烧中，2 = 焦土 */
  readonly state: Uint8Array;
  readonly t: Float32Array;
  readonly spread: Float32Array;
  private readonly flammableMask: Uint8Array;
  private readonly heightAt: (x: number, z: number) => number;
  private readonly windX: number;
  private readonly windZ: number;
  private readonly rng: () => number;
  private readonly activeSet = new Set<number>();
  private readonly burnedList: number[] = [];
  totalIgnited = 0;

  constructor(opts: FireGridOptions) {
    this.minX = opts.minX ?? FIRE.minX;
    this.minZ = opts.minZ ?? FIRE.minZ;
    this.cell = opts.cell ?? FIRE.cell;
    this.n = opts.n ?? FIRE.n;
    this.burnTime = opts.burnTime ?? FIRE.burnTime;
    this.dps = opts.dps ?? FIRE.dps;
    this.maxActive = opts.maxActive ?? FIRE.maxActive;
    this.heightAt = opts.heightAt;
    this.rng = mulberry32(opts.seed ?? 1337);
    const wl = Math.hypot(opts.windX, opts.windZ) || 1;
    this.windX = opts.windX / wl;
    this.windZ = opts.windZ / wl;
    const total = this.n * this.n;
    this.state = new Uint8Array(total);
    this.t = new Float32Array(total);
    this.spread = new Float32Array(total);
    if (opts.flammableMask && opts.flammableMask.length === total) {
      this.flammableMask = opts.flammableMask;
    } else {
      this.flammableMask = new Uint8Array(total);
      if (opts.flammable) {
        for (let iz = 0; iz < this.n; iz++) {
          for (let ix = 0; ix < this.n; ix++) {
            if (opts.flammable(ix, iz)) this.flammableMask[ix + iz * this.n] = 1;
          }
        }
      }
    }
  }

  inBounds(ix: number, iz: number): boolean {
    return ix >= 0 && iz >= 0 && ix < this.n && iz < this.n;
  }

  cellIndexAt(x: number, z: number): number {
    const ix = Math.floor((x - this.minX) / this.cell);
    const iz = Math.floor((z - this.minZ) / this.cell);
    if (!this.inBounds(ix, iz)) return -1;
    return ix + iz * this.n;
  }

  isFlammableCell(ix: number, iz: number): boolean {
    if (!this.inBounds(ix, iz)) return false;
    return this.flammableMask[ix + iz * this.n] === 1;
  }

  centerOf(idx: number): { x: number; z: number } {
    const ix = idx % this.n;
    const iz = Math.floor(idx / this.n);
    return { x: this.minX + (ix + 0.5) * this.cell, z: this.minZ + (iz + 0.5) * this.cell };
  }

  /** 点燃单个网格（仅未燃且可燃） */
  igniteCell(ix: number, iz: number): boolean {
    if (!this.inBounds(ix, iz)) return false;
    const idx = ix + iz * this.n;
    if (this.flammableMask[idx] !== 1 || this.state[idx] !== 0) return false;
    if (this.activeSet.size >= this.maxActive) return false;
    this.state[idx] = 1;
    this.t[idx] = this.burnTime * (0.85 + this.rng() * 0.3);
    this.spread[idx] = 0.25 + this.rng() * 0.45;
    this.activeSet.add(idx);
    this.totalIgnited++;
    return true;
  }

  /** 圆形范围点燃（世界坐标，单位米），返回新点燃数量 */
  igniteCircle(x: number, z: number, radius: number): number {
    const r = radius / this.cell;
    const ix0 = Math.floor((x - this.minX) / this.cell);
    const iz0 = Math.floor((z - this.minZ) / this.cell);
    const span = Math.ceil(r);
    let count = 0;
    for (let dz = -span; dz <= span; dz++) {
      for (let dx = -span; dx <= span; dx++) {
        if (dx * dx + dz * dz > r * r) continue;
        if (this.igniteCell(ix0 + dx, iz0 + dz)) count++;
      }
    }
    return count;
  }

  step(dt: number): FireStepResult {
    let ignited = 0;
    let burnedOut = 0;
    for (const idx of Array.from(this.activeSet)) {
      this.t[idx] -= dt;
      if (this.t[idx] <= 0) {
        this.state[idx] = 2;
        this.activeSet.delete(idx);
        this.burnedList.push(idx);
        burnedOut++;
        continue;
      }
      this.spread[idx] -= dt;
      if (this.spread[idx] > 0) continue;
      this.spread[idx] = FIRE.spreadMin + this.rng() * (FIRE.spreadMax - FIRE.spreadMin);
      const ix = idx % this.n;
      const iz = Math.floor(idx / this.n);
      for (const [dx, dz] of NEIGHBORS) {
        if (!this.inBounds(ix + dx, iz + dz)) continue;
        const align = dx * this.windX + dz * this.windZ;
        const chance = align > 0.5 ? 0.78 : align < -0.5 ? 0.22 : 0.5;
        if (this.rng() < chance && this.igniteCell(ix + dx, iz + dz)) ignited++;
      }
    }
    return { ignited, burnedOut };
  }

  /** 该点当前每秒受火焰伤害（不在燃烧格返回 0） */
  damageAt(x: number, z: number): number {
    const idx = this.cellIndexAt(x, z);
    if (idx < 0) return 0;
    return this.state[idx] === 1 ? this.dps : 0;
  }

  isBurningAt(ix: number, iz: number): boolean {
    if (!this.inBounds(ix, iz)) return false;
    return this.state[ix + iz * this.n] === 1;
  }

  burningCount(): number {
    return this.activeSet.size;
  }

  /** 当前燃烧格（渲染用） */
  burningCells(out: FireCellView[] = []): FireCellView[] {
    out.length = 0;
    for (const idx of this.activeSet) {
      const { x, z } = this.centerOf(idx);
      out.push({ x, z, y: this.heightAt(x, z), life: Math.max(0, Math.min(1, this.t[idx] / this.burnTime)) });
    }
    return out;
  }

  burnedIndices(): readonly number[] {
    return this.burnedList;
  }

  /** 通用可复现随机（供爆炸等调用方共享，保证测试确定性） */
  random(): number {
    return this.rng();
  }
}
