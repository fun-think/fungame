/** 关卡数据与构建器：tile = 1 m，tile (x, j) 占据 [x, x+1] × [j, j+1]（j 从下往上，0 为最底行）。 */
import { T_BRICK, T_DIRT, T_EMPTY, T_GRASS, T_HARD, T_PIPE, T_PLATFORM, T_QUESTION } from "./constants";

export type Theme = "day" | "sunset" | "night";
export type QContent = "coin" | "fruit" | "bell";
export type EnemyKind = "sprout" | "shellbug" | "flutter" | "spiky";

export interface SpawnDef {
  kind: EnemyKind;
  x: number;
  y: number;
  dir?: 1 | -1;
  range?: number;
  speed?: number;
  phase?: number;
}

export interface MoveDef {
  /** 平台中心 x（米）与顶面 y（米） */
  x: number;
  y: number;
  width: number;
  dx: number;
  dy: number;
  period: number;
  phase?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  nameEn: string;
  theme: Theme;
  width: number;
  height: number;
  tiles: Uint8Array;
  qContent: Map<number, QContent>;
  coins: { x: number; y: number }[];
  spawns: SpawnDef[];
  moves: MoveDef[];
  springs: { x: number; y: number }[];
  spikes: { x: number; y: number }[];
  checkpoints: { x: number; y: number }[];
  flag: { x: number; y: number };
  trees: { x: number; y: number; s: number; flip: boolean }[];
  start: { x: number; y: number };
  time: number;
}

export class Builder {
  W: number;
  H: number;
  tiles: Uint8Array;
  qContent = new Map<number, QContent>();
  coins: { x: number; y: number }[] = [];
  spawns: SpawnDef[] = [];
  moves: MoveDef[] = [];
  springs: { x: number; y: number }[] = [];
  spikes: { x: number; y: number }[] = [];
  checkpoints: { x: number; y: number }[] = [];
  trees: { x: number; y: number; s: number; flip: boolean }[] = [];
  start = { x: 2.5, y: 4 };
  flag = { x: 10, y: 4 };

  constructor(public id: string, public name: string, public nameEn: string, public theme: Theme, width: number, private time = 300, height = 24) {
    this.W = width;
    this.H = height;
    this.tiles = new Uint8Array(width * height);
  }

  idx(x: number, j: number): number {
    return j * this.W + x;
  }

  set(x: number, j: number, t: number): this {
    // 方块行必须落在整数格上：小数 j 会写进 Uint8Array 的非索引属性而被静默丢弃（曾经让浮台凭空消失）
    if (!Number.isInteger(x) || !Number.isInteger(j)) throw new Error(`tile (${x}, ${j}) must be an integer cell`);
    if (x >= 0 && x < this.W && j >= 0 && j < this.H) this.tiles[this.idx(x, j)] = t;
    return this;
  }

  get(x: number, j: number): number {
    if (x < 0 || x >= this.W || j < 0 || j >= this.H) return T_EMPTY;
    return this.tiles[this.idx(x, j)];
  }

  /** 实心地面：列 [x0, x1) 从 0 填到 top-1，最上一层是草皮 */
  ground(x0: number, x1: number, top = 4): this {
    for (let x = x0; x < x1; x++) {
      for (let j = 0; j < top; j++) this.set(x, j, j === top - 1 ? T_GRASS : T_DIRT);
    }
    return this;
  }

  /** 纯泥土 / 石台填充（不铺草皮顶），用于台阶、墙体 */
  fill(x0: number, x1: number, j0: number, j1: number, t = T_HARD): this {
    for (let x = x0; x < x1; x++) for (let j = j0; j < j1; j++) this.set(x, j, t);
    return this;
  }

  brick(x0: number, x1: number, j: number): this {
    for (let x = x0; x < x1; x++) this.set(x, j, T_BRICK);
    return this;
  }

