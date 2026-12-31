/** 中国象棋规则引擎（纯函数、零依赖）。 */
import {
  ADVISOR,
  BLACK,
  CANNON,
  CHARIOT,
  ELEPHANT,
  FILES,
  HORSE,
  KING,
  RANKS,
  RED,
  SOLDIER,
  SQUARES,
  fileOf,
  hasCrossedRiver,
  inBounds,
  inPalace,
  pieceNotationName,
  rankOf,
  sideOf,
  sq,
  typeOf,
  type EndReason,
  type Move,
  type Side,
} from "./types.ts";

const ORTHO: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

const DIAG: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** 马：[dx, dy, 蹩马腿 dx, 蹩马腿 dy] */
const HORSE_STEPS: readonly (readonly [number, number, number, number])[] = [
  [1, 2, 0, 1],
  [-1, 2, 0, 1],
  [1, -2, 0, -1],
  [-1, -2, 0, -1],
  [2, 1, 1, 0],
  [2, -1, 1, 0],
  [-2, 1, -1, 0],
  [-2, -1, -1, 0],
];

/** 象：[dx, dy, 象眼 dx, 象眼 dy] */
const ELEPHANT_STEPS: readonly (readonly [number, number, number, number])[] = [
  [2, 2, 1, 1],
  [2, -2, 1, -1],
  [-2, 2, -1, 1],
  [-2, -2, -1, -1],
];

/** 初始局面 */
export function createInitialBoard(): Int8Array {
  const b = new Int8Array(SQUARES);
  const back = [CHARIOT, HORSE, ELEPHANT, ADVISOR, KING, ADVISOR, ELEPHANT, HORSE, CHARIOT];
  for (let x = 0; x < FILES; x++) {
    b[sq(x, 0)] = back[x];
    b[sq(x, 9)] = -back[x];
  }
  b[sq(1, 2)] = CANNON;
  b[sq(7, 2)] = CANNON;
  b[sq(1, 7)] = -CANNON;
  b[sq(7, 7)] = -CANNON;
  for (const x of [0, 2, 4, 6, 8]) {
    b[sq(x, 3)] = SOLDIER;
    b[sq(x, 6)] = -SOLDIER;
  }
  return b;
}

export function cloneBoard(board: Int8Array): Int8Array {
  return board.slice();
}

/** 在副本上执行走子并返回新棋盘 */
export function applyMove(board: Int8Array, move: Move): Int8Array {
  const next = board.slice();
  next[move.from] = 0;
  next[move.to] = move.piece;
  return next;
}

export function findKing(board: Int8Array, side: Side): number {
  const target = side * KING;
  for (let i = 0; i < SQUARES; i++) {
    if (board[i] === target) return i;
  }
  return -1;
}

