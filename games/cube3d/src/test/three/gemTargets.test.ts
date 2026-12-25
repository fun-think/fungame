import { describe, it, expect } from "vitest";
import { Color } from "three";
import { fromGrid, type Board } from "../../game/board";
import { BG_HEX, GEM_KINDS } from "../../three/gems";
import { REST_FADE } from "../../three/pickerLogic";
import {
  KIND_COUNT,
  buildGeom,
  buildTint,
  cellOf,
  clearCellTable,
  createField,
  lerpK,
  rebuildCellTable,
} from "../../three/gemTargets";

/** 3×2×1 = 6 格：idx 顺序 x 最快，所以格 0..2 是底层、3..5 是上层 */
const SPEC = { w: 3, h: 2, d: 1, typeCount: 4 };
const FULL = [0, 1, 2, 3, 0, 1];
const board = (grid: readonly number[] = FULL): Board => fromGrid(SPEC, grid);
/** 颜色数组是 Float32Array，写进去就被舍到 float32 —— 期望值也按同一精度取整，才能断精确相等。 */
const rgb = (c: Color): [number, number, number] => [Math.fround(c.r), Math.fround(c.g), Math.fround(c.b)];
const gem = (t: number): Color => new Color(GEM_KINDS[t].hex);
const BG = new Color(BG_HEX);
const spawn = (cell: number, spawnY: number) => ({ cell, spawnY, type: 0 });

/** 把 kind-major 的 scaleTgt 里第 i 格那一列（每个 kind 一格）抽出来看 */
const column = (scaleTgt: Float32Array, capacity: number, cell: number): number[] =>
  Array.from({ length: KIND_COUNT }, (_, k) => scaleTgt[k * capacity + cell]);

describe("lerpK", () => {
  it("dt 为 0 时不动，dt 越大越接近 1 但永不越过", () => {
    expect(lerpK(0)).toBe(0);
    expect(lerpK(1 / 60)).toBeGreaterThan(0);
    expect(lerpK(1 / 60)).toBeLessThan(1);
    expect(lerpK(10)).toBeLessThanOrEqual(1);
    expect(lerpK(0.5)).toBeGreaterThan(lerpK(0.1));
  });

  it("指数形式与帧率无关：一帧大步 == 两帧小步（掉帧不会改变收敛速度）", () => {
    for (const dt of [1 / 60, 1 / 30, 0.1, 0.3]) {
      const one = 1 - lerpK(dt);
      const two = (1 - lerpK(dt / 2)) ** 2;
      expect(two).toBeCloseTo(one, 12);
    }
  });

  it("brief 定的时长：0.3s 约收敛 95%（k = 3 / duration）", () => {
    expect(1 - lerpK(0.3)).toBeCloseTo(Math.exp(-3), 12);
  });
});

describe("createField", () => {
  it("位置/颜色按格定长，缩放按 格 × kind 定长，缩放初始全 0（新体积随首个 useFrame 长开）", () => {
    const f = createField(6);
    expect(f.capacity).toBe(6);
    expect(f.pos.length).toBe(18);
    expect(f.color.length).toBe(18);
    expect(f.scale.length).toBe(6 * KIND_COUNT);
    expect(f.scale.every((s) => s === 0)).toBe(true);
  });
});

describe("buildGeom 目标位置", () => {
  it("unit 是 spread 无关的居中坐标（乘当前 spread 才得世界坐标）", () => {
    const g = buildGeom(board(), []);
    expect(g.capacity).toBe(6);
    // 格 0 = (0,0,0) → x = 0-(3-1)/2 = -1，y = 0-(2-1)/2 = -0.5，z = 0
    expect([g.unit[0], g.unit[1], g.unit[2]]).toEqual([-1, -0.5, 0]);
    // 格 4 = (1,1,0) → 体积正中
    expect([g.unit[12], g.unit[13], g.unit[14]]).toEqual([0, 0.5, 0]);
  });

  it("spawnY 换成单位 Y：虚拟层高高于盘顶时也在盘子上方", () => {
    const g = buildGeom(board(), [spawn(2, 5), spawn(3, 1)]);
    expect(g.spawnCount).toBe(2);
    expect(g.spawnCells[0]).toBe(2);
    expect(g.spawnYUnit[0]).toBe(4.5); // (5 - (2-1)/2) * CELL
    expect(g.spawnCells[1]).toBe(3);
    expect(g.spawnYUnit[1]).toBe(0.5); // spawnY = 1 就是盘内顶层，不额外抬高
  });

  it("越界与重复的 spawn 都被滤掉，不炸也不重复", () => {
    const g = buildGeom(board(), [spawn(-1, 9), spawn(3, 5), spawn(3, 99), spawn(77, 5)]);
    expect(g.spawnCount).toBe(1);
    expect(g.spawnCells[0]).toBe(3);
    expect(g.spawnYUnit[0]).toBe(4.5); // 第一条说话算，后来的重复项作废
  });
});

