import { describe, it, expect } from "vitest";
import { type Board, create as createEmpty, idx, size } from "../../game/board";
import type { MatchLine } from "../../game/match";
import { Color } from "three";
import { mulberry32 } from "../../game/rng";
import { LAYER_MS } from "../../state/store";
import { GEM_KINDS } from "../../three/gems";
import {
  AXES,
  BAR_BASE_GAIN,
  BAR_CAPACITY,
  BAR_END_PAD,
  BAR_GAIN_MAX,
  BAR_LIFE_MS,
  BAR_SHIMMER,
  BAR_THICKNESS,
  type BarPlan,
  type FxPlan,
  FLASH_ATTACK_MS,
  FPS_CONFIRM_MS,
  FPS_MIN_SAMPLES,
  FPS_MIN_VERDICT_SAMPLES,
  FPS_STALL_MS,
  FPS_TARGET,
  FPS_WARMUP_MS,
  FPS_WINDOW_MS,
  PARTICLE_CAP,
  PARTICLE_CAP_DEGRADED,
  PARTICLE_GAIN_MAX,
  PARTICLE_GAIN_MIN,
  PARTICLE_LIFE_MS,
  PARTICLES_PER_CELL,
  axisIndex,
  barAxisExtent,
  barGain,
  barShimmer,
  createBurst,
  createFpsWindow,
  createPerfWatch,
  flashEnvelope,
  fxPlan,
  invalidatePerfWatch,
  isDegraded,
  isWarmupDone,
  lightTintOf,
  markDegraded,
  particleCount,
  particleFade,
  planBars,
  pushFrame,
  resetFpsWindow,
  seedBurst,
  shouldDegrade,
  watchFrame,
  windowMeanFps,
  writeBarScale,
  writeBurst,
} from "../../three/fxLogic";

/**
 * Task 18 唯一能脱离 WebGL 钉住的那一半：**亮度、寿命、粒子配额、FPS 窗、减弱动效的取舍**。
 * 这些数在浏览器里全是「看起来对不对」，没有人能看出「第 4 层连锁比第 3 层暗了 0.2」或者
 * 「窗口其实只有 1.2 秒」，所以按本仓库的规矩在 node 里逐字钉死（字面量手算，不把实现的式子重抄一遍）。
 *
 * 顺序敏感的一处：`fxLogic` 的降级标志是**模块级**的（那是「一次页面会话只降一次」的实现），
 * vitest 每个测试文件一份模块实例，因此下面只有 `markDegraded` 那一条会翻它，
 * 需要「未降级」状态的断言全部排在它前面（见 `describe("降级标志的一次性语义")` 的注释）。
 */

/** 4×4×4 的空盘：光条/碎片的几何只依赖 w/h/d，内容无所谓。 */
const board4 = (): Board => createEmpty({ w: 4, h: 4, d: 4, typeCount: 4 });

/* ------------------------------------------------------------------ bloom 门槛的独立复算

 `REC709` / `BLOOM_THRESHOLD` / `BLOOM_SMOOTHING` 与 `luma` / `bloomMask` **故意不 import `fxLogic`
 的任何东西**（只有下面的 `barRgb` 例外：它的职责就是把组件那条写入链复现出来）：门槛这套语义是库的、
 不是本仓库的，所以测试必须自带一份逐字来自安装版源码的复算，才真的查得出「实现算的是不是亮度」——
 直接 import 实现的常量的话，实现算错了测试会跟着一起错。
 逐字出处（都是本仓库 `node_modules` 里读到的行，不是记忆）：

 - `l = luminance(texel.rgb)`：`postprocessing/build/index.js:3486`（`LuminanceMaterial` 的 fragment）
 - `mask = smoothstep(threshold, threshold + smoothing, l)`：同文件 `:3490`；`COLOR` 分支输出
   `texel * mask`（`:3493`），而 mipmapBlur 就是把这张 mask 当输入（`BloomEffect.update`，`:4335-4341`）
 - `luminance()` = `dot(vec3(0.2126, 0.7152, 0.0722), rgb)`：`three/build/three.module.js:6104-6118`
   的 `getLuminanceFunction`，系数取自工作色空间（`three/build/three.core.js:6767-6771` → `:6819` →
   `REC709_LUMINANCE_COEFFICIENTS`，同文件 `:6808`）。**是加权和，不是最大分量。**
 - `threshold = 1.0` 是 brief 逐字给的那个 prop；`smoothing = 0.03` 是库默认
   （`postprocessing/build/index.js:4128`），`Effects.tsx` 没有覆盖它。
 */
const REC709 = [0.2126, 0.7152, 0.0722] as const;
const BLOOM_THRESHOLD = 1.0;
const BLOOM_SMOOTHING = 0.03;

/** 线性 RGB → REC709 相对亮度。bloom 眼里只有这个数。 */
const luma = (r: number, g: number, b: number) => REC709[0] * r + REC709[1] * g + REC709[2] * b;

/** 这一像素能拿到多少辉光：0 = 一点都不亮，1 = 整份颜色进亮度金字塔。 */
function bloomMask(l: number): number {
  const x = Math.min(1, Math.max(0, (l - BLOOM_THRESHOLD) / BLOOM_SMOOTHING));
  return x * x * (3 - 2 * x);
}

/**
 * 光条一帧真正写进 `instanceColor` 的 RGB —— 与 `ClearFx.tsx` 的 `useFrame` 同一串乘法
 * （`lightTintOf(...).multiplyScalar(barShimmer(gain, phase, true) * env)`），包络默认取峰值 1。
 */
function barRgb(type: number, chain: number, shimmerPhase: number, env = 1): [number, number, number] {
  const c = new Color();
  lightTintOf(type, c).multiplyScalar(barShimmer(barGain(chain), shimmerPhase, true) * env);
  return [c.r, c.g, c.b];
}

/** 六种宝石色，外加类型越界时回落用的纯白（`-1`）。 */
const FX_TYPES: readonly number[] = [...GEM_KINDS.map((_, i) => i), -1];
/** 抖动的两个极端相位：`sin(±π/2) = ±1` ⇒ 峰值 +12% / 谷值 −12%（`phase = 0` 就是标称值）。 */
const SHIMMER_PEAK = Math.PI / 2;
const SHIMMER_TROUGH = -Math.PI / 2;

describe("常量与合同的锚点", () => {
  it("brief 定死的数字一个都不许漂", () => {
    expect(PARTICLE_CAP).toBe(240);
    expect(PARTICLE_CAP_DEGRADED).toBe(120);
    expect(FPS_WINDOW_MS).toBe(2000);
    expect(FPS_TARGET).toBe(40);
    expect(BAR_LIFE_MS).toBe(240); // spec §7.4 的 clear 相
  });

  it("碎片寿命短于一层呈现时长，否则下一层的重置会硬切掉还活着的碎片", () => {
    expect(PARTICLE_LIFE_MS).toBeLessThan(LAYER_MS);
    expect(PARTICLE_LIFE_MS).toBeGreaterThan(BAR_LIFE_MS); // 碎片要活过光条，盖住塌落那一段
  });

  it("亮度阶梯的两端：第 1 层的亮度低于门槛，第 2 层高于门槛（逐色验算在下面那个 describe）", () => {
    // `barGain` 的返回值**就是写进缓冲的 REC709 亮度**（底色被归一到亮度 1），所以这两条比较
    // 直接就是「第 1 层不发光 / 第 2 层发光」。这里只是**锚点**（防止有人把整条阶梯搬过线），
    // 真正的证据在下面 `亮度阶梯 vs bloom 门槛` 那个 describe：那里逐色按 REC709 复算亮度与 mask。
    expect(BAR_BASE_GAIN).toBeLessThan(BLOOM_THRESHOLD);
    expect(barGain(1)).toBeLessThan(BLOOM_THRESHOLD);
    expect(barGain(2)).toBeGreaterThan(BLOOM_THRESHOLD);
  });

  it("轴向顺序与 game/board 的 LINE_AXIS 同序", () => {
    expect(AXES).toEqual(["x", "y", "z"]);
    expect(axisIndex("x")).toBe(0);
    expect(axisIndex("y")).toBe(1);
    expect(axisIndex("z")).toBe(2);
  });
});