/** 生成某一格棋子的全部伪合法着法（不检查己方将帅是否被将） */
export function pseudoMovesFrom(board: Int8Array, from: number, out: Move[] = []): Move[] {
  const piece = board[from];
  if (piece === 0) return out;
  const side = sideOf(piece);
  const t = typeOf(piece);
  const fx = fileOf(from);
  const fy = rankOf(from);

  const pushTo = (tx: number, ty: number): boolean => {
    if (!inBounds(tx, ty)) return false;
    const to = sq(tx, ty);
    const target = board[to];
    if (target !== 0 && sideOf(target) === side) return false;
    out.push({ from, to, piece, captured: target });
    return true;
  };

  switch (t) {
    case KING: {
      for (const [dx, dy] of ORTHO) {
        const tx = fx + dx;
        const ty = fy + dy;
        if (inPalace(tx, ty, side)) pushTo(tx, ty);
      }
      // 飞将：同列无遮挡可“飞”吃对方将帅
      const step = side;
      for (let ty = fy + step; ty >= 0 && ty < RANKS; ty += step) {
        const p = board[sq(fx, ty)];
        if (p !== 0) {
          if (p === -side * KING) out.push({ from, to: sq(fx, ty), piece, captured: p });
          break;
        }
      }
      break;
    }
    case ADVISOR: {
      for (const [dx, dy] of DIAG) {
        const tx = fx + dx;
        const ty = fy + dy;
        if (inPalace(tx, ty, side)) pushTo(tx, ty);
      }
      break;
    }
    case ELEPHANT: {
      for (const [dx, dy, ex, ey] of ELEPHANT_STEPS) {
        const tx = fx + dx;
        const ty = fy + dy;
        if (!inBounds(tx, ty)) continue;
        if (side === RED ? ty > 4 : ty < 5) continue; // 象不过河
        if (board[sq(fx + ex, fy + ey)] !== 0) continue; // 塞象眼
        pushTo(tx, ty);
      }
      break;
    }
    case HORSE: {
      for (const [dx, dy, lx, ly] of HORSE_STEPS) {
        const tx = fx + dx;
        const ty = fy + dy;
        if (!inBounds(tx, ty)) continue;
        if (board[sq(fx + lx, fy + ly)] !== 0) continue; // 蹩马腿
        pushTo(tx, ty);
      }
      break;
    }
    case CHARIOT: {
      for (const [dx, dy] of ORTHO) {
        let tx = fx + dx;
        let ty = fy + dy;
        while (inBounds(tx, ty)) {
          const to = sq(tx, ty);
          const target = board[to];
          if (target === 0) {
            out.push({ from, to, piece, captured: 0 });
          } else {
            if (sideOf(target) !== side) out.push({ from, to, piece, captured: target });
            break;
          }
          tx += dx;
          ty += dy;
        }
      }
      break;
    }
    case CANNON: {
      for (const [dx, dy] of ORTHO) {
        let tx = fx + dx;
        let ty = fy + dy;
        let hasScreen = false;
        while (inBounds(tx, ty)) {
          const to = sq(tx, ty);
          const target = board[to];
          if (!hasScreen) {
            if (target === 0) {
              out.push({ from, to, piece, captured: 0 });
            } else {
              hasScreen = true; // 炮架
            }
          } else if (target !== 0) {
            if (sideOf(target) !== side) out.push({ from, to, piece, captured: target });
            break;
          }
          tx += dx;
          ty += dy;
        }
      }
      break;
    }
    case SOLDIER: {
      pushTo(fx, fy + side);
      if (hasCrossedRiver(fy, side)) {
        pushTo(fx - 1, fy);
        pushTo(fx + 1, fy);
      }
      break;
    }
    default:
      break;
  }
  return out;
}

/** 生成某一方的全部伪合法着法 */
export function pseudoMoves(board: Int8Array, side: Side, out: Move[] = []): Move[] {
  for (let i = 0; i < SQUARES; i++) {
    const p = board[i];
    if (p !== 0 && sideOf(p) === side) pseudoMovesFrom(board, i, out);
  }
  return out;
}

/** 判断 side 方的将帅是否被将军。 */
export function isKingInCheck(board: Int8Array, side: Side): boolean {
  const ksq = findKing(board, side);
  if (ksq < 0) return true;
  const kx = fileOf(ksq);
  const ky = rankOf(ksq);
  const enemy: Side = side === RED ? BLACK : RED;

  // 车、炮、将帅照面
  for (const [dx, dy] of ORTHO) {
    let x = kx + dx;
    let y = ky + dy;
    let hasScreen = false;
    while (inBounds(x, y)) {
      const p = board[sq(x, y)];
      if (p !== 0) {
        if (!hasScreen) {
          if (sideOf(p) === enemy) {
            const t = typeOf(p);
            if (t === CHARIOT) return true;
            if (t === KING && dx === 0) return true; // 将帅照面
          }
          hasScreen = true;
        } else {
          if (sideOf(p) === enemy && typeOf(p) === CANNON) return true;
          break;
        }
      }
      x += dx;
      y += dy;
    }
  }

  // 马（逆向：哪些马能踩到将帅，注意马腿在马的出发点一侧）
  for (const [dx, dy] of HORSE_STEPS) {
    const sx = kx - dx;
    const sy = ky - dy;
    if (!inBounds(sx, sy)) continue;
    if (board[sq(sx, sy)] !== enemy * HORSE) continue;
    const lx = sx + (dx === 2 ? 1 : dx === -2 ? -1 : 0);
    const ly = sy + (dy === 2 ? 1 : dy === -2 ? -1 : 0);
    if (board[sq(lx, ly)] === 0) return true;
  }

  // 兵/卒
  if (enemy === RED) {
    if (ky - 1 >= 0 && board[sq(kx, ky - 1)] === RED * SOLDIER) return true;
    if (hasCrossedRiver(ky, RED)) {
      if (kx - 1 >= 0 && board[sq(kx - 1, ky)] === RED * SOLDIER) return true;
      if (kx + 1 < FILES && board[sq(kx + 1, ky)] === RED * SOLDIER) return true;
    }
  } else {
    if (ky + 1 < RANKS && board[sq(kx, ky + 1)] === BLACK * SOLDIER) return true;
    if (hasCrossedRiver(ky, BLACK)) {
      if (kx - 1 >= 0 && board[sq(kx - 1, ky)] === BLACK * SOLDIER) return true;
      if (kx + 1 < FILES && board[sq(kx + 1, ky)] === BLACK * SOLDIER) return true;
    }
  }
  return false;
}