  q(x: number, j: number, content: QContent = "coin"): this {
    this.set(x, j, T_QUESTION);
    this.qContent.set(this.idx(x, j), content);
    return this;
  }

  plat(x0: number, x1: number, j: number): this {
    for (let x = x0; x < x1; x++) this.set(x, j, T_PLATFORM);
    return this;
  }

  /** 2 格宽的水管：从 groundY 往上砌到 topY（不含 topY） */
  pipe(x: number, groundY: number, topY: number): this {
    for (let j = groundY; j < topY; j++) {
      this.set(x, j, T_PIPE);
      this.set(x + 1, j, T_PIPE);
    }
    return this;
  }

  coin(x: number, j: number): this {
    this.coins.push({ x: x + 0.5, y: j + 0.5 });
    return this;
  }

  coinRow(x0: number, x1: number, j: number): this {
    for (let x = x0; x < x1; x++) this.coin(x, j);
    return this;
  }

  coinArc(cx: number, j: number, n = 5): this {
    for (let i = 0; i < n; i++) {
      const x = cx - (n - 1) / 2 + i;
      const up = Math.round(Math.sin((Math.PI * i) / (n - 1)) * 2);
      this.coins.push({ x: x + 0.5, y: j + up + 0.5 });
    }
    return this;
  }

  enemy(kind: EnemyKind, x: number, y: number, opts: { dir?: 1 | -1; range?: number; speed?: number; phase?: number } = {}): this {
    this.spawns.push({ kind, x: x + 0.5, y, ...opts });
    return this;
  }

  mover(x: number, y: number, width: number, dx: number, dy: number, period: number, phase = 0): this {
    this.moves.push({ x, y, width, dx, dy, period, phase });
    return this;
  }

  spring(x: number, y: number): this {
    this.springs.push({ x: x + 0.5, y });
    return this;
  }

  spike(x0: number, x1: number, y: number): this {
    for (let x = x0; x < x1; x++) this.spikes.push({ x: x + 0.5, y });
    return this;
  }

  checkpoint(x: number, y: number): this {
    this.checkpoints.push({ x: x + 0.5, y });
    return this;
  }

  tree(x: number, y: number, s = 1, flip = false): this {
    this.trees.push({ x, y, s, flip });
    return this;
  }

  build(): LevelDef {
    return {
      id: this.id,
      name: this.name,
      nameEn: this.nameEn,
      theme: this.theme,
      width: this.W,
      height: this.H,
      tiles: this.tiles,
      qContent: this.qContent,
      coins: this.coins,
      spawns: this.spawns,
      moves: this.moves,
      springs: this.springs,
      spikes: this.spikes,
      checkpoints: this.checkpoints,
      flag: this.flag,
      trees: this.trees,
      start: this.start,
      time: this.time,
    };
  }
}