/**
 * 消除表现到底发不发光 —— Task 18 唯一一条「画面上的承诺」，所以按**亮度**逐色验算，
 * 而不是按标量增益（旧版本在这里断言 `barGain(1) > 1` 并称之为「越过门槛」，那是分量思维：
 * 门槛量的是 `dot(vec3(0.2126,0.7152,0.0722), rgb)`，蓝分量顶到 1 也才 0.0722 的亮度）。
 */
describe("亮度阶梯 vs bloom 门槛（REC709 亮度，不是颜色分量）", () => {
  it("FX 底色一律被归一到亮度 1（六种宝石色 + 越界回落的纯白）", () => {
    const c = new Color();
    for (const t of FX_TYPES) {
      lightTintOf(t, c);
      expect(luma(c.r, c.g, c.b)).toBeCloseTo(1, 10);
    }
  });

  it("归一只改亮度，不改色相：三分量比例与原宝石色一致", () => {
    const gem = new Color();
    const tint = new Color();
    for (const t of GEM_KINDS.map((_, i) => i)) {
      gem.set(GEM_KINDS[t].hex);
      lightTintOf(t, tint);
      expect(tint.r / tint.b).toBeCloseTo(gem.r / gem.b, 9);
      expect(tint.g / tint.b).toBeCloseTo(gem.g / gem.b, 9);
      // 只是整体除一个标量 ⇒ 「增益」与色相无关，这正是归一的全部目的
      expect(luma(tint.r, tint.g, tint.b)).toBeCloseTo(1, 10);
    }
  });

  it("第 1 层（绝大多数消除）**不发光**：连抖动峰值都留在门槛 1.0 之下", () => {
    for (const t of FX_TYPES) {
      const nominal = luma(...barRgb(t, 1, 0));
      const peak = luma(...barRgb(t, 1, SHIMMER_PEAK)); // 抖动最亮那一瞬 = 0.85 × 1.12
      expect(nominal).toBeCloseTo(0.85, 10);
      expect(peak).toBeLessThan(BLOOM_THRESHOLD);
      expect(peak).toBeGreaterThan(0.9); // 仍然是条很亮的带子，只是不进辉光
      expect(bloomMask(peak)).toBe(0);
    }
  });

  it("第 2 层起六种颜色**全部**过门槛，连抖动谷值都在 1.0 之上（mask 恒为 1）", () => {
    for (const t of FX_TYPES) {
      for (const chain of [2, 3, 4, 5, 12]) {
        const trough = luma(...barRgb(t, chain, SHIMMER_TROUGH)); // 抖动最暗那一瞬
        expect(trough).toBeGreaterThan(BLOOM_THRESHOLD);
        expect(bloomMask(trough)).toBe(1);
      }
    }
  });

  it("连锁越高越亮（spec §8）：同一种颜色逐层单调变亮，第 5 层起封顶", () => {
    for (const t of FX_TYPES) {
      let prev = 0;
      for (const chain of [1, 2, 3, 4, 5]) {
        const l = luma(...barRgb(t, chain, 0));
        expect(l).toBeGreaterThan(prev);
        prev = l;
      }
      expect(luma(...barRgb(t, 5, 0))).toBeCloseTo(BAR_GAIN_MAX, 10);
      expect(luma(...barRgb(t, 40, 0))).toBeCloseTo(BAR_GAIN_MAX, 10); // 封顶不许漂
      // 包络归零（起振前 / 闪完）时连亮度都归零，辉光不会留在盘上
      expect(luma(...barRgb(t, 5, 0, 0))).toBe(0);
    }
  });

  it("包络尾段确实回到门槛之下（不然一整个 clear 相全在发光，连锁就没有主次了）", () => {
    for (const t of FX_TYPES) {
      // env = 0.3 时亮度 0.3 × 2.65 = 0.795 < 1 ⇒ mask 0
      const l = luma(...barRgb(t, 5, 0, 0.3));
      expect(l).toBeLessThan(BLOOM_THRESHOLD);
      expect(bloomMask(l)).toBe(0);
    }
  });

  it("同一个增益换任何色号都给出同一个亮度（分量写法会漏掉蓝/橙红/紫/粉，亮度写法不会）", () => {
    const peaks = FX_TYPES.map((t) => luma(...barRgb(t, 3, 0)));
    for (const p of peaks) expect(p).toBeCloseTo(peaks[0], 10);
    // 对照：旧写法（原色 × 分量倍数 1.85）在真实色板上给的是 0.60 / 0.60 / 0.68 / 0.73 / 1.08 / 1.18
    // 六种亮度，四种过不了线；归一之后六个色号只剩这一个数。
    expect(peaks[0]).toBeCloseTo(1.75, 10);
  });
});

describe("碎片亮度 vs bloom 门槛", () => {
  it("碎片出生就过门槛（六种颜色都是），半衰期之后掉回门槛之下", () => {
    const b = board4();
    const cell = idx(b, 1, 1, 1);
    const scripted = (seq: readonly number[]) => {
      let i = 0;
      return () => seq[i++ % seq.length];
    };
    for (const t of GEM_KINDS.map((_, i) => i)) {
      for (const brightness of [0, 1]) {
        // 每片吃 4 个随机数（u, v, w, 亮度），第 4 个 0 → 下限，1 → 上限
        const burst = createBurst(PARTICLE_CAP);
        seedBurst(burst, b, [cell], [t], 1, 1.35, scripted([0.5, 0, 0, brightness]), PARTICLE_CAP);
        expect(burst.count).toBe(PARTICLES_PER_CELL);
        const born = luma(burst.color[0], burst.color[1], burst.color[2]);
        expect(born).toBeCloseTo(brightness === 0 ? PARTICLE_GAIN_MIN : PARTICLE_GAIN_MAX, 5);
        expect(bloomMask(born)).toBe(1); // 出生那几十毫秒真的发光
        const pos = new Float32Array(burst.count * 3);
        const col = new Float32Array(burst.count * 3);
        writeBurst(pos, col, burst, 210, PARTICLE_LIFE_MS); // 半衰期：fade = 0.25
        const cooled = luma(col[0], col[1], col[2]);
        expect(cooled).toBeLessThan(BLOOM_THRESHOLD);
        expect(bloomMask(cooled)).toBe(0);
      }
    }
  });
});

describe("barGain", () => {
  it("连锁 1..5 逐档手算，第 5 档起夹在上限", () => {
    expect(barGain(1)).toBeCloseTo(0.85, 10);
    expect(barGain(2)).toBeCloseTo(1.3, 10);
    expect(barGain(3)).toBeCloseTo(1.75, 10);
    expect(barGain(4)).toBeCloseTo(2.2, 10);
    expect(barGain(5)).toBe(BAR_GAIN_MAX); // 0.85 + 4·0.45 = 2.65 = 上限本身
    expect(barGain(40)).toBe(BAR_GAIN_MAX);
  });

  it("单调不降，且任何层号都不会把亮度乘成 0 或 NaN", () => {
    let prev = 0;
    for (let c = 1; c <= 40; c++) {
      const g = barGain(c);
      expect(g).toBeGreaterThanOrEqual(prev);
      expect(Number.isFinite(g)).toBe(true);
      prev = g;
    }
    // 坏输入按第 1 层算（换关那一帧 chainShown 刚归零，负数 / NaN 都可能读到）
    expect(barGain(0)).toBe(BAR_BASE_GAIN);
    expect(barGain(-7)).toBe(BAR_BASE_GAIN);
    expect(barGain(Number.NaN)).toBe(BAR_BASE_GAIN);
    expect(barGain(Number.POSITIVE_INFINITY)).toBe(BAR_BASE_GAIN);
  });
});