/** 生成某一方的全部合法着法（过滤送将 / 照面 / 不应将） */
export function legalMoves(board: Int8Array, side: Side): Move[] {
  const pseudo: Move[] = [];
  pseudoMoves(board, side, pseudo);
  const legal: Move[] = [];
  const work = board.slice();
  for (const m of pseudo) {
    work[m.from] = 0;
    work[m.to] = m.piece;
    const ok = !isKingInCheck(work, side);
    work[m.from] = m.piece;
    work[m.to] = m.captured;
    if (ok) legal.push(m);
  }
  return legal;
}

/** 某一格棋子的合法着法 */
export function legalMovesFrom(board: Int8Array, from: number): Move[] {
  const piece = board[from];
  if (piece === 0) return [];
  const side = sideOf(piece);
  const pseudo = pseudoMovesFrom(board, from, []);
  const legal: Move[] = [];
  const work = board.slice();
  for (const m of pseudo) {
    work[m.from] = 0;
    work[m.to] = m.piece;
    const ok = !isKingInCheck(work, side);
    work[m.from] = m.piece;
    work[m.to] = m.captured;
    if (ok) legal.push(m);
  }
  return legal;
}

export interface GameStatus {
  side: Side;
  inCheck: boolean;
  moves: Move[];
  over: boolean;
  /** 胜方；和棋或未结束为 0 */
  winner: Side | 0;
  reason: EndReason | "playing";
}

/** 局面状态：无合法着法时，被将死或困毙均判负（中国象棋规则） */
export function getStatus(board: Int8Array, side: Side): GameStatus {
  const moves = legalMoves(board, side);
  const inCheck = isKingInCheck(board, side);
  if (moves.length === 0) {
    return {
      side,
      inCheck,
      moves,
      over: true,
      winner: side === RED ? BLACK : RED,
      reason: inCheck ? "checkmate" : "stalemate",
    };
  }
  return { side, inCheck, moves, over: false, winner: 0, reason: "playing" };
}

/* ------------------------------------------------------------------ */
/* 中文记谱                                                            */
/* ------------------------------------------------------------------ */

const CN_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function fileLabel(side: Side, x: number): string {
  // 红方从右向左记 一..九（x=8 是一路）；黑方从其右侧记 1..9（x=0 是 1 路）
  return side === RED ? CN_DIGITS[9 - x] : String(x + 1);
}

function countLabel(side: Side, n: number): string {
  return side === RED ? CN_DIGITS[n] : String(n);
}

