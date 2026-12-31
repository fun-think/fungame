/** 文案与展示辅助：座位、难度、数字与时间格式化。 */
import type { Seat } from "./engine.ts";
import { i18n } from "./i18n.ts";

export type Difficulty = "easy" | "normal" | "hard";

export const SEAT_COLORS: Record<Seat, string> = {
  0: "#e2483d",
  1: "#e6a13c",
  2: "#e8637a",
};

export function seatName(seat: Seat): string {
  return i18n.t(`seat.${seat}.name`);
}

export function seatTitle(seat: Seat): string {
  return i18n.t(`seat.${seat}.title`);
}

export function seatTag(seat: Seat): string {
  return i18n.t(`seat.${seat}.tag`);
}

export interface DifficultyMeta {
  id: Difficulty;
  pips: number;
}

export const DIFFICULTY_META: DifficultyMeta[] = [
  { id: "easy", pips: 1 },
  { id: "normal", pips: 2 },
  { id: "hard", pips: 3 },
];

export interface DifficultyInfo extends DifficultyMeta {
  name: string;
  room: string;
  tag: string;
  desc: string;
  /** 底分系数提示（展示用） */
  hint: string;
}

export function difficultyInfo(d: Difficulty): DifficultyInfo {
  const pips = DIFFICULTY_META.find((m) => m.id === d)?.pips ?? 1;
  return {
    id: d,
    pips,
    name: i18n.t(`room.${d}.name`),
    room: i18n.t(`room.${d}.room`),
    tag: i18n.t(`room.${d}.tag`),
    desc: i18n.t(`room.${d}.desc`),
    hint: i18n.t(`room.${d}.hint`),
  };
}

export function difficultyName(d: Difficulty): string {
  return i18n.t(`room.${d}.name`);
}

export function formatNumber(n: number): string {
  const locale = i18n.getLocale() === "en" ? "en-US" : "zh-CN";
  return Math.round(n).toLocaleString(locale);
}

export function formatCoins(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${formatNumber(Math.abs(n))}`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function bidLabel(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (value === 0) return i18n.t("bid.noBid");
  return i18n.t(value === 1 ? "bid.labelOne" : "bid.label", { value });
}

export function roleLabel(isLandlord: boolean): string {
  return i18n.t(isLandlord ? "role.landlord" : "role.peasant");
}

export function roleName(role: "landlord" | "peasant" | "pending"): string {
  return i18n.t(`role.${role}`);
}
