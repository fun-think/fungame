/** 中国象棋 AI：迭代加深 Alpha-Beta + 静态搜索（吃子延伸）+ 子力位置评估。 */
import { evaluate } from "./evaluate.ts";
import { findKing, isKingInCheck, legalMoves, pseudoMoves } from "./engine.ts";
import {
  KING,
  PIECE_VALUE,
  type Difficulty,
  type Move,
  type Side,
  typeOf,
} from "./types.ts";

const MATE = 100000;
const INF = 1_000_000;
const EASY_BLUNDER = 0.16;

export interface AiOptions {
  /** 覆盖默认思考时间（毫秒） */
  timeMs?: number;
  /** 覆盖默认最大深度 */
  maxDepth?: number;
  /** 随机种子，便于测试复现 */
  seed?: number;
}

export interface AiResult {
  move: Move | null;
  score: number;
  depth: number;
  nodes: number;
  ms: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function moveKey(m: Move): number {
  return m.from * 100 + m.to;
}

function orderScore(m: Move, pvKey: number): number {
  let s = 0;
  if (m.captured !== 0) {
    const victim = PIECE_VALUE[Math.abs(m.captured)];
    const attacker = PIECE_VALUE[Math.abs(m.piece)];
    s = 1_000_000 + victim * 10 - attacker;
  } else if (pvKey !== 0) {
    const tx = m.to % 9;
    const ty = (m.to / 9) | 0;
    s = 26 - Math.abs(tx - 4) - Math.abs(ty * 2 - 9) * 0.5;
  }
  if (moveKey(m) === pvKey) s += 10_000_000;
  return s;
}

function orderMoves(moves: Move[], pvKey: number): void {
  if (moves.length < 2) return;
  const scored = moves.map((m, i) => ({ m, i, s: orderScore(m, pvKey) }));
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  for (let i = 0; i < scored.length; i++) moves[i] = scored[i].m;
}

class Searcher {
  readonly board: Int8Array;
  readonly deadline: number;
  nodes = 0;
  aborted = false;

  constructor(board: Int8Array, deadline: number) {
    this.board = board;
    this.deadline = deadline;
  }

  private make(m: Move): void {
    this.board[m.from] = 0;
    this.board[m.to] = m.piece;
  }

  private unmake(m: Move): void {
    this.board[m.from] = m.piece;
    this.board[m.to] = m.captured;
  }

  private tick(): boolean {
    this.nodes++;
    if ((this.nodes & 255) === 0 && Date.now() > this.deadline) this.aborted = true;
    return this.aborted;
  }