describe("flashEnvelope", () => {
  it("起振段线性、40ms 处正好满亮", () => {
    expect(flashEnvelope(0, BAR_LIFE_MS)).toBe(0);
    expect(flashEnvelope(20, BAR_LIFE_MS)).toBeCloseTo(0.5, 10);
    expect(flashEnvelope(FLASH_ATTACK_MS, BAR_LIFE_MS)).toBeCloseTo(1, 10);
  });

  it("衰减段手算：中点 0.5^1.7", () => {
    // rest = (240-140)/(240-40) = 0.5 → 0.5^1.7 = 0.30781
    expect(flashEnvelope(140, BAR_LIFE_MS)).toBeCloseTo(0.30781, 4);
    // 单调下降（尾巴收得干脆，不拖尾）
    expect(flashEnvelope(60, BAR_LIFE_MS)).toBeGreaterThan(flashEnvelope(120, BAR_LIFE_MS));
    expect(flashEnvelope(120, BAR_LIFE_MS)).toBeGreaterThan(flashEnvelope(200, BAR_LIFE_MS));
  });

  it("寿命之外一律 0，坏输入也一律 0", () => {
    expect(flashEnvelope(BAR_LIFE_MS, BAR_LIFE_MS)).toBe(0);
    expect(flashEnvelope(9999, BAR_LIFE_MS)).toBe(0);
    expect(flashEnvelope(-5, BAR_LIFE_MS)).toBe(0);
    expect(flashEnvelope(Number.NaN, BAR_LIFE_MS)).toBe(0);
    expect(flashEnvelope(10, Number.NaN)).toBe(0);
    expect(flashEnvelope(10, 0)).toBe(0);
  });

  it("寿命短到装不下上升沿时退化成对称三角：仍满足「0 起、0 止、峰值 1」，也不留除零", () => {
    expect(flashEnvelope(0, 20)).toBe(0);
    expect(flashEnvelope(5, 20)).toBeCloseTo(0.5, 10);
    expect(flashEnvelope(10, 20)).toBeCloseTo(1, 10);
    expect(flashEnvelope(15, 20)).toBeCloseTo(0.5, 10);
    expect(flashEnvelope(20, 20)).toBe(0);
    // 主路径在 life === FLASH_ATTACK_MS 处会除以 0，这一档正是接住它的
    expect(flashEnvelope(FLASH_ATTACK_MS * 0.5, FLASH_ATTACK_MS)).toBeCloseTo(1, 10);
    expect(flashEnvelope(0, FLASH_ATTACK_MS)).toBe(0);
  });

  it("两条分支的不变量都对：任何寿命下 0 起、峰值 1、终点 0", () => {
    for (const life of [10, 39, 40, 41, 120, BAR_LIFE_MS, 3000]) {
      expect(flashEnvelope(0, life)).toBe(0);
      expect(flashEnvelope(life, life)).toBe(0);
      expect(flashEnvelope(life * 0.5, life)).toBeGreaterThan(0);
      const peak = Math.max(...Array.from({ length: 200 }, (_, i) => flashEnvelope((i / 200) * life, life)));
      // 峰值 ≈ 1 且**永不超过** 1：亮度上限就是 fxPlan 给的 gain，包络不许再往上顶
      // （采样点未必正好落在起振末端，所以是「接近」而不是逐字相等）
      expect(peak).toBeGreaterThan(0.98);
      expect(peak).toBeLessThanOrEqual(1 + 1e-12);
    }
  });
});

describe("barShimmer", () => {
  it("关掉抖动时**原样**返回 gain：减少动效下亮度就是纯包络", () => {
    expect(barShimmer(1.85, 3.1, false)).toBe(1.85);
    expect(barShimmer(1.85, Number.NaN, false)).toBe(1.85);
  });

  it("开着抖动时夹在 ±12% 里，相位坏时退回 gain", () => {
    const lo = 1.85 * (1 - BAR_SHIMMER);
    const hi = 1.85 * (1 + BAR_SHIMMER);
    for (let p = 0; p < 7; p++) {
      const v = barShimmer(1.85, p * 1.1, true);
      expect(v).toBeGreaterThanOrEqual(lo - 1e-12);
      expect(v).toBeLessThanOrEqual(hi + 1e-12);
    }
    expect(barShimmer(1.85, Math.PI / 2, true)).toBeCloseTo(1.85 * (1 + BAR_SHIMMER), 10);
    expect(barShimmer(1.85, Number.NaN, true)).toBe(1.85);
  });
});

describe("barAxisExtent / writeBarScale", () => {
  it("沿轴长度 = 格数 × 层间距 + 两端余量", () => {
    // 3 × 1.35 + 0.3 = 4.35
    expect(barAxisExtent(3, 1.35)).toBeCloseTo(4.35, 10);
    // 6 × 2.2 + 0.3 = 13.5
    expect(barAxisExtent(6, 2.2)).toBeCloseTo(13.5, 10);
  });

  it("坏输入退化成余量本身，绝不给负缩放", () => {
    expect(barAxisExtent(0, 1.35)).toBe(BAR_END_PAD);
    expect(barAxisExtent(-3, 1.35)).toBe(BAR_END_PAD);
    expect(barAxisExtent(Number.NaN, 1.35)).toBe(BAR_END_PAD);
    expect(barAxisExtent(3, Number.NaN)).toBe(BAR_END_PAD);
    expect(barAxisExtent(3, -1)).toBe(BAR_END_PAD);
  });

  it("只有被点名的那根轴被拉长，另两轴是截面", () => {
    // out 是 Float32Array（就是写进 instance 矩阵那份），所以按 float32 的位数比
    const out = new Float32Array(6);
    writeBarScale("y", 4.35, out, 0);
    expect(out[0]).toBeCloseTo(BAR_THICKNESS, 6);
    expect(out[1]).toBeCloseTo(4.35, 6);
    expect(out[2]).toBeCloseTo(BAR_THICKNESS, 6);
    // 第二个实例写在 at=3，不碰前三个
    writeBarScale("x", 2, out, 3);
    expect(out[3]).toBeCloseTo(2, 6);
    expect(out[4]).toBeCloseTo(BAR_THICKNESS, 6);
    expect(out[5]).toBeCloseTo(BAR_THICKNESS, 6);
    expect(out[1]).toBeCloseTo(4.35, 6);
  });
});

