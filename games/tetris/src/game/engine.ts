import {
  BOARD_H,
  BOARD_W,
  PIECE_TYPES,
  SHAPES,
  type Cell,
  type Matrix,
  type PieceType,
  rotateShape,
  shapeCells,
  spawnX,
} from "./pieces";

export type Status = "playing" | "paused" | "over";

export interface ActivePiece {
  type: PieceType;
  matrix: Matrix;
  x: number;
  y: number;
}

export interface ClearEffect {
  id: number;
  rows: number[];
  born: number;
}

export interface Snapshot {
  board: Cell[][];
  active: ActivePiece | null;
  ghostY: number;
  queue: PieceType[];
  hold: PieceType | null;
  canHold: boolean;
  score: number;
  lines: number;
  level: number;
  status: Status;
  effects: ClearEffect[];
  /** 方块落定的递增计数，供音效 / 动画订阅（非渲染用途） */
  lockSeq: number;
}

const CLEAR_SCORE = [0, 100, 300, 500, 800];
const EFFECT_TTL = 1150;

function createBoard(): Cell[][] {
  return Array.from({ length: BOARD_H }, () => Array<Cell>(BOARD_W).fill(null));
}

function emptySnapshot(): Snapshot {
  return {
    board: createBoard(),
    active: null,
    ghostY: 0,
    queue: [],
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    status: "over",
    effects: [],
    lockSeq: 0,
  };
}

export class TetrisEngine {
  private snapshot: Snapshot = emptySnapshot();
  private listeners = new Set<() => void>();
  private bag: PieceType[] = [];
  private dropAcc = 0;
  private effectSeq = 0;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = (): Snapshot => this.snapshot;

  private emit(): void {
    this.snapshot = { ...this.snapshot };
    this.listeners.forEach((fn) => fn());
  }

  start(): void {
    this.bag = [];
    this.dropAcc = 0;
    this.effectSeq = 0;
    this.snapshot = { ...emptySnapshot(), status: "playing" };
    this.refillQueue();
    this.spawnNext();
    this.emit();
  }

  togglePause(): void {
    const { status } = this.snapshot;
    if (status === "playing") this.snapshot.status = "paused";
    else if (status === "paused") this.snapshot.status = "playing";
    else return;
    this.emit();
  }

  move(dx: number): void {
    const { active } = this.snapshot;
    if (this.snapshot.status !== "playing" || !active) return;
    if (this.fits(active.matrix, active.x + dx, active.y)) {
      this.snapshot.active = { ...active, x: active.x + dx };
      this.updateGhost();
      this.emit();
    }
  }