  negamax(side: Side, depth: number, alpha: number, beta: number, ply: number): number {
    if (this.tick()) return 0;
    if (findKing(this.board, side) < 0) return -(MATE - ply);
    if (depth <= 0) return this.quiescence(side, alpha, beta, ply, 4);

    const moves: Move[] = [];
    pseudoMoves(this.board, side, moves);
    orderMoves(moves, 0);

    let best = -INF;
    let legalCount = 0;
    for (const m of moves) {
      if (m.captured !== 0 && typeOf(m.captured) === KING) return MATE - ply - 1;
      this.make(m);
      if (isKingInCheck(this.board, side)) {
        this.unmake(m);
        continue;
      }
      legalCount++;
      const score = -this.negamax(-side as Side, depth - 1, -beta, -alpha, ply + 1);
      this.unmake(m);
      if (this.aborted) return 0;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    if (legalCount === 0) return -(MATE - ply); // 将死与困毙均判负
    return best;
  }

  private quiescence(side: Side, alpha: number, beta: number, ply: number, qdepth: number): number {
    if (this.tick()) return 0;
    if (findKing(this.board, side) < 0) return -(MATE - ply);
    const inCheck = isKingInCheck(this.board, side);

    if (inCheck && qdepth <= 0) {
      // 深度耗尽但仍被将军：只确认是否有解着，无解即将死
      const evasions: Move[] = [];
      pseudoMoves(this.board, side, evasions);
      for (const m of evasions) {
        this.make(m);
        const ok = !isKingInCheck(this.board, side);
        this.unmake(m);
        if (ok) return evaluate(this.board, side);
      }
      return -(MATE - ply);
    }

    let best: number;
    if (!inCheck) {
      const stand = evaluate(this.board, side);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      best = stand;
      if (qdepth <= 0) return alpha;
    } else {
      best = -INF;
    }

    const all: Move[] = [];
    pseudoMoves(this.board, side, all);
    const moves = inCheck ? all : all.filter((m) => m.captured !== 0);
    orderMoves(moves, 0);

    let legalCount = 0;
    for (const m of moves) {
      if (m.captured !== 0 && typeOf(m.captured) === KING) return MATE - ply - 1;
      this.make(m);
      if (isKingInCheck(this.board, side)) {
        this.unmake(m);
        continue;
      }
      legalCount++;
      const score = -this.quiescence(-side as Side, -beta, -alpha, ply + 1, qdepth - 1);
      this.unmake(m);
      if (this.aborted) return 0;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    if (inCheck && legalCount === 0) return -(MATE - ply);
    return best;
  }

  searchRoot(
    legal: Move[],
    side: Side,
    depth: number,
    pvKey: number,
    noise: number,
    rng: () => number,
  ): { move: Move; score: number } | null {
    const moves = legal.slice();
    const pvIdx = pvKey !== 0 ? moves.findIndex((m) => moveKey(m) === pvKey) : -1;
    if (pvIdx >= 0) {
      const [pv] = moves.splice(pvIdx, 1);
      orderMoves(moves, 0);
      moves.unshift(pv);
    } else {
      orderMoves(moves, 0);
    }

    let alpha = -INF;
    let bestScore = -INF;
    let bestMove: Move | null = null;
    let bestPick = -INF;

    for (const m of moves) {
      if (m.captured !== 0 && typeOf(m.captured) === KING) {
        return { move: m, score: MATE - 1 };
      }
      this.make(m);
      const score = -this.negamax(-side as Side, depth - 1, -INF, -alpha, 1);
      this.unmake(m);
      if (this.aborted) return null;
      // 子节点窗口为 (-INF, -alpha)：返回 <= alpha 的分数只是上界，不能当作更优着法
      if (bestMove !== null && score <= alpha) continue;
      if (score > bestScore) bestScore = score;
      if (score > alpha) alpha = score;
      const pick = score + (noise > 0 ? (rng() * 2 - 1) * noise : 0);
      if (pick > bestPick) {
        bestPick = pick;
        bestMove = m;
      }
    }
    return bestMove ? { move: bestMove, score: bestScore } : null;
  }
}

/** 入门难度：一层静态评估 + 随机扰动 + 小概率随手 */
function chooseEasy(
  board: Int8Array,
  side: Side,
  legal: Move[],
  rng: () => number,
): { move: Move; score: number; nodes: number } {
  if (legal.length === 1) return { move: legal[0], score: 0, nodes: 1 };
  if (rng() < EASY_BLUNDER) {
    return { move: legal[Math.floor(rng() * legal.length)], score: 0, nodes: legal.length };
  }
  const work = board.slice();
  const opp = -side as Side;
  let bestMove = legal[0];
  let bestScore = -INF;
  for (const m of legal) {
    work[m.from] = 0;
    work[m.to] = m.piece;
    let score: number;
    if (m.captured !== 0 && typeOf(m.captured) === KING) score = MATE;
    else if (findKing(work, opp) < 0) score = MATE;
    else score = -evaluate(work, opp) + (rng() - 0.5) * 140;
    work[m.from] = m.piece;
    work[m.to] = m.captured;
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return { move: bestMove, score: bestScore, nodes: legal.length };
}

/** 为 side 方计算最佳着法；无合法着法时返回 move: null */
export function findBestMove(
  boardInput: Int8Array,
  side: Side,
  difficulty: Difficulty,
  options: AiOptions = {},
): AiResult {
  const t0 = Date.now();
  const board = boardInput.slice();
  const legal = legalMoves(board, side);
  if (legal.length === 0) {
    return { move: null, score: 0, depth: 0, nodes: 0, ms: Date.now() - t0 };
  }
  if (legal.length === 1) {
    return { move: legal[0], score: 0, depth: 0, nodes: 1, ms: Date.now() - t0 };
  }
  const rng = mulberry32((options.seed ?? Math.floor(Math.random() * 0xffffffff)) >>> 0);

  if (difficulty === "easy" && options.timeMs === undefined && options.maxDepth === undefined) {
    const r = chooseEasy(board, side, legal, rng);
    return { move: r.move, score: r.score, depth: 1, nodes: r.nodes, ms: Date.now() - t0 };
  }

  const cfg =
    difficulty === "easy"
      ? { maxDepth: 1, timeMs: 120, noise: 140 }
      : difficulty === "normal"
        ? { maxDepth: 3, timeMs: 650, noise: 18 }
        : { maxDepth: 5, timeMs: 1600, noise: 3 };
  const maxDepth = Math.max(1, options.maxDepth ?? cfg.maxDepth);
  const timeMs = Math.max(50, options.timeMs ?? cfg.timeMs);
  const deadline = t0 + timeMs;
  const searcher = new Searcher(board, deadline);

  let bestMove: Move = legal[0];
  let bestScore = 0;
  let reached = 0;
  let pvKey = 0;
  for (let depth = 1; depth <= maxDepth; depth++) {
    const res = searcher.searchRoot(legal, side, depth, pvKey, cfg.noise, rng);
    if (!res) break; // 超时：沿用上一层结果
    bestMove = res.move;
    bestScore = res.score;
    reached = depth;
    pvKey = moveKey(bestMove);
    if (Math.abs(bestScore) > MATE - 200) break; // 已找到必胜/必败
    if (Date.now() - t0 > timeMs * 0.6) break; // 剩余时间不够再深一层
  }
  return { move: bestMove, score: bestScore, depth: reached, nodes: searcher.nodes, ms: Date.now() - t0 };
}