/** 把着法转成中文记谱（如 炮二平五、马8进7）。 */
export function moveToChinese(boardBefore: Int8Array, move: Move): string {
  const side = sideOf(move.piece);
  const t = typeOf(move.piece);
  const fx = fileOf(move.from);
  const fy = rankOf(move.from);
  const tx = fileOf(move.to);
  const ty = rankOf(move.to);
  const name = pieceNotationName(move.piece);

  // 同列同兵种（含自身）
  const sameFile: number[] = [];
  for (let y = 0; y < RANKS; y++) {
    if (boardBefore[sq(fx, y)] === move.piece) sameFile.push(y);
  }
  sameFile.sort((a, b) => b * side - a * side); // 靠近对方九宫者为“前”

  let subject: string;
  if (sameFile.length <= 1) {
    subject = `${name}${fileLabel(side, fx)}`;
  } else {
    const idx = sameFile.indexOf(fy);
    let pos: string;
    if (sameFile.length === 2) pos = idx === 0 ? "前" : "后";
    else if (sameFile.length === 3) pos = idx === 0 ? "前" : idx === 1 ? "中" : "后";
    else pos = idx === 0 ? "前" : idx === sameFile.length - 1 ? "后" : countLabel(side, idx + 1);
    subject = `${pos}${name}`;
  }

  const dx = tx - fx;
  const dy = ty - fy;
  const forward = dy * side > 0;
  let action: string;
  if (t === HORSE || t === ADVISOR || t === ELEPHANT) {
    action = `${forward ? "进" : "退"}${fileLabel(side, tx)}`;
  } else if (dx === 0) {
    action = `${forward ? "进" : "退"}${countLabel(side, Math.abs(dy))}`;
  } else {
    action = `平${fileLabel(side, tx)}`;
  }
  return `${subject}${action}`;
}

/* ------------------------------------------------------------------ */
/* 英文记谱                                                            */
/* ------------------------------------------------------------------ */

const EN_PIECE_NAME: Record<number, string> = {
  [KING]: "General",
  [ADVISOR]: "Advisor",
  [ELEPHANT]: "Elephant",
  [HORSE]: "Horse",
  [CHARIOT]: "Chariot",
  [CANNON]: "Cannon",
  [SOLDIER]: "Soldier",
};

function enFile(side: Side, x: number): string {
  // 与中文记谱的数字一致：红方从右向左 1..9，黑方从其右侧 1..9
  return String(side === RED ? 9 - x : x + 1);
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${suffix}`;
}

/** 把着法转成英文记谱（如 Cannon 2→5、Horse 8+7、Chariot 9+1）。 */
export function moveToEnglish(boardBefore: Int8Array, move: Move): string {
  const side = sideOf(move.piece);
  const t = typeOf(move.piece);
  const fx = fileOf(move.from);
  const fy = rankOf(move.from);
  const tx = fileOf(move.to);
  const ty = rankOf(move.to);
  const name = EN_PIECE_NAME[t];

  // 同列同兵种（含自身）
  const sameFile: number[] = [];
  for (let y = 0; y < RANKS; y++) {
    if (boardBefore[sq(fx, y)] === move.piece) sameFile.push(y);
  }
  sameFile.sort((a, b) => b * side - a * side); // 靠近对方九宫者为“前”

  let subject: string;
  if (sameFile.length <= 1) {
    subject = `${name} ${enFile(side, fx)}`;
  } else {
    const idx = sameFile.indexOf(fy);
    let pos: string;
    if (sameFile.length === 2) pos = idx === 0 ? "Front" : "Rear";
    else if (sameFile.length === 3) pos = idx === 0 ? "Front" : idx === 1 ? "Middle" : "Rear";
    else pos = idx === 0 ? "Front" : idx === sameFile.length - 1 ? "Rear" : ordinal(idx + 1);
    subject = `${pos} ${name}`;
  }

  const dx = tx - fx;
  const dy = ty - fy;
  const forward = dy * side > 0;
  let action: string;
  if (t === HORSE || t === ADVISOR || t === ELEPHANT) {
    action = `${forward ? "+" : "-"}${enFile(side, tx)}`;
  } else if (dx === 0) {
    action = `${forward ? "+" : "-"}${Math.abs(dy)}`;
  } else {
    action = `→${enFile(side, tx)}`;
  }
  return `${subject}${action.startsWith("→") || sameFile.length <= 1 ? "" : " "}${action}`;
}

/** 紧凑局面键（用于三次重复局面判和） */
export function positionKey(board: Int8Array, side: Side): string {
  let key = side === RED ? "r" : "b";
  for (let i = 0; i < SQUARES; i++) {
    const p = board[i];
    if (p === 0) key += "0";
    else if (p > 0) key += String.fromCharCode(48 + p);
    else key += String.fromCharCode(96 - p);
  }
  return key;
}
