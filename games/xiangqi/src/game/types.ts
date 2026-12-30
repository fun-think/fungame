/** 中国象棋基础类型与棋盘常量。棋盘 9 列 × 10 行，红方在 y=0（下方），黑方在 y=9（上方）。 */

export const FILES = 9;
export const RANKS = 10;
export const SQUARES = FILES * RANKS;

export const RED = 1;
export const BLACK = -1;
export type Side = 1 | -1;

/** 棋子类型（棋盘上存有符号整数：红为正、黑为负） */
export const KING = 1;
export const ADVISOR = 2;
export const ELEPHANT = 3;
export const HORSE = 4;
export const CHARIOT = 5;
export const CANNON = 6;
export const SOLDIER = 7;

export type PieceType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Move {
  from: number;
  to: number;
  /** 有符号棋子编码（红正黑负） */
  piece: number;
  /** 被吃棋子的有符号编码；0 表示空位 */
  captured: number;
}

export type Difficulty = "easy" | "normal" | "hard";
export type Mode = "ai" | "local";
export type Phase = "menu" | "playing" | "paused" | "over";
export type EndReason = "checkmate" | "stalemate" | "resign" | "repetition" | "no-progress";

export const sideOf = (piece: number): Side => (piece > 0 ? RED : BLACK);
export const typeOf = (piece: number): PieceType => Math.abs(piece) as PieceType;
export const sq = (x: number, y: number): number => y * FILES + x;
export const fileOf = (sqIndex: number): number => sqIndex % FILES;
export const rankOf = (sqIndex: number): number => Math.floor(sqIndex / FILES);
export const inBounds = (x: number, y: number): boolean => x >= 0 && x < FILES && y >= 0 && y < RANKS;

/** 九宫：红方 x∈[3,5], y∈[0,2]；黑方 x∈[3,5], y∈[7,9] */
export function inPalace(x: number, y: number, side: Side): boolean {
  if (x < 3 || x > 5) return false;
  return side === RED ? y <= 2 : y >= 7;
}

/** 是否已过河：红方 y≥5，黑方 y≤4 */
export function hasCrossedRiver(y: number, side: Side): boolean {
  return side === RED ? y >= 5 : y <= 4;
}

const PIECE_CHAR_RED: Record<number, string> = {
  [KING]: "帥",
  [ADVISOR]: "仕",
  [ELEPHANT]: "相",
  [HORSE]: "馬",
  [CHARIOT]: "車",
  [CANNON]: "炮",
  [SOLDIER]: "兵",
};

const PIECE_CHAR_BLACK: Record<number, string> = {
  [KING]: "將",
  [ADVISOR]: "士",
  [ELEPHANT]: "象",
  [HORSE]: "馬",
  [CHARIOT]: "車",
  [CANNON]: "砲",
  [SOLDIER]: "卒",
};

/** 棋子正面刻字（传统繁体，红黑炮字不同） */
export function pieceChar(piece: number): string {
  return piece > 0 ? PIECE_CHAR_RED[Math.abs(piece)] : PIECE_CHAR_BLACK[Math.abs(piece)];
}

const NOTATION_NAME_RED: Record<number, string> = {
  [KING]: "帅",
  [ADVISOR]: "仕",
  [ELEPHANT]: "相",
  [HORSE]: "马",
  [CHARIOT]: "车",
  [CANNON]: "炮",
  [SOLDIER]: "兵",
};

const NOTATION_NAME_BLACK: Record<number, string> = {
  [KING]: "将",
  [ADVISOR]: "士",
  [ELEPHANT]: "象",
  [HORSE]: "马",
  [CHARIOT]: "车",
  [CANNON]: "炮",
  [SOLDIER]: "卒",
};

export function pieceNotationName(piece: number): string {
  return piece > 0 ? NOTATION_NAME_RED[Math.abs(piece)] : NOTATION_NAME_BLACK[Math.abs(piece)];
}

/** 棋子价值（AI 评估与界面展示共用） */
export const PIECE_VALUE: Record<number, number> = {
  [KING]: 10000,
  [ADVISOR]: 200,
  [ELEPHANT]: 200,
  [HORSE]: 400,
  [CHARIOT]: 900,
  [CANNON]: 450,
  [SOLDIER]: 100,
};

export function sideLabel(side: Side): string {
  return side === RED ? "红方" : "黑方";
}