describe("planBars", () => {
  it("轴向只问 MatchLine.axis，不按端点差猜（y 线就给 y）", () => {
    const b = board4();
    const line = {
      axis: "y" as const,
      lineIndex: 0,
      type: 2,
      length: 3,
      cells: [idx(b, 1, 0, 1), idx(b, 1, 1, 1), idx(b, 1, 2, 1)],
    };
    const plan = planBars(b, [line], BAR_CAPACITY);
    expect(plan.count).toBe(1);
    expect(plan.axes[0]).toBe(1);
    expect(plan.lengths[0]).toBe(3);
    expect(plan.types[0]).toBe(2);
    // 单位坐标：x = 1-1.5 = -0.5，z = 1-1.5 = -0.5，y = (-1.5 + 0.5)/2 = -0.5
    expect(plan.centers[0]).toBeCloseTo(-0.5, 6);
    expect(plan.centers[1]).toBeCloseTo(-0.5, 6);
    expect(plan.centers[2]).toBeCloseTo(-0.5, 6);
  });

  it("x 线的中心是首末格中点，端点倒序不影响结果", () => {
    const b = board4();
    const cells = [idx(b, 0, 1, 2), idx(b, 1, 1, 2), idx(b, 2, 1, 2)];
    const fwd = planBars(b, [{ axis: "x", lineIndex: 0, type: 0, length: 3, cells }], BAR_CAPACITY);
    const rev = planBars(
      b,
      [{ axis: "x", lineIndex: 0, type: 0, length: 3, cells: [...cells].reverse() }],
      BAR_CAPACITY,
    );
    // (0,1,2) → (-1.5,-0.5,0.5)，(2,1,2) → (0.5,-0.5,0.5)，中点 (-0.5,-0.5,0.5)
    expect(fwd.centers[0]).toBeCloseTo(-0.5, 6);
    expect(fwd.centers[1]).toBeCloseTo(-0.5, 6);
    expect(fwd.centers[2]).toBeCloseTo(0.5, 6);
    expect(rev.centers[0]).toBeCloseTo(-0.5, 6);
    expect(rev.centers[1]).toBeCloseTo(-0.5, 6);
    expect(rev.centers[2]).toBeCloseTo(0.5, 6);
  });

  it("超出容量按枚举顺序截断；容量与 lines 谁小听谁的", () => {
    const b = board4();
    const lines = [0, 1, 2].map((i) => ({
      axis: "z" as const,
      lineIndex: i,
      type: i,
      length: 3,
      cells: [idx(b, 0, 0, 0), idx(b, 0, 1, 1), idx(b, 0, 2, 2)],
    }));
    const plan: BarPlan = planBars(b, lines, 2);
    expect(plan.count).toBe(2);
    expect(plan.types[0]).toBe(0);
    expect(plan.types[1]).toBe(1);
    expect(plan.centers.length).toBe(6);
    expect(planBars(b, lines, 0).count).toBe(0);
    expect(planBars(b, lines, Number.NaN).count).toBe(0);
    expect(planBars(b, undefined, BAR_CAPACITY).count).toBe(0);
    expect(planBars(b, [], BAR_CAPACITY).count).toBe(0);
  });

  it("越界格号直接丢，不描到体积外面；未知类型给 -1", () => {
    const b = board4();
    const bad: MatchLine = { axis: "x", lineIndex: 0, type: 0, length: 3, cells: [size(b) + 7, size(b) + 8] };
    const empty: MatchLine = { axis: "x", lineIndex: 0, type: 0, length: 0, cells: [] };
    const odd: MatchLine = { axis: "z", lineIndex: 0, type: 99, length: 1, cells: [idx(b, 0, 0, 0)] };
    const plan = planBars(b, [bad, empty, odd], BAR_CAPACITY);
    expect(plan.count).toBe(1);
    expect(plan.types[0]).toBe(-1); // 99 不在色板里 → 渲染侧回落白色
    expect(plan.lengths[0]).toBe(1);
  });

  it("容量给足时也不会为超出 BAR_CAPACITY 的线新配槽位（不重建资源的依据）", () => {
    const b = board4();
    const many = Array.from({ length: BAR_CAPACITY * 3 }, (_, i) => ({
      axis: "x" as const,
      lineIndex: i,
      type: 0,
      length: 3,
      cells: [idx(b, 0, 0, 0), idx(b, 1, 0, 0), idx(b, 2, 0, 0)],
    }));
    const plan = planBars(b, many, BAR_CAPACITY);
    expect(plan.count).toBe(BAR_CAPACITY);
    expect(plan.centers.length).toBe(BAR_CAPACITY * 3);
  });
});

describe("particleCount", () => {
  it("每格 6 片起步，连锁每深一层每格多一片", () => {
    expect(PARTICLES_PER_CELL).toBe(6);
    expect(particleCount(3, 1, PARTICLE_CAP)).toBe(18);
    expect(particleCount(3, 4, PARTICLE_CAP)).toBe(27); // 3 × (6 + 3)
    expect(particleCount(1, 1, PARTICLE_CAP)).toBe(6);
  });

  it("上限是硬的，降级那一档更低", () => {
    expect(particleCount(50, 1, PARTICLE_CAP)).toBe(240);
    expect(particleCount(50, 9, PARTICLE_CAP)).toBe(240);
    expect(particleCount(50, 1, PARTICLE_CAP_DEGRADED)).toBe(120);
    expect(particleCount(40, 1, PARTICLE_CAP_DEGRADED)).toBe(120);
    expect(particleCount(5, 1, 0)).toBe(0);
  });

  it("对格数与连锁都单调不减，坏输入给 0", () => {
    expect(particleCount(4, 1, 240)).toBeGreaterThan(particleCount(3, 1, 240));
    expect(particleCount(3, 2, 240)).toBeGreaterThan(particleCount(3, 1, 240));
    expect(particleCount(0, 5, 240)).toBe(0);
    expect(particleCount(-2, 5, 240)).toBe(0);
    expect(particleCount(Number.NaN, 1, 240)).toBe(0);
    expect(particleCount(3, Number.NaN, 240)).toBe(0);
    expect(particleCount(3, 1, Number.NaN)).toBe(0);
  });
});

