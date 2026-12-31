import { i18n } from "./i18n.ts";
import type { Difficulty, EndReason, Mode } from "./types.ts";

export interface DifficultyMeta {
  id: Difficulty;
  pips: number;
}

export const DIFFICULTY_META: DifficultyMeta[] = [
  { id: "easy", pips: 1 },
  { id: "normal", pips: 2 },
  { id: "hard", pips: 3 },
];

export function difficultyName(id: Difficulty): string {
  return i18n.t(`difficulty.${id}.name`);
}

export function reasonText(reason: EndReason): string {
  return i18n.t(`reason.${reason}`);
}

export function modeText(mode: Mode): string {
  return i18n.t(`mode.${mode}`);
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m <= 0) return i18n.t("time.seconds", { s });
  return i18n.t("time.duration", { m, s: String(s).padStart(2, "0") });
}

/** 双方各吃掉对方棋子的数量之和（不含将帅） */
export function capturedCount(list: number[]): number {
  let n = 0;
  for (const p of list) {
    if (Math.abs(p) !== 1) n++;
  }
  return n;
}