// 1-1 青草坡（day）：教学关 —— 问号砖、两只芽芽怪、2-3 格小坑、弹簧与移动平台
function level11(): LevelDef {
  const b = new Builder("1-1", "青草坡", "Clover Slope", "day", 186, 300);
  b.start = { x: 2.5, y: 4 };
  b.ground(0, 16, 4);
  // 开局问号砖
  b.brick(7, 8, 8).q(8, 8, "fruit").brick(9, 10, 8).q(10, 8, "coin").q(11, 8, "coin");
  b.coinArc(8.5, 9, 3);
  b.enemy("sprout", 13, 4);
  // 2 格小坑
  b.ground(18, 34, 4);
  b.coinRow(18, 20, 6);
  b.enemy("sprout", 23, 4);
  b.enemy("sprout", 27, 4);
  b.brick(24, 25, 8).q(25, 8, "coin").brick(26, 28, 8);
  // 3 格坑 + 平台
  b.ground(37, 52, 4);
  b.coinArc(35.5, 6, 5);
  b.enemy("shellbug", 44, 4);
  b.q(40, 8, "bell").brick(41, 43, 8);
  b.checkpoint(47, 4);
  // 台阶 + 坑 + 高台
  b.ground(52, 58, 5);
  b.ground(58, 64, 6);
  b.coinRow(53, 56, 6);
  b.enemy("sprout", 60, 6);
  // 4 格宽的坑，上方 3 个木头浮台
  b.plat(65, 67, 7).plat(68, 70, 8).plat(71, 73, 7);
  b.coinRow(65, 67, 8).coinRow(71, 73, 8);
  b.ground(74, 92, 6);
  b.enemy("shellbug", 80, 6);
  b.enemy("sprout", 86, 6);
  b.brick(78, 79, 10).q(79, 10, "coin").brick(80, 81, 10);
  b.coinArc(83, 8, 5);
  // 水管 + 移动平台过 6 格坑
  b.pipe(88, 6, 8);
  b.mover(97, 7.5, 3, 6, 0, 3.6);
  b.coinRow(94, 102, 10);
  // 地面一直铺到 134，弹簧 (130) 踩在草地上；高台压在草地右缘上方，之后 6 格坑从高台跳下跨越
  b.ground(104, 134, 4);
  b.enemy("flutter", 112, 7.2, { range: 2.6, speed: 1.1 });
  b.enemy("sprout", 118, 4);
  b.enemy("shellbug", 123, 4);
  b.brick(110, 112, 8).q(112, 8, "coin").brick(113, 115, 8);
  b.q(120, 8, "fruit");
  b.checkpoint(115, 4);
  // 弹簧 + 高砖台（平台加宽到 7 格：行走 / 奔跑起跳都能落在台面上）
  b.spring(130, 4);
  b.plat(132, 139, 9);
  b.coinRow(132, 139, 10);
  b.ground(140, 160, 4);
  b.enemy("spiky", 146, 4);
  b.enemy("sprout", 152, 4);
  b.coinArc(144, 6, 5);
  b.pipe(156, 4, 6);
  // 阶梯到终点
  b.ground(160, 163, 5);
  b.ground(163, 166, 6);
  b.ground(166, 169, 7);
  b.ground(169, 186, 8);
  b.coinRow(161, 164, 6).coinRow(167, 170, 9);
  b.flag = { x: 180, y: 8 };
  b.checkpoint(170, 8);
  b.tree(4, 4, 1.0).tree(10, 4, 0.85, true).tree(21, 4, 1.1).tree(31, 4, 0.9, true);
  b.tree(50, 4, 1.0).tree(56, 5, 0.8).tree(76, 6, 1.05, true).tree(84, 6, 0.9);
  b.tree(108, 4, 1.1).tree(140, 4, 0.95, true).tree(150, 4, 1.0).tree(172, 8, 1.1, true).tree(184, 8, 0.9);
  return b.build();
}

