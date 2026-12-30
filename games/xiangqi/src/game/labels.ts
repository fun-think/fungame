import type { Difficulty, EndReason, Mode } from "./types.ts";

export interface DifficultyMeta {
  id: Difficulty;
  name: string;
  tag: string;
  desc: string;
  pips: number;
}

export const DIFFICULTY_META: DifficultyMeta[] = [
  { id: "easy", name: "初出茅庐", tag: "轻松", desc: "偶有疏漏，适合初识棋局", pips: 1 },
  { id: "normal", name: "棋逢对手", tag: "标准", desc: "三步推演，攻守有度", pips: 2 },
  { id: "hard", name: "国手弈者", tag: "挑战", desc: "五层算路，步步紧逼", pips: 3 },
];

export function difficultyName(id: Difficulty): string {
  return DIFFICULTY_META.find((d) => d.id === id)?.name ?? id;
}

export const REASON_TEXT: Record<EndReason, string> = {
  checkmate: "将死 · 无可应将",
  stalemate: "困毙 · 无子可动",
  resign: "一方认输",
  repetition: "三次重复局面 · 判和",
  "no-progress": "六十回合无进展 · 判和",
};

export const MODE_TEXT: Record<Mode, string> = {
  ai: "人机对弈",
  local: "双人对弈",
};

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatDurationZh(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m <= 0) return `${s} 秒`;
  return `${m} 分 ${String(s).padStart(2, "0")} 秒`;
}

/** 双方各吃掉对方棋子的数量之和（不含将帅） */
export function capturedCount(list: number[]): number {
  let n = 0;
  for (const p of list) {
    if (Math.abs(p) !== 1) n++;
  }
  return n;
}
