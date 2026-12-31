/** 琳琅宝阁核心常量（逻辑格 1.0 单位 = 1 格，与场景 CELL 对应；时间单位：秒）。 */

export const TICK = 1 / 60;
export const CELL = 1.0;

/** 连击：两次成功消除间隔不超过 5 秒则连击 +1；按连击数提升倍率。 */
export const COMBO_WINDOW = 5;
export const MATCH_BASE = 100;

export const HINT_TTL = 1.9;
export const BLOCKED_TTL = 0.5;
export const INTERMISSION_TIME = 2.8;

export const CLEAR_BASE = 500;
export const CLEAR_TIME_BONUS = 10;
export const VICTORY_BASE = 1000;
export const VICTORY_TIME_BONUS = 20;

export interface ComboTier {
  min: number;
  mult: number;
  label: string;
  labelKey: string;
}

/** 连击倍率档位（从高到低匹配）。 */
export const COMBO_TIERS: ComboTier[] = [
  { min: 15, mult: 3, label: "琳琅满目", labelKey: "combo.tier.dazzling" },
  { min: 10, mult: 2.5, label: "行云流水", labelKey: "combo.tier.flowing" },
  { min: 6, mult: 2, label: "慧眼如炬", labelKey: "combo.tier.keen" },
  { min: 3, mult: 1.5, label: "渐入佳境", labelKey: "combo.tier.zone" },
];

export function comboMult(combo: number): number {
  for (const tier of COMBO_TIERS) if (combo >= tier.min) return tier.mult;
  return 1;
}

export function comboTier(combo: number): ComboTier | null {
  for (const tier of COMBO_TIERS) if (combo >= tier.min) return tier;
  return null;
}

export type RelicKind = "jade" | "lantern" | "teapot" | "ingot" | "fan" | "gourd" | "seal" | "coin" | "abacus" | "bell";

export interface RelicDef {
  id: RelicKind;
  name: string;
  nameEn: string;
  color: string;
  blurb: string;
}

/** 十种珍宝（前 8 种用于第一层，后两种在第二、三层加入）。顺序即格子里的数值编码 0..9。 */
export const RELICS: RelicDef[] = [
  { id: "jade", name: "玉璧", nameEn: "Jade Bi", color: "#4fd69c", blurb: "温润青玉，云纹绕璧" },
  { id: "lantern", name: "宫灯", nameEn: "Palace Lantern", color: "#ff6b57", blurb: "六角宫灯，金瓦朱纱" },
  { id: "teapot", name: "紫砂壶", nameEn: "Zisha Teapot", color: "#c07a4a", blurb: "宜兴紫泥，云纹描金" },
  { id: "ingot", name: "金元宝", nameEn: "Gold Ingot", color: "#ffd24a", blurb: "船形金锭，瑞气盈门" },
  { id: "fan", name: "折扇", nameEn: "Painted Fan", color: "#ff9ec4", blurb: "牡丹折扇，扇底生风" },
  { id: "gourd", name: "青花葫芦", nameEn: "Porcelain Gourd", color: "#6ab2ff", blurb: "青花双珠，福禄绵长" },
  { id: "seal", name: "玉玺", nameEn: "Jade Seal", color: "#b8f2d0", blurb: "螭兽为钮，金带缠身" },
  { id: "coin", name: "铜钱", nameEn: "Gold Coin", color: "#ffb52e", blurb: "方孔圆钱，红绳系福" },
  { id: "abacus", name: "算盘", nameEn: "Golden Abacus", color: "#e59a55", blurb: "金珠玉算，招财进宝" },
  { id: "bell", name: "铜铃", nameEn: "Bronze Bell", color: "#e8c46a", blurb: "玉柄金铃，清音绕梁" },
];

export const RELIC_COUNT = RELICS.length;

export interface StageDef {
  id: number;
  no: string;
  name: string;
  nameEn: string;
  tagline: string;
  cols: number;
  rows: number;
  kinds: number;
  time: number;
  hints: number;
  shuffles: number;
}

/** 三座阁楼：8×6（8 种珍宝，75 s）→ 10×8（10 种，105 s）→ 12×8（10 种，130 s）。 */
export const STAGES: StageDef[] = [
  {
    id: 1,
    no: "第一层",
    name: "听雨轩",
    nameEn: "RAIN PAVILION",
    tagline: "八种珍宝 · 轻松入门",
    cols: 8,
    rows: 6,
    kinds: 8,
    time: 75,
    hints: 3,
    shuffles: 3,
  },
  {
    id: 2,
    no: "第二层",
    name: "藏珍阁",
    nameEn: "TREASURE VAULT",
    tagline: "十种珍宝 · 算盘与铜铃登场",
    cols: 10,
    rows: 8,
    kinds: 10,
    time: 105,
    hints: 3,
    shuffles: 3,
  },
  {
    id: 3,
    no: "第三层",
    name: "摘星楼",
    nameEn: "STAR TOWER",
    tagline: "十二列大阵 · 终极眼力考验",
    cols: 12,
    rows: 8,
    kinds: 10,
    time: 130,
    hints: 3,
    shuffles: 2,
  },
];

export type Rank = "S" | "A" | "B" | "C" | "D";

export interface RankInfo {
  rank: Rank;
  title: string;
  titleEn: string;
}

const RANKS: Record<Rank, RankInfo> = {
  S: { rank: "S", title: "琳琅宗师", titleEn: "Grand Connoisseur" },
  A: { rank: "A", title: "火眼金睛", titleEn: "Golden Gaze" },
  B: { rank: "B", title: "慧眼识珍", titleEn: "Sharp Appraiser" },
  C: { rank: "C", title: "初窥门径", titleEn: "Apprentice" },
  D: { rank: "D", title: "宝山空回", titleEn: "Empty-Handed" },
};

/** 通关按分数评级；超时按已闯过的层数评级。 */
export function rankOf(won: boolean, score: number, stagesCleared: number): RankInfo {
  if (won) {
    const rank: Rank = score >= 34500 ? "S" : score >= 30000 ? "A" : score >= 24000 ? "B" : "C";
    return RANKS[rank];
  }
  return RANKS[stagesCleared >= 2 ? "C" : "D"];
}

/** 音效名（与 public/audio/*.mp3 对应）。 */
export type SfxName =
  | "select"
  | "match"
  | "combo"
  | "invalid"
  | "hint"
  | "shuffle"
  | "deadlock"
  | "stage"
  | "win"
  | "fail"
  | "tick"
  | "ui";

/** 世界坐标 ↔ 格坐标（逻辑层用格坐标，渲染层负责换算；棋盘中心为原点）。 */
export function cellToWorldX(c: number, cols: number): number {
  return (c - (cols - 1) / 2) * CELL;
}

export function cellToWorldZ(r: number, rows: number): number {
  return (r - (rows - 1) / 2) * CELL;
}

/** 含外圈的填充坐标（0..cols+1 / 0..rows+1）→ 世界坐标；用于连线路径。 */
export function paddedToWorldX(pc: number, cols: number): number {
  return (pc - (cols + 1) / 2) * CELL;
}

export function paddedToWorldZ(pr: number, rows: number): number {
  return (pr - (rows + 1) / 2) * CELL;
}