  rotate(dir: 1 | -1): void {
    const { active } = this.snapshot;
    if (this.snapshot.status !== "playing" || !active) return;
    const matrix = rotateShape(active.matrix, dir);
    const kicks = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [-2, 0],
      [2, 0],
      [0, -1],
    ];
    for (const [dx, dy] of kicks) {
      const x = active.x + dx;
      const y = active.y + dy;
      if (this.fits(matrix, x, y)) {
        this.snapshot.active = { ...active, matrix, x, y };
        this.updateGhost();
        this.emit();
        return;
      }
    }
  }

  softDrop(): void {
    const { active } = this.snapshot;
    if (this.snapshot.status !== "playing" || !active) return;
    if (this.fits(active.matrix, active.x, active.y + 1)) {
      this.snapshot.active = { ...active, y: active.y + 1 };
      this.snapshot.score += 1;
      this.dropAcc = 0;
      this.updateGhost();
      this.emit();
    }
  }

  hardDrop(): void {
    const { active } = this.snapshot;
    if (this.snapshot.status !== "playing" || !active) return;
    let y = active.y;
    while (this.fits(active.matrix, active.x, y + 1)) y++;
    this.snapshot.active = { ...active, y };
    this.snapshot.score += (y - active.y) * 2;
    this.lock();
  }

  hold(): void {
    const { active, canHold } = this.snapshot;
    if (this.snapshot.status !== "playing" || !active || !canHold) return;
    const held = this.snapshot.hold;
    this.snapshot.hold = active.type;
    if (held) {
      const matrix = SHAPES[held];
      this.snapshot.active = { type: held, matrix, x: spawnX(matrix), y: 0 };
      if (!this.fits(matrix, this.snapshot.active.x, 0)) {
        this.gameOver();
        return;
      }
      this.snapshot.canHold = false;
      this.updateGhost();
      this.emit();
    } else {
      this.spawnNext();
      this.snapshot.canHold = false;
      this.emit();
    }
  }

  tick(dt: number): void {
    const now = Date.now();
    const alive = this.snapshot.effects.filter((e) => now - e.born < EFFECT_TTL);
    const pruned = alive.length !== this.snapshot.effects.length;
    this.snapshot.effects = alive;

    if (this.snapshot.status !== "playing") {
      if (pruned) this.emit();
      return;
    }

    const interval = Math.max(70, 850 - (this.snapshot.level - 1) * 70);
    this.dropAcc += dt;
    let stepped = false;
    let guard = 0;
    while (this.dropAcc >= interval && guard++ < 4) {
      this.dropAcc -= interval;
      this.stepDown();
      stepped = true;
      if (this.snapshot.status !== "playing") break;
    }
    if (stepped || pruned) this.emit();
  }

  private stepDown(): void {
    const { active } = this.snapshot;
    if (!active) return;
    if (this.fits(active.matrix, active.x, active.y + 1)) {
      this.snapshot.active = { ...active, y: active.y + 1 };
      this.updateGhost();
    } else {
      this.lock();
    }
  }

  private lock(): void {
    const { active, board } = this.snapshot;
    if (!active) return;
    this.snapshot.lockSeq += 1;
    const next = board.map((row) => row.slice());
    for (const { x, y } of shapeCells(active.matrix)) {
      const bx = active.x + x;
      const by = active.y + y;
      if (by >= 0 && by < BOARD_H && bx >= 0 && bx < BOARD_W) next[by][bx] = active.type;
    }

    const rows: number[] = [];
    next.forEach((row, i) => {
      if (row.every((c) => c !== null)) rows.push(i);
    });

    if (rows.length > 0) {
      this.snapshot.board = next.filter((_, i) => !rows.includes(i));
      while (this.snapshot.board.length < BOARD_H) {
        this.snapshot.board.unshift(Array<Cell>(BOARD_W).fill(null));
      }
      this.snapshot.effects = [
        ...this.snapshot.effects,
        { id: ++this.effectSeq, rows, born: Date.now() },
      ];
      const gained = CLEAR_SCORE[rows.length] * this.snapshot.level;
      this.snapshot.score += gained;
      this.snapshot.lines += rows.length;
      this.snapshot.level = 1 + Math.floor(this.snapshot.lines / 10);
    } else {
      this.snapshot.board = next;
    }

    this.dropAcc = 0;
    this.spawnNext();
    this.emit();
  }

  private spawnNext(): void {
    this.refillQueue();
    const type = this.snapshot.queue.shift() as PieceType;
    this.refillQueue();
    const matrix = SHAPES[type];
    const active: ActivePiece = { type, matrix, x: spawnX(matrix), y: 0 };
    this.snapshot.canHold = true;
    if (!this.fits(matrix, active.x, active.y)) {
      this.snapshot.active = active;
      this.gameOver();
      return;
    }
    this.snapshot.active = active;
    this.updateGhost();
  }

  private gameOver(): void {
    this.snapshot.status = "over";
    this.snapshot.active = null;
    this.emit();
  }

  private updateGhost(): void {
    const { active } = this.snapshot;
    if (!active) {
      this.snapshot.ghostY = 0;
      return;
    }
    let y = active.y;
    while (this.fits(active.matrix, active.x, y + 1)) y++;
    this.snapshot.ghostY = y;
  }

  private fits(matrix: Matrix, px: number, py: number): boolean {
    for (const { x, y } of shapeCells(matrix)) {
      const bx = px + x;
      const by = py + y;
      if (bx < 0 || bx >= BOARD_W || by >= BOARD_H) return false;
      if (by >= 0 && this.snapshot.board[by][bx] !== null) return false;
    }
    return true;
  }

  private refillQueue(): void {
    while (this.snapshot.queue.length < 4) {
      if (this.bag.length === 0) this.bag = this.shuffledBag();
      this.snapshot.queue.push(this.bag.pop() as PieceType);
    }
  }

  private shuffledBag(): PieceType[] {
    const bag = [...PIECE_TYPES];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
  }
}