// 1-2 落日溪谷（sunset）：更多坑与平台、铁壳虫与扑扑蛾
function level12(): LevelDef {
  const b = new Builder("1-2", "落日溪谷", "Sunset Gully", "sunset", 214, 300);
  b.start = { x: 2.5, y: 4 };
  b.ground(0, 14, 4);
  b.brick(6, 7, 8).q(7, 8, "fruit").brick(8, 10, 8);
  b.enemy("sprout", 11, 4);
  // 分离的浮岛
  b.ground(17, 26, 5);
  b.coinArc(15.5, 7, 3);
  b.enemy("shellbug", 21, 5);
  b.plat(28, 30, 7).plat(31, 33, 8);
  b.coinRow(28, 30, 8).coinRow(31, 33, 9);
  b.ground(35, 48, 6);
  b.enemy("flutter", 41, 9.4, { range: 2.8, speed: 1.2 });
  b.enemy("sprout", 44, 6);
  b.q(38, 10, "coin").q(39, 10, "coin").brick(40, 41, 10);
  b.checkpoint(43, 6);
  // 移动平台越过 8 格大坑
  b.mover(54, 8, 3.2, 0, 4.5, 4.2);
  b.coinRow(50, 57, 12);
  b.ground(60, 78, 4);
  b.enemy("shellbug", 65, 4);
  b.enemy("shellbug", 72, 4);
  b.brick(64, 66, 8).q(66, 8, "bell").brick(67, 69, 8);
  b.spring(75, 4);
  b.plat(79, 84, 9);
  b.coinRow(79, 84, 10);
  // 刺刺球巡逻 + 悬空砖
  b.ground(85, 104, 4);
  b.enemy("spiky", 91, 4);
  b.enemy("sprout", 98, 4);
  b.spike(95, 97, 4);
  b.brick(88, 90, 8).q(90, 8, "coin").brick(91, 93, 8);
  b.coinArc(96, 6, 5);
  b.checkpoint(100, 4);
  // 双台阶 + 缺口
  b.ground(104, 108, 5);
  b.ground(108, 112, 6);
  b.coinRow(105, 108, 6);
  b.plat(113, 115, 7);
  b.coinArc(118, 8, 5);
  b.ground(121, 140, 7);
  b.enemy("flutter", 127, 10.2, { range: 3.0, speed: 1.35 });
  b.enemy("flutter", 133, 11.0, { range: 2.2, speed: 1.65, phase: 2 });
  b.enemy("shellbug", 137, 7);
  b.q(124, 11, "fruit").brick(125, 127, 11);
  b.checkpoint(130, 7);
  // 水管阵列 + 大移动平台
  b.pipe(142, 7, 10);
  b.mover(150, 8, 3.4, 7, 0, 4.0);
  b.coinRow(145, 156, 12);
  b.ground(158, 180, 5);
  b.enemy("sprout", 163, 5);
  b.enemy("spiky", 171, 5);
  b.brick(164, 166, 9).q(166, 9, "coin").brick(167, 169, 9);
  b.coinArc(170, 8, 5);
  b.plat(172, 176, 10);
  b.coinRow(172, 176, 11);
  // 终点阶梯
  b.ground(182, 185, 6);
  b.ground(185, 188, 7);
  b.ground(188, 191, 8);
  b.ground(191, 214, 9);
  b.coinRow(183, 186, 7).coinRow(188, 191, 9);
  b.flag = { x: 206, y: 9 };
  b.checkpoint(193, 9);
  b.tree(3, 4, 1.0).tree(9, 4, 0.9, true).tree(19, 5, 1.0).tree(38, 6, 1.1, true);
  b.tree(45, 6, 0.9).tree(63, 4, 1.0).tree(70, 4, 0.85, true).tree(88, 4, 1.0);
  b.tree(101, 4, 0.9).tree(123, 7, 1.05, true).tree(134, 7, 0.9).tree(160, 5, 1.0);
  b.tree(167, 5, 0.9, true).tree(196, 9, 1.05).tree(210, 9, 0.9, true);
  return b.build();
}