describe("buildGeom 的逐 kind 缩放目标（C1 的回归锁）", () => {
  it("一个有宝石的格：6 个 kind 里恰好一个是 1、其余 5 个是 0", () => {
    const g = buildGeom(board(), []);
    for (let cell = 0; cell < g.capacity; cell++) {
      const col = column(g.scaleTgt, g.capacity, cell);
      expect(col.reduce((a, b) => a + b, 0)).toBe(1); // 既不多也不少：每格只有一种形状可见
      expect(col[FULL[cell]]).toBe(1); // 而且赢的那个就是 types 里的种类
    }
  });

  it("空格：6 个 kind 全是 0（不是「留着上一个 kind 的形状继续画」）", () => {
    const g = buildGeom(board([-1, 1, 2, 3, 0, 1]), []);
    expect(column(g.scaleTgt, g.capacity, 0)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(column(g.scaleTgt, g.capacity, 1)).toEqual([0, 1, 0, 0, 0, 0]);
  });

  it("scaleTgt 按 kind 分段排列：kind 0 那一段是它占的格，kind 4/5 整段为 0", () => {
    const g = buildGeom(board(), []); // FULL = [0,1,2,3,0,1]
    const seg = (k: number): number[] => Array.from(g.scaleTgt.slice(k * g.capacity, (k + 1) * g.capacity));
    expect(seg(0)).toEqual([1, 0, 0, 0, 1, 0]);
    expect(seg(1)).toEqual([0, 1, 0, 0, 0, 1]);
    expect(seg(2)).toEqual([0, 0, 1, 0, 0, 0]);
    expect(seg(3)).toEqual([0, 0, 0, 1, 0, 0]);
    expect(seg(4)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(seg(5)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("种类越界（脏棋盘）不会把任何 kind 点亮", () => {
    const g = buildGeom(board([0, 1, 2, 3, 0, 42]), []);
    expect(column(g.scaleTgt, g.capacity, 5)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe("buildTint 目标颜色（X-ray 只改颜色不改透明度）", () => {
  it("不淡时精确等于色板（fadeMap 在 Task 14 之前恒为空）", () => {
    const t = buildTint(board(), new Map(), null);
    expect([t[0], t[1], t[2]]).toEqual(rgb(gem(0)));
    expect([t[3], t[4], t[5]]).toEqual(rgb(gem(1)));
  });

  it("悬停时目标格保持本色，其余格按 REST_FADE 朝背景色混", () => {
    const t = buildTint(board(), new Map(), 1);
    expect([t[3], t[4], t[5]]).toEqual(rgb(gem(1)));
    const faded = gem(0).lerp(BG, REST_FADE);
    expect([t[0], t[1], t[2]]).toEqual(rgb(faded));
  });

  it("没悬停时整盘不淡（选中不参与分层，spec §8 只按悬停分档）", () => {
    const t = buildTint(board(), new Map(), null);
    for (let i = 0; i < 6; i++) {
      expect([t[i * 3], t[i * 3 + 1], t[i * 3 + 2]]).toEqual(rgb(gem(FULL[i])));
    }
  });

  it("fadeMap 的鬼影档压过 hover 档", () => {
    const t = buildTint(board(), new Map([[0, 0.85]]), 1);
    const ghost = gem(0).lerp(BG, 0.85);
    expect([t[0], t[1], t[2]]).toEqual(rgb(ghost));
  });

  it("空格与越界的类型都落成背景色（scale = 0 时颜色也别在说谎）", () => {
    const t = buildTint(board([-1, 1, 2, 3, 0, 9]), new Map(), null);
    expect([t[0], t[1], t[2]]).toEqual(rgb(BG));
    expect([t[15], t[16], t[17]]).toEqual(rgb(BG)); // 格 5 是那块盘最后一格
  });
});

describe("cellOf（instance ↔ cell 的唯一反查）", () => {
  it("表建好后槽位号就是格号，越界一律 -1", () => {
    rebuildCellTable(6);
    expect(cellOf(0, 0)).toBe(0);
    expect(cellOf(5, 4)).toBe(4); // kind 不参与取值，但必须是认识的 kind
    expect(cellOf(0, 6)).toBe(-1);
    expect(cellOf(0, -1)).toBe(-1);
    expect(cellOf(6, 0)).toBe(-1); // 不认识的 mesh
    expect(cellOf(-1, 0)).toBe(-1);
    expect(cellOf(NaN, 0)).toBe(-1);
  });

  it("换容量就换表长；卸载清空后一律 -1，不拿旧盘的表翻译新命中", () => {
    rebuildCellTable(6);
    expect(cellOf(2, 5)).toBe(5);
    rebuildCellTable(64);
    expect(cellOf(2, 5)).toBe(5);
    expect(cellOf(2, 63)).toBe(63);
    clearCellTable();
    expect(cellOf(2, 5)).toBe(-1);
  });
});
