/**
 * `GemField` 的纯数据层：给定棋盘 + 补块信息 + 淡出状态，算出「每格该往哪儿收敛」。
 *
 * 这里不 import React / R3F：体积渲染唯一能在 node 里钉住的就是这些算式（WebGL 那半边在测试里没人
 * 看得见），所以 `GemField.tsx` 只留订阅、refs 与逐帧 lerp。
 */
import { Color } from "three";
import { CELL, EMPTY, posOf, size, type Board } from "../game/board";
import type { Spawn } from "../game/refill";
import { BG_HEX, GEM_KINDS, fadeOf } from "./gems";

/** 种类数（= mesh 数 = 每格的 scale 槽位数）。 */
export const KIND_COUNT = GEM_KINDS.length;

/** brief 定死的收敛率（spec §7.4 `k = 3 / duration`）：约 95% 在 0.3s 内收敛，且与帧率无关。 */
export function lerpK(dt: number): number {
  return 1 - Math.exp((-3 * dt) / 0.3);
}

/** 每种的 hex 预转成工作色空间（线性）一次；memo 里只做 lerp，不再解析字符串。 */
const KIND_COLOR: readonly Color[] = GEM_KINDS.map((k) => new Color(k.hex));
const BG_COLOR = new Color(BG_HEX);

/** 随 `shown` 替换而分配的渲染态：全是**当前值**，每帧被就地 lerp，也是传给子组件的 props。 */
export interface Field {
  capacity: number;
  /** capacity * 3，按格索引；6 个 mesh 共用（同一格只有一种宝石可见，位置自然共用） */
  pos: Float32Array;
  /** capacity * 3，按格索引，线性色 */
  color: Float32Array;
  /**
   * capacity * KIND_COUNT，**按 kind 分段**：`scale[kind * capacity + cell]`。
   * 必须逐 kind 分开：每个 mesh 只会读自己那一段，`scale = 0` 才是「这一类的这个槽位是空的」。
   */
  scale: Float32Array;
}

export const createField = (capacity: number): Field => ({
  capacity,
  pos: new Float32Array(capacity * 3),
  color: new Float32Array(capacity * 3),
  scale: new Float32Array(capacity * KIND_COUNT), // 全 0：新体积里的格随首个 useFrame 一起长出来
});

/**
 * 目标几何。
 *
 * - `unit` 是 `posOf` 在 `spread = CELL` 时的值（体积已居中、间距已归一），乘上当前的 spread 才得
 *   世界坐标 —— 于是「拉大层间距」只是一条标量在收敛，不必为每格再存一份带 spread 的目标。
 * - `scaleTgt[kind * capacity + cell]`：**只有 `types[cell] === kind` 的槽位是 1，其余 5 个 kind 全 0**。
 *   这一条就是「6 种形状颜色分明」的实现点 —— 少一次判定，6 个 mesh 就会在同一格上叠 6 种形状。
 *   代价（声明式 lerp 的固有取舍，裁定接受）：一颗宝石换了种类时是在两个 mesh 之间交接，旧形状缩到 0、
 *   新形状从 0 长出来，中间那一瞬两形状同处一格，不做逐格时间轴去抹平它。
 * - 消除格不再单独缩没：本层消除但已被 `boardAfter` 重新填满的格**不缩**（缩了就把刚落进来的宝石藏整层），
 *   而消除后仍空的格本来就 `EMPTY` → 六种目标全 0，同一条规则已覆盖。消除的「爆开」表现交给 Task 18 的 ClearFx。
 * - `spawnCells` / `spawnYUnit`：补块的虚拟起点（Y 单位坐标，可高于盘顶），越界与重复项已滤掉。
 */
export function buildGeom(b: Board, spawns: readonly Spawn[]) {
  const n = size(b);
  const unit = new Float32Array(n * 3);
  const scaleTgt = new Float32Array(n * KIND_COUNT);
  for (let i = 0; i < n; i++) {
    const p = posOf(b, i, CELL);
    unit[i * 3] = p[0];
    unit[i * 3 + 1] = p[1];
    unit[i * 3 + 2] = p[2];
    const t = b.types[i];
    if (t >= 0 && t < KIND_COUNT) scaleTgt[t * n + i] = 1; // 空格：6 个 kind 全是 0
  }

  const spawnAt = new Uint8Array(n);
  const spawnCells = new Int32Array(spawns.length);
  const spawnYUnit = new Float32Array(spawns.length); // 虚拟层高换算成单位 Y
  let spawnCount = 0;
  for (const sp of spawns) {
    if (sp.cell < 0 || sp.cell >= n || spawnAt[sp.cell] === 1) continue;
    spawnAt[sp.cell] = 1;
    spawnCells[spawnCount] = sp.cell;
    spawnYUnit[spawnCount] = (sp.spawnY - (b.h - 1) / 2) * CELL;
    spawnCount++;
  }

  return { capacity: n, unit, scaleTgt, spawnCells, spawnYUnit, spawnCount };
}

/** 目标颜色：宝石色按淡出量向背景色混合（spec §8 只改 instanceColor，材质保持不透明）。 */
export function buildTint(
  b: Board,
  fadeMap: ReadonlyMap<number, number>,
  hovered: number | null,
): Float32Array {
  const n = size(b);
  const out = new Float32Array(n * 3);
  const mix = new Color();
  for (let i = 0; i < n; i++) {
    const t = b.types[i];
    // 空格也要有颜色：scale = 0 时看不见，但别在淡出途中闪出别的色来
    const gem = t === EMPTY ? BG_COLOR : (KIND_COLOR[t] ?? BG_COLOR);
    mix.lerpColors(gem, BG_COLOR, fadeOf(i, fadeMap, hovered));
    out[i * 3] = mix.r;
    out[i * 3 + 1] = mix.g;
    out[i * 3 + 2] = mix.b;
  }
  return out;
}

/* --------------------------------------------------------------------------
 * instance ↔ cell 反查表（Picker 的唯一入口，见 GemField 的 useGemIndex）
 * ------------------------------------------------------------------------ */

/**
 * 槽位号就是格号（`GemField` 文件头解释了为什么 6 个 mesh 按同一套格索引排布），所以只需**一张**
 * 恒等表：`cellOf` 里 kind 只用来挡掉不认识的 mesh，不参与取值。
 * 表长 = 当前容量，越界（比如 mesh 重建那一帧上的旧 instanceId）给 -1；`GemField` 卸载时清空，
 * 免得 HMR / 换关流程读到上一块盘的陈旧表。
 */
let cellTable: Int32Array | null = null;

export function rebuildCellTable(capacity: number): void {
  const t = new Int32Array(capacity);
  for (let i = 0; i < capacity; i++) t[i] = i;
  cellTable = t;
}

/** GemField 卸载时调用：之后 `cellOf` 一律 -1，不会拿旧盘的表乱翻译。 */
export function clearCellTable(): void {
  cellTable = null;
}

/** instance 命中 → 格索引；坏 kind / 坏 id / 表还没建 → -1。 */
export function cellOf(kind: number, instanceId: number): number {
  const table = cellTable;
  if (table === null) return -1;
  if (!(kind >= 0 && kind < KIND_COUNT)) return -1;
  if (!(instanceId >= 0 && instanceId < table.length)) return -1;
  return table[instanceId];
}