// 1-3 星灯山丘（night）：夜间高难度 —— 浮台跳、连续坑、守卫密集
function level13(): LevelDef {
  const b = new Builder("1-3", "星灯山丘", "Lantern Hill", "night", 222, 320);
  b.start = { x: 2.5, y: 4 };
  b.ground(0, 12, 4);
  b.q(6, 8, "fruit").brick(7, 9, 8).q(9, 8, "coin");
  b.enemy("sprout", 10, 4);
  // 一串浮台
  b.plat(14, 16, 6).plat(18, 20, 8).plat(22, 24, 9);
  b.coinRow(14, 16, 7).coinRow(18, 20, 9).coinRow(22, 24, 10);
  b.ground(26, 42, 9);
  b.enemy("shellbug", 31, 9);
  b.enemy("flutter", 36, 12, { range: 2.6, speed: 1.3 });
  b.brick(28, 30, 12).q(30, 12, "bell").brick(31, 33, 12);
  b.checkpoint(38, 9);
  // 大坑 + 水平 / 垂直移动平台
  b.mover(46, 9, 3, 5, 0, 3.8);
  b.mover(57, 8, 3, 0, 4.5, 4.4);
  b.coinRow(43, 60, 12);
  b.ground(62, 80, 6);
  b.enemy("spiky", 68, 6);
  b.enemy("sprout", 73, 6);
  b.spike(71, 73, 6);
  b.q(65, 10, "coin").brick(66, 68, 10);
  b.coinArc(70, 8, 5);
  b.spring(77, 6);
  b.ground(81, 84, 9);
  b.coinRow(81, 84, 10);
  b.ground(84, 88, 11);
  b.enemy("flutter", 90, 12.4, { range: 2.8, speed: 1.5 });
  b.enemy("flutter", 95, 13.2, { range: 2.4, speed: 1.75, phase: 1.5 });
  b.plat(90, 92, 11).plat(94, 96, 12).plat(98, 100, 11);
  b.coinRow(90, 92, 12).coinRow(94, 96, 13).coinRow(98, 100, 12);
  b.ground(102, 120, 10);
  b.enemy("shellbug", 107, 10);
  b.enemy("shellbug", 114, 10);
  b.brick(108, 110, 14).q(110, 14, "fruit").brick(111, 113, 14);
  b.checkpoint(116, 10);
  // 下坡 + 刺带
  b.ground(120, 132, 8);
  b.spike(124, 127, 8);
  b.enemy("sprout", 129, 8);
  b.ground(132, 150, 5);
  b.enemy("spiky", 138, 5);
  b.enemy("flutter", 143, 8.2, { range: 3.0, speed: 1.4 });
  b.q(136, 9, "coin").brick(137, 139, 9);
  b.coinArc(142, 7, 5);
  b.pipe(146, 5, 7);
  b.spring(149, 5);
  // 浮台连跳
  b.plat(152, 154, 8).plat(156, 158, 9).plat(160, 162, 8);
  b.coinRow(152, 154, 9).coinRow(160, 162, 9);
  b.ground(164, 186, 7);
  b.enemy("spiky", 170, 7);
  b.enemy("shellbug", 176, 7);
  b.enemy("sprout", 181, 7);
  b.brick(168, 170, 11).q(170, 11, "coin").brick(171, 173, 11);
  b.checkpoint(178, 7);
  // 终点前的高台阶
  b.ground(186, 189, 8);
  b.ground(189, 192, 9);
  b.ground(192, 195, 10);
  b.ground(195, 222, 11);
  b.coinRow(187, 190, 9).coinRow(193, 196, 11);
  b.flag = { x: 214, y: 11 };
  b.checkpoint(198, 11);
  b.tree(3, 4, 1.0).tree(8, 4, 0.9, true).tree(29, 9, 1.05).tree(35, 9, 0.9, true);
  b.tree(64, 6, 1.0).tree(78, 6, 0.85).tree(104, 10, 1.0, true).tree(118, 10, 0.9);
  b.tree(134, 5, 1.0).tree(140, 5, 0.9, true).tree(166, 7, 1.0).tree(183, 7, 0.9);
  b.tree(200, 11, 1.05, true).tree(218, 11, 0.9);
  return b.build();
}

export const LEVEL_COUNT = 3;

export function buildLevel(index: number): LevelDef {
  if (index <= 0) return level11();
  if (index === 1) return level12();
  return level13();
}

export const LEVEL_META = [
  { id: "1-1", name: "青草坡", nameEn: "Clover Slope", theme: "day" as Theme },
  { id: "1-2", name: "落日溪谷", nameEn: "Sunset Gully", theme: "sunset" as Theme },
  { id: "1-3", name: "星灯山丘", nameEn: "Lantern Hill", theme: "night" as Theme },
];