describe("seedBurst", () => {
  /** 一条固定的随机序列：球面方向、速度、亮度、相位各吃一个，逐片循环。 */
  const scripted = (seq: readonly number[]) => {
    let i = 0;
    return () => seq[i++ % seq.length];
  };

  it("缓冲按容量一次分配，count 初始 0", () => {
    const burst = createBurst(PARTICLE_CAP);
    expect(burst.cap).toBe(240);
    expect(burst.base.length).toBe(720);
    expect(burst.vel.length).toBe(720);
    expect(burst.color.length).toBe(720);
    expect(burst.count).toBe(0);
  });

  it("同种子同输入 → 逐字节相同的输出（随机数由调用方注入，本模块是纯的）", () => {
    const b = board4();
    const cells = [idx(b, 1, 1, 1), idx(b, 2, 1, 1)];
    const types = [0, 3];
    const a = createBurst(PARTICLE_CAP);
    const c = createBurst(PARTICLE_CAP);
    seedBurst(a, b, cells, types, 3, 1.35, mulberry32(42).next, PARTICLE_CAP);
    seedBurst(c, b, cells, types, 3, 1.35, mulberry32(42).next, PARTICLE_CAP);
    expect(a.count).toBe(c.count);
    expect(a.count).toBe(2 * (PARTICLES_PER_CELL + 2));
    expect(Array.from(a.base)).toEqual(Array.from(c.base));
    expect(Array.from(a.vel)).toEqual(Array.from(c.vel));
    expect(Array.from(a.color)).toEqual(Array.from(c.color));
  });

  it("方向/速度/亮度逐字钉死：u=v=w=固定值时碎片沿 +X 走", () => {
    const b = board4();
    const cell = idx(b, 1, 1, 1);
    const gem0 = new Color(GEM_KINDS[0].hex);
    const gem0Lum = luma(gem0.r, gem0.g, gem0.b); // 方晶 #4fa8ff 的线性亮度，归一除的就是它
    const burst = createBurst(PARTICLE_CAP);
    // 每片吃 4 个随机数：u=0.5 → z=0、r=1；v=0 → φ=0 → 方向 (cos0, 0, sin0) = (1,0,0)；
    // w=0 → 速度取下限 1.2；第 4 个 0.25 → 亮度 1.1 + 0.8·0.25 = 1.3。
    // 序列就这 4 个值、按 4 循环，所以 6 片彼此相同 —— 于是可以逐片断言而不是只断言第一片。
    seedBurst(burst, b, [cell], [0], 1, 1.35, scripted([0.5, 0, 0, 0.25]), PARTICLE_CAP);
    expect(burst.count).toBe(6);
    for (let i = 0; i < burst.count; i++) {
      const o = i * 3;
      // 出生点 = posOf(1,1,1) × spread = (-0.5,-0.5,-0.5) × 1.35
      expect(burst.base[o]).toBeCloseTo(-0.675, 5);
      expect(burst.base[o + 1]).toBeCloseTo(-0.675, 5);
      expect(burst.base[o + 2]).toBeCloseTo(-0.675, 5);
      expect(burst.vel[o]).toBeCloseTo(1.2, 5);
      expect(burst.vel[o + 1]).toBeCloseTo(0, 5);
      expect(burst.vel[o + 2]).toBeCloseTo(0, 5);
      // 颜色 = 方晶色**归一到亮度 1** 之后 × 这片碎片的亮度 1.3。线性化是 three 的事（`Color` 按
      // sRGB 解释 hex），归一是 `lightTintOf` 的事：`#4fa8ff` 的线性亮度只有 0.3689，除完亮度恰为 1。
      // 于是这一片写进缓冲的**亮度就是 1.3**（与色相无关）—— 这才是「碎片过得了 bloom 门槛」的含义；
      // 旧写法（原色 × 1.3）在这里给的是亮度 0.48，蓝分量 1.3 只是一个跟门槛无关的数字。
      expect(burst.color[o]).toBeCloseTo((gem0.r / gem0Lum) * 1.3, 5);
      expect(burst.color[o + 1]).toBeCloseTo((gem0.g / gem0Lum) * 1.3, 5);
      expect(burst.color[o + 2]).toBeCloseTo((gem0.b / gem0Lum) * 1.3, 5); // 蓝通道 1.0 / 0.3689 × 1.3
      expect(luma(burst.color[o], burst.color[o + 1], burst.color[o + 2])).toBeCloseTo(1.3, 5);
      expect(bloomMask(luma(burst.color[o], burst.color[o + 1], burst.color[o + 2]))).toBe(1);
    }
  });

  it("每个消除格都分到碎片（按 i 轮转，不挤在第一格上）", () => {
    const b = board4();
    const cells = [idx(b, 0, 0, 0), idx(b, 3, 3, 3)];
    const burst = createBurst(PARTICLE_CAP);
    seedBurst(burst, b, cells, undefined, 1, 1, mulberry32(7).next, PARTICLE_CAP);
    expect(burst.count).toBe(12);
    // 第 1 格 (-1.5,-1.5,-1.5)，最后一格 (1.5,1.5,1.5)，spread = 1
    expect(burst.base[0]).toBeCloseTo(-1.5, 5);
    expect(burst.base[3]).toBeCloseTo(1.5, 5);
    // types 缺项 → 白色（三分量都等于亮度系数，彼此相等）
    expect(burst.color[0]).toBeCloseTo(burst.color[2], 6);
  });

  it("配额夹不进缓冲就写不越界：降级 120 与超小缓冲都守住", () => {
    const b = board4();
    const cells = Array.from({ length: 40 }, (_, i) => i % size(b));
    const big = createBurst(PARTICLE_CAP);
    seedBurst(big, b, cells, undefined, 1, 1.35, mulberry32(1).next, PARTICLE_CAP_DEGRADED);
    expect(big.count).toBe(120); // 40 × 6 = 240 → 配额 120
    const tiny = createBurst(8);
    seedBurst(tiny, b, cells, undefined, 1, 1.35, mulberry32(1).next, PARTICLE_CAP);
    expect(tiny.count).toBe(8); // 缓冲只有 8 个槽位，配额再大也不许越界
    expect(tiny.base.length).toBe(24);
  });

  it("空 cells / 坏 spread 不会写出 NaN", () => {
    const b = board4();
    const burst = createBurst(PARTICLE_CAP);
    seedBurst(burst, b, [], [], 1, 1.35, mulberry32(3).next, PARTICLE_CAP);
    expect(burst.count).toBe(0);
    seedBurst(burst, b, [idx(b, 1, 1, 1)], [0], 1, Number.NaN, mulberry32(3).next, PARTICLE_CAP);
    expect(burst.count).toBe(6);
    for (let i = 0; i < burst.count * 3; i++) {
      expect(Number.isFinite(burst.base[i])).toBe(true);
      expect(Number.isFinite(burst.vel[i])).toBe(true);
      expect(Number.isFinite(burst.color[i])).toBe(true);
    }
  });
});

