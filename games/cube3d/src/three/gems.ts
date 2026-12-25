/**
 * 宝石色板：类型 id → 名称 / 颜色 / 形状（spec §4 的表，顺序与 `src/game` 的 type id 严格一致）。
 *
 * 几何体在模块级创建一次，6 个 `InstancedMesh` 共用同一份 —— 组件里绝不 `new` 几何体，
 * 否则每次重渲染都漏一份 GPU 缓冲。
 * 这里不 import React / R3F：色板与淡出规则要能在 node 环境的单测里直接断言。
 */
import {
  BoxGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  SphereGeometry,
  TetrahedronGeometry,
  TorusGeometry,
  type BufferGeometry,
} from "three";
import { REST_FADE } from "./pickerLogic";

export interface GemKind {
  name: string;
  hex: string;
  geometry: BufferGeometry;
}

/** 背景色：X-ray 淡出的混合终点（spec §8 只改 instanceColor，保持不透明）。App 的背景也用它，两边不会漂开。 */
export const BG_HEX = "#0a0c0e";

/** 顺序 = spec §4 表 = game 的 type id。关卡用 `typeCount` 取前 N 种。 */
export const GEM_KINDS: readonly GemKind[] = [
  { name: "方晶", hex: "#4fa8ff", geometry: new BoxGeometry(0.76, 0.76, 0.76) },
  { name: "棱晶", hex: "#ff6b4a", geometry: new IcosahedronGeometry(0.46) },
  { name: "八面", hex: "#5ce0a0", geometry: new OctahedronGeometry(0.52) },
  { name: "圆晶", hex: "#ffc94f", geometry: new SphereGeometry(0.42, 20, 14) },
  { name: "环晶", hex: "#c07bff", geometry: new TorusGeometry(0.3, 0.135, 12, 20) },
  { name: "锥晶", hex: "#ff7bc0", geometry: new TetrahedronGeometry(0.56) },
];

/**
 * 淡出量夹回 [0,1]。非有限值是坏数据，不能一笔画成「不淡」—— 那会让一个坏条目变成「这块宝石死活
 * 不淡出」；正无穷按「彻底淡掉」，NaN / 负无穷按「不淡」（NaN 混进 instanceColor 会渲染成垃圾）。
 */
export function clampFade(v: number): number {
  if (Number.isFinite(v)) return Math.min(1, Math.max(0, v));
  return v > 0 ? 1 : 0;
}

/**
 * 某个格的淡出量（spec §8 的 X-ray 分档）：
 * 1. `fadeMap` 优先 —— 那是 Picker 用 `pickerLogic.fadeLevels` 算好写进 store 的，里面**只有鬼影**
 *    （射线上比目标更近的格，0.85）；
 * 2. 没有记录的格：悬停的那个格 0（**目标格就是靠这条拿到 0，不在 `fadeMap` 里**），其余 0.25；
 * 3. 没悬停：0。
 *
 * 只有**悬停**参与（spec §8 原文）：选中不参与分层，否则选中一颗宝石会把整块体积都压暗 0.25。
 * Task 14 落地前 `fadeMap` 恒为空 Map —— 走第 3 档，全部不淡，不需要为它特判。
 */
export function fadeOf(
  cell: number,
  fadeMap: ReadonlyMap<number, number>,
  hovered: number | null,
): number {
  const mapped = fadeMap.get(cell);
  if (mapped !== undefined) return clampFade(mapped);
  if (hovered === null) return 0;
  return cell === hovered ? 0 : REST_FADE;
}