describe("particleFade / writeBurst", () => {
  it("淡出 1 → 0，单调不升，越界与坏输入 0", () => {
    expect(particleFade(0, PARTICLE_LIFE_MS)).toBe(1);
    expect(particleFade(210, PARTICLE_LIFE_MS)).toBeCloseTo(0.25, 10); // (1 - 0.5)²
    expect(particleFade(PARTICLE_LIFE_MS, PARTICLE_LIFE_MS)).toBe(0);
    expect(particleFade(-1, PARTICLE_LIFE_MS)).toBe(0);
    expect(particleFade(Number.NaN, PARTICLE_LIFE_MS)).toBe(0);
    expect(particleFade(10, Number.NaN)).toBe(0);
    let prev = 1;
    for (let t = 0; t < PARTICLE_LIFE_MS; t += 30) {
      const v = particleFade(t, PARTICLE_LIFE_MS);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
  });

  it("位置是解析积分 p = base + vel·t + ½g·t²，只 Y 受重力", () => {
    const burst = createBurst(2);
    burst.base.set([1, 2, 3, -1, -2, -3]);
    burst.vel.set([1, 2, 0, 0, 0, 0]);
    burst.color.set([2, 1, 0.5, 1, 1, 1]);
    burst.count = 2;
    const pos = new Float32Array(6);
    const col = new Float32Array(6);
    // t = 0.5s：+vel·0.5 = (0.5, 1.0, 0)，重力项 ½·3.2·0.25 = 0.4 全在 Y
    expect(writeBurst(pos, col, burst, 500, PARTICLE_LIFE_MS)).toBe(2);
    expect(pos[0]).toBeCloseTo(1.5, 5);
    expect(pos[1]).toBeCloseTo(2 + 1 - 0.4, 5);
    expect(pos[2]).toBeCloseTo(3, 5);
    expect(pos[3]).toBeCloseTo(-1, 5);
    expect(pos[4]).toBeCloseTo(-2 - 0.4, 5);
    // 亮度 = color × fade(500/420) → 已过寿尾，全 0
    expect(Array.from(col)).toEqual([0, 0, 0, 0, 0, 0]);
    // t = 0 时亮度就是原色（HDR 分量原样保留）
    writeBurst(pos, col, burst, 0, PARTICLE_LIFE_MS);
    expect(col[0]).toBeCloseTo(2, 6);
    expect(pos[1]).toBeCloseTo(2, 5);
  });

  it("只写 count 个，尾巴原样留着（画不到靠 drawRange，不靠清零）", () => {
    const burst = createBurst(4);
    burst.base.set([1, 1, 1, 2, 2, 2, 0, 0, 0, 0, 0, 0]);
    burst.vel.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    burst.color.set([1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 0, 0, 0, 0, 0, 0]);
    burst.count = 2;
    const pos = new Float32Array(12).fill(-1);
    const col = new Float32Array(12).fill(-1);
    expect(writeBurst(pos, col, burst, 100, PARTICLE_LIFE_MS)).toBe(2);
    expect(pos[6]).toBe(-1);
    expect(pos[11]).toBe(-1);
    expect(col[9]).toBe(-1);
    expect(pos[0]).toBeCloseTo(1, 5);
    expect(pos[3]).toBeCloseTo(2, 5);
  });

  it("count 比缓冲长时按短的算（不被脏 count 写越界）", () => {
    const burst = createBurst(8);
    burst.count = 8;
    const pos = new Float32Array(3 * 3); // 故意比 count 短
    const col = new Float32Array(3 * 3);
    expect(writeBurst(pos, col, burst, 10, PARTICLE_LIFE_MS)).toBe(3);
  });
});

describe("lightTintOf", () => {
  it("写进传进来的 Color 并原样返回它（逐帧不 new）；色相仍是那颗宝石的色相", () => {
    const c = new Color();
    expect(lightTintOf(0, c)).toBe(c);
    const blue = GEM_KINDS[0].hex; // 方晶 #4fa8ff：蓝最亮、红最暗
    expect(c.b).toBeGreaterThan(c.g);
    expect(c.g).toBeGreaterThan(c.r);
    expect(blue).toBe("#4fa8ff");
    // 归一之后亮度是 1，分量则随饱和度浮动（蓝通道 1.0 / 0.3689 ≈ 2.7）
    expect(luma(c.r, c.g, c.b)).toBeCloseTo(1, 10);
    expect(c.b).toBeGreaterThan(1);
  });

  it("类型越界给纯白，宁可亮也不要黑；纯白的亮度按定义就是 1（三个权重之和为 1）", () => {
    const c = new Color();
    lightTintOf(-1, c);
    expect([c.r, c.g, c.b]).toEqual([1, 1, 1]);
    lightTintOf(GEM_KINDS.length + 5, c);
    expect([c.r, c.g, c.b]).toEqual([1, 1, 1]);
    expect(luma(c.r, c.g, c.b)).toBeCloseTo(1, 10);
  });
});

describe("fxPlan：减弱动效与降级的合成裁决", () => {
  it("减少动效只拿走抖动与粒子，**不拿走光条**（反馈必须还在）", () => {
    const plan: FxPlan = fxPlan(3, true, false);
    expect(plan.particles).toBe(false);
    expect(plan.shimmer).toBe(false);
    // 光条没有任何开关可以关：它只有亮度在动，位置一动不动，所以淡入淡出照样播
    expect(plan.barLifeMs).toBe(BAR_LIFE_MS);
    expect(plan.barLifeMs).toBeGreaterThan(0);
    expect(plan.gain).toBeCloseTo(1.75, 10); // 第 3 层的亮度，仍在 bloom 门槛之上
    expect("bars" in plan).toBe(false); // 有人加了 bars 开关就会看到这里
  });

  it("默认档两样都在，连锁深度进亮度，**降级的配额只从 cap 这一个出口走**", () => {
    expect(fxPlan(1, false, false)).toMatchObject({ particles: true, shimmer: true, cap: PARTICLE_CAP });
    expect(fxPlan(1, false, false).gain).toBe(BAR_BASE_GAIN); // 第 1 层的计划亮度就在门槛之下
    expect(fxPlan(5, false, false).gain).toBe(BAR_GAIN_MAX);
    expect(fxPlan(5, false, true).cap).toBe(PARTICLE_CAP_DEGRADED);
    expect(fxPlan(2, true, true)).toMatchObject({ particles: false, shimmer: false, cap: PARTICLE_CAP_DEGRADED });
  });

  it("减弱动效 + 已降级同时开时，反馈仍然在（只剩位置不动的淡入淡出 + 减半的配额）", () => {
    // 这一条钉的是「两个降级叠起来也不会把消除表现整个关掉」：光条寿命与亮度都还在，
    // 少掉的只有抖动与碎片，配额则是 120（`fxPlan(...).cap` 是配额的唯一出口，没有第二条路）。
    const plan: FxPlan = fxPlan(4, true, true);
    expect(plan.particles).toBe(false);
    expect(plan.shimmer).toBe(false);
    expect(plan.barLifeMs).toBe(BAR_LIFE_MS);
    expect(plan.gain).toBeCloseTo(2.2, 10);
    expect(plan.cap).toBe(PARTICLE_CAP_DEGRADED);
    expect(plan.particleLifeMs).toBe(PARTICLE_LIFE_MS);
  });
});

describe("FPS 窗", () => {
  it("25ms/帧 → 均值正好是门槛 40，门槛不降级（判据是严格小于）", () => {
    const w = createFpsWindow();
    for (let i = 0; i < 200; i++) pushFrame(w, i * 25);
    // 窗内 81 帧跨 2000ms → (81-1)·1000/2000 = 40
    expect(windowMeanFps(w)).toBeCloseTo(40, 6);
    expect(shouldDegrade(windowMeanFps(w), false)).toBe(false);
  });

  it("33ms/帧 ≈ 30fps → 该降级", () => {
    const w = createFpsWindow();
    for (let i = 0; i < 200; i++) pushFrame(w, i * 33);
    const mean = windowMeanFps(w);
    expect(mean).not.toBeNull();
    expect(mean).toBeLessThan(FPS_TARGET);
    expect(mean).toBeGreaterThan(29);
    expect(mean).toBeLessThan(31);
    expect(shouldDegrade(mean, false)).toBe(true);
  });

  it("窗没被连续覆盖满 2 秒之前一律不许判定", () => {
    const w = createFpsWindow();
    for (let i = 0; i < 40; i++) pushFrame(w, i * 25); // 975ms，还差一半
    expect(windowMeanFps(w)).toBeNull();
    expect(shouldDegrade(windowMeanFps(w), false)).toBe(false);
    // 补到跨过 2000ms 的那一刻才开始出数
    for (let i = 40; i <= 81; i++) pushFrame(w, i * 25);
    expect(windowMeanFps(w)).not.toBeNull();
  });

  it("样本太少也不出数（两帧就能算「均值」的算术没有意义）", () => {
    const w = createFpsWindow();
    for (let i = 0; i < FPS_MIN_SAMPLES - 1; i++) pushFrame(w, 1000 + i * 16);
    expect(windowMeanFps(w)).toBeNull();
    expect(FPS_MIN_SAMPLES).toBe(8);
  });

  it("停顿（远超一整窗的那种）把整窗作废并从那一帧重新计时", () => {
    const w = createFpsWindow();
    for (let i = 0; i < 200; i++) pushFrame(w, i * 16);
    expect(windowMeanFps(w)).not.toBeNull();
    const gap = 60_000;
    // 停顿后的第一帧**被收下**（当作新起点），但整窗作废 → 判定停在「还没攒满」那一侧
    expect(pushFrame(w, 199 * 16 + gap)).toBe(true);
    expect(w.count).toBe(1);
    expect(windowMeanFps(w)).toBeNull();
    // 之后重新攒满 2 秒才重新有判决资格
    for (let i = 1; i < 130; i++) pushFrame(w, 199 * 16 + gap + i * 16);
    const mean = windowMeanFps(w);
    expect(mean).not.toBeNull();
    expect(mean).toBeGreaterThan(FPS_TARGET);
    // 这根上限的量级是这条判据成立的全部前提：它必须**远超任何可能的帧长**，
    // 否则「慢」与「停顿」就是同一件事，慢机器永远攒不出判决（`FPS_STALL_MS` 的注释记着旧账）。
    expect(FPS_STALL_MS).toBe(5000);
    expect(FPS_STALL_MS).toBeGreaterThan(1000 / 1); // 1fps 的帧（1000ms）必须落在上限之内
  });

  it("300ms 的帧（3.3fps）不作废窗口 —— 旧的 250ms「坏帧」判据就是死在这一格上", () => {
    const w = createFpsWindow();
    // 300ms > 旧的 FPS_BAD_FRAME_MS(250)：旧实现里每一帧都把刚攒的样本清零，count 永远停在 1
    for (let i = 0; i < 40; i++) expect(pushFrame(w, i * 300)).toBe(true);
    expect(w.count).toBe(40); // 一根都没被丢掉
    const mean = windowMeanFps(w);
    expect(mean).not.toBeNull();
    expect(mean).toBeCloseTo(1000 / 300, 1); // 3.33fps
    expect(shouldDegrade(mean, false)).toBe(true);
  });

  it("停顿判据的两侧：刚好在上限之内照收，越过它才整窗作废", () => {
    const inside = createFpsWindow();
    pushFrame(inside, 0);
    pushFrame(inside, FPS_STALL_MS - 1);
    expect(inside.count).toBe(2); // 不是停顿 → 只是很长的一帧，样本留着
    const over = createFpsWindow();
    pushFrame(over, 0);
    pushFrame(over, FPS_STALL_MS + 1);
    expect(over.count).toBe(1); // 停顿 → 旧样本作废，这一帧当作新起点
  });

  it("坏时钟值根本不进环（不是「先进来再把窗打掉」）", () => {
    const w = createFpsWindow();
    expect(pushFrame(w, Number.NaN)).toBe(false);
    expect(w.count).toBe(0);
    expect(windowMeanFps(w)).toBeNull();
    pushFrame(w, 0);
    pushFrame(w, 100);
    expect(pushFrame(w, Number.POSITIVE_INFINITY)).toBe(false);
    expect(w.count).toBe(2);
    expect(w.times[0]).toBe(0);
    expect(w.times[1]).toBe(100);
  });

  it("resetFpsWindow 之后要重新攒窗", () => {
    const w = createFpsWindow();
    for (let i = 0; i < 200; i++) pushFrame(w, i * 16);
    expect(windowMeanFps(w)).not.toBeNull();
    resetFpsWindow(w);
    expect(windowMeanFps(w)).toBeNull();
    expect(w.count).toBe(0);
  });

  it("起步豁免按毫秒卡死", () => {
    expect(isWarmupDone(0, 0)).toBe(false);
    expect(isWarmupDone(FPS_WARMUP_MS - 1, 0)).toBe(false);
    expect(isWarmupDone(FPS_WARMUP_MS, 0)).toBe(true);
    expect(isWarmupDone(Number.NaN, 0)).toBe(false);
    expect(isWarmupDone(10_000, Number.NaN)).toBe(false);
    // 最早的可能判定时刻：豁免期满 + 攒满一整窗
    expect(FPS_WARMUP_MS + FPS_WINDOW_MS).toBe(3500);
  });

  it("shouldDegrade 只认「算得出且真的低」", () => {
    expect(shouldDegrade(null, false)).toBe(false);
    expect(shouldDegrade(1, true)).toBe(false);
    expect(shouldDegrade(39.99, false)).toBe(true);
    expect(shouldDegrade(40, false)).toBe(false);
  });
});

/* ------------------------------------------------------------------ 降级可达性（Task 20）
 *
 * 这一整块钉的是**「慢机器必须拿得到判决」**这件事。旧实现把它反着写坏了两次：
 * `FPS_BAD_FRAME_MS = 250` 让 4fps 以下的帧流每一帧都把窗清零，`FPS_MIN_SAMPLES` 被同时用作
 * 「窗内至少 8 帧」又让 3.6fps 以下根本出不了均值 —— 两条都是「越该降级的机器越降不了级」
 * （`.superpowers/sdd/2026-11-14-cubefall-3d-match3/fps-reach.txt` 记着实测：
 * 24/10/6/4fps 出判决，3.3/2/1fps `mean=NEVER`）。下面那个梯子逐档走**真的**模块函数，
 * 把 `FPS_STALL_MS` 改回 250 或把窗内下限改回 8，立刻红在这里。
 */

/** 从 120fps 到 1fps 的梯子，跨过门槛 40 两侧，也跨过旧实现那两条判据各自卡住的位置。 */
const FPS_LADDER = [120, 60, 40, 24, 10, 6, 4, 3, 2, 1] as const;

interface LadderRun {
  /** 第一次算得出均值时的那个均值（null = 跑到终点也没算出来 = 不可达） */
  firstMean: number | null;
  /** 跑到终点时的均值 */
  finalMean: number | null;
  /** 探针第一次说「降级」的时刻（null = 从头到尾没说过） */
  firedAt: number | null;
  frames: number;
}

/** 以固定帧率同时喂两条路：裸件（`pushFrame` + `windowMeanFps`）与端到端（`watchFrame`）。 */
function ladder(fps: number, horizonMs: number): LadderRun {
  const win = createFpsWindow();
  const watch = createPerfWatch();
  const iv = 1000 / fps;
  let firstMean: number | null = null;
  let firedAt: number | null = null;
  let frames = 0;
  for (let t = 0; t <= horizonMs; t += iv) {
    frames++;
    pushFrame(win, t);
    if (firstMean === null) firstMean = windowMeanFps(win);
    if (firedAt === null && watchFrame(watch, t)) firedAt = t;
  }
  return { firstMean, finalMean: windowMeanFps(win), firedAt, frames };
}

/** 造一串帧时刻：每段 [帧数, 帧长ms, 段前停顿ms]，段与段之间自然形成停顿。 */
function frameTimes(segs: ReadonlyArray<readonly [number, number, number]>): number[] {
  const out: number[] = [];
  let t = 0;
  for (const [count, step, gap] of segs) {
    t += gap;
    for (let i = 0; i < count; i++) {
      out.push(t);
      t += step;
    }
  }
  return out;
}

/** 把这串时刻喂给探针，返回它第一次说「降级」的时刻（没说过 → null）。 */
function runTimes(times: readonly number[], onFrame?: (t: number, w: ReturnType<typeof createPerfWatch>) => void): number | null {
  const w = createPerfWatch();
  for (const t of times) {
    onFrame?.(t, w);
    if (watchFrame(w, t)) return t;
  }
  return null;
}

describe("降级可达性：慢机器必须拿得到判决（Task 20）", () => {
  it("梯子上每一档都算得出均值（这一条就是旧实现坏掉的那一条）", () => {
    for (const fps of FPS_LADDER) {
      const r = ladder(fps, 20_000);
      expect(r.firstMean, `${fps}fps 从未算出过均值`).not.toBeNull();
      // 均值必须真的等于帧率（±2%）：能出数但出错数同样是坏判据
      expect(Math.abs(r.finalMean! - fps) / fps, `${fps}fps 的均值漂了`).toBeLessThan(0.02);
    }
  });

  it("判决内容与门槛一致：低于 40 的每一档都降级，1fps 也不例外", () => {
    for (const fps of FPS_LADDER) {
      const r = ladder(fps, 20_000);
      expect(shouldDegrade(r.finalMean, false), `${fps}fps 的裸件判决错了`).toBe(fps < FPS_TARGET);
      expect(r.firedAt !== null, `${fps}fps 的端到端判决错了`).toBe(fps < FPS_TARGET);
    }
  });

  it("1fps 的机器确实会落地（旧实现里这一档 mean=NEVER，正是「最需要降级的那台机器拿不到降级」）", () => {
    const r = ladder(1, 20_000);
    expect(r.finalMean).toBeCloseTo(1, 1);
    expect(r.firedAt).not.toBeNull();
    // 但也不许早于「豁免 + 一整窗 + 连续段」这三段之和
    expect(r.firedAt!).toBeGreaterThanOrEqual(FPS_WARMUP_MS + FPS_WINDOW_MS + FPS_CONFIRM_MS);
    // 1fps 时环里攒够 FPS_MIN_SAMPLES 帧本身就要 8 秒，所以这一档落地时刻在 12 秒上下（不是秒级）
    expect(r.firedAt!).toBeLessThanOrEqual(15_000);
  });

  it("60fps 的机器最早也要 ≈6 秒，且 120/60/40 三档从头到尾一声不响", () => {
    for (const fps of [120, 60, 40] as const) {
      const r = ladder(fps, 20_000);
      expect(r.firedAt).toBeNull();
      expect(shouldDegrade(r.finalMean, false)).toBe(false);
    }
    const earliest = ladder(60, 20_000);
    expect(earliest.firedAt).toBeNull(); // 20 秒内不响（40fps 那一档是严格小于才降，40 本身不降）
    expect(ladder(39, 20_000).firedAt).not.toBeNull(); // 39 就响：门槛两侧都量过
  });

  it("60fps 里插一根 GC 停顿不会降级：凹陷最长 1.34 秒，跨不过 FPS_CONFIRM_MS", () => {
    // 停顿 G 只会压低「它还落在窗里」那 `FPS_WINDOW_MS − G` 毫秒（fxLogic 的 FPS_CONFIRM_MS 注释里
    // 有这笔账）。1500ms 与 3000ms 两根：前者压低约 500ms，后者一整窗都跨不住它、根本不压低。
    for (const gap of [700, 1000, 1500, 3000, FPS_STALL_MS]) {
      const fired = runTimes(frameTimes([[700, 1000 / 60, 0], [1, 1000 / 60, gap], [2400, 1000 / 60, 0]]));
      expect(fired, `一根 ${gap}ms 的停顿就触发了降级`).toBeNull();
    }
  });

  it("钉住判据本身：同一段低帧率里连续段真的在走表（不是「累计」）", () => {
    // 4 秒 6fps → 3 秒 60fps → 3 秒 6fps。两段慢各自都短于 `FPS_CONFIRM_MS`（6fps 那两段的连续段
    // 只有一秒出头，中间还夹着一次回升），所以整条序列不许降级，但必须看得见连续段「起 → 归零 → 再起」。
    const times = frameTimes([[24, 1000 / 6, 0], [180, 1000 / 60, 0], [18, 1000 / 6, 0]]);
    const w = createPerfWatch();
    let seenStreak = false;
    let resetAfterFast = false;
    let firedAt: number | null = null;
    for (const t of times) {
      if (watchFrame(w, t)) firedAt = t;
      if (w.belowSince !== null) seenStreak = true;
      else if (seenStreak) resetAfterFast = true;
    }
    expect(seenStreak, "6fps 那一段根本没进入低帧率状态").toBe(true);
    expect(resetAfterFast, "回到 60fps 后连续段没有归零（判据变成累计了）").toBe(true);
    expect(firedAt).toBeNull(); // 两段各自都不够长，中间还夹着回升
  });

  it("页签往返不产伪降：visibilitychange 那一刀让回前台第一帧没有旧时刻可比", () => {
    const warm = frameTimes([[600, 1000 / 60, 0]]); // 10 秒 60fps
    const away = 1500; // 短于 FPS_STALL_MS：停顿判据看不见它，只能靠 visibilitychange
    // a：不调 invalidate（等于没有那条监听），b：调
    const a = createPerfWatch();
    const b = createPerfWatch();
    for (const t of warm) watchFrame(a, t);
    for (const t of warm) watchFrame(b, t);
    invalidatePerfWatch(b);
    expect(b.win.count).toBe(0); // 窗与连续段一起作废
    expect(b.belowSince).toBeNull();
    expect(b.mountedAt).toBe(a.mountedAt); // 起步豁免是一次性的，切回来不再享一次
    const resume = warm[warm.length - 1] + away;
    expect(watchFrame(b, resume)).toBe(false);
    expect(b.win.count).toBe(1); // 空窗 ⇒ 这一帧只是新起点，没有任何旧时刻被比
    // 而不调那一刀的那台：这一帧把 1.5 秒空档留在了窗里，均值被压出一道凹陷（正是要避免喂给判据的东西）
    watchFrame(a, resume);
    for (let t = resume + 1000 / 60; t < resume + 400; t += 1000 / 60) watchFrame(a, t);
    const dipped = windowMeanFps(a.win);
    expect(dipped).not.toBeNull();
    expect(dipped!).toBeLessThan(FPS_TARGET);
    expect(windowMeanFps(b.win)).toBeNull(); // b 还在重新攒那一整窗，压根不开口
  });

  it("藏了五分钟的极端往返同样不响（停顿判据与 visibility 两条谁先到都行）", () => {
    const fired = runTimes(frameTimes([[600, 1000 / 60, 0], [600, 1000 / 60, 300_000]]));
    expect(fired).toBeNull();
  });

  it("invalidatePerfWatch 之后要重新攒满一整窗才再开口", () => {
    const w = createPerfWatch();
    for (const t of frameTimes([[60, 1000 / 6, 0]])) watchFrame(w, t);
    expect(w.win.count).toBeGreaterThan(FPS_MIN_SAMPLES);
    invalidatePerfWatch(w);
    expect(w.win.count).toBe(0);
    expect(windowMeanFps(w.win)).toBeNull();
    // 重新攒：连续覆盖满 2 秒之前不许判定
    for (const t of frameTimes([[10, 1000 / 6, 0]])) watchFrame(w, 100_000 + t);
    expect(windowMeanFps(w.win)).toBeNull();
  });

  it("两个下限各管各的：环内总数 8、窗内 3（把窗内那把改回 8 就等于给 4fps 以下装了道闸门）", () => {
    expect(FPS_MIN_SAMPLES).toBe(8);
    expect(FPS_MIN_VERDICT_SAMPLES).toBe(3);
    expect(FPS_MIN_VERDICT_SAMPLES * 1000).toBeLessThan(FPS_TARGET * FPS_WINDOW_MS); // 3 < 80 → 不构成帧率闸门
  });
});

/**
 * **必须排在所有还想要「未降级」状态的用例之后**：`degraded` 是模块级单向开关，
 * 那正是「一次页面会话只降一次」的实现，而 vitest 在同一文件里共享模块实例。
 */
describe("降级标志的一次性语义", () => {
  it("没降过时是 false；第一次 mark 返回 true 并置位；之后每次都是 false 且不会翻回去", () => {
    // 这里只验标志本身（`Effects.tsx` 的探针靠它决定「toast 只写一次」）。
    // **配额不在这里**：本模块没有「读标志返回上限」那个入口，上限只从 `fxPlan(...).cap` 出（下一条）。
    expect(isDegraded()).toBe(false);
    expect(markDegraded()).toBe(true);
    expect(isDegraded()).toBe(true);
    expect(markDegraded()).toBe(false); // 第二次起不再触发
    expect(markDegraded()).toBe(false);
    expect(isDegraded()).toBe(true); // 而且不会翻回去
  });

  it("降级后就算 bloomOn 又被拨回 true，配额也停在减半那一档（不跟玩家抢开关）", () => {
    // 这里只能断言配额：`Effects.tsx` 里「停表」那条 ref 属于组件（WebGL 之外跑不了）。
    // 配额的**唯一**路径就是 `ClearFx` 换层时那句 `fxPlan(chain, reduced, isDegraded()).cap`，
    // 所以下面两行分别钉「模块标志已经翻过去了」与「fxPlan 按参数给 120」，中间没有第二个入口。
    expect(isDegraded()).toBe(true);
    expect(fxPlan(4, false, isDegraded()).cap).toBe(PARTICLE_CAP_DEGRADED);
    expect(fxPlan(4, false, false).cap).toBe(PARTICLE_CAP); // 未降级那一档仍是 240（纯参数，不读标志）
  });
});
