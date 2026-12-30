/** 琳琅宝阁 —— 确定性连连看引擎（棋盘状态唯一真源）。 */
import { EMPTY } from "./board";
import {
  BLOCKED_TTL,
  CLEAR_BASE,
  CLEAR_TIME_BONUS,
  COMBO_TIERS,
  COMBO_WINDOW,
  HINT_TTL,
  INTERMISSION_TIME,
  MATCH_BASE,
  RELICS,
  STAGES,
  VICTORY_BASE,
  VICTORY_TIME_BONUS,
  comboMult,
  type ComboTier,
  type RelicKind,
  type SfxName,
  type StageDef,
} from "./constants";
import {
  findPath,
  findValidPair,
  hasAnyMove,
  makeBoard,
  mulberry32,
  occupiedCount,
  shuffleUntilPlayable,
  type Board,
  type CellPos,
  type GridPoint,
} from "./path";

export type EngineStatus = "playing" | "over";
export type OverReason = "timeout" | "clear";

export interface HintState {
  a: CellPos;
  b: CellPos;
  path: GridPoint[];
  ttl: number;
  max: number;
}

export interface BlockedState {
  a: CellPos;
  b: CellPos;
  ttl: number;
}

export type RelicEvent =
  | { type: "sfx"; name: SfxName }
  | { type: "select"; cell: CellPos }
  | { type: "deselect" }
  | { type: "blocked"; a: CellPos; b: CellPos }
  | {
      type: "match";
      a: CellPos;
      b: CellPos;
      kind: RelicKind;
      path: GridPoint[];
      gained: number;
      combo: number;
      mult: number;
      left: number;
    }
  | { type: "comboTier"; tier: ComboTier }
  | { type: "hint"; a: CellPos; b: CellPos; path: GridPoint[] }
  | { type: "shuffle"; auto: boolean }
  | { type: "stageClear"; stage: number; bonus: number; timeLeft: number }
  | { type: "stageStart"; stage: number }
  | { type: "victory"; bonus: number; timeLeft: number }
  | { type: "timeout" }
  | { type: "tick"; sec: number };

function sameCell(a: CellPos, b: CellPos): boolean {
  return a.r === b.r && a.c === b.c;
}

export class RelicEngine {
  readonly seed: number;
  readonly rng: () => number;
  stageIndex = 0;
  rows = 0;
  cols = 0;
  board: Board = [];
  /** 每次加载新一层都会 +1，供渲染层重置入场动画。 */
  layoutVersion = 0;
  selected: CellPos | null = null;
  hintState: HintState | null = null;
  blocked: BlockedState | null = null;
  score = 0;
  combo = 0;
  comboTimer = 0;
  maxCombo = 0;
  timeLeft = 0;
  timeTotal = 0;
  hintsLeft = 0;
  shufflesLeft = 0;
  hintsUsed = 0;
  shufflesUsed = 0;
  autoShuffles = 0;
  invalidTries = 0;
  matches = 0;
  totalPairs = 0;
  stagesCleared = 0;
  clearBonus = 0;
  victoryBonus = 0;
  intermission = 0;
  elapsed = 0;
  status: EngineStatus = "playing";
  overReason: OverReason | null = null;
  private events: RelicEvent[] = [];

  constructor(seed: number = Math.floor(Date.now() % 2147483647)) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.loadStage(0);
  }

  get stage(): StageDef {
    return STAGES[this.stageIndex];
  }

  get remaining(): number {
    return occupiedCount(this.board);
  }

  get remainingPairs(): number {
    return this.remaining / 2;
  }

  get mult(): number {
    return comboMult(this.combo);
  }

  get won(): boolean {
    return this.status === "over" && this.overReason === "clear";
  }

  loadStage(index: number): void {
    const def = STAGES[index];
    if (!def) return;
    this.stageIndex = index;
    this.rows = def.rows;
    this.cols = def.cols;
    this.board = makeBoard(def.rows, def.cols, def.kinds, this.rng);
    this.layoutVersion += 1;
    this.selected = null;
    this.hintState = null;
    this.blocked = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.timeLeft = def.time;
    this.timeTotal = def.time;
    this.hintsLeft = def.hints;
    this.shufflesLeft = def.shuffles;
    this.intermission = 0;
    this.totalPairs = (def.rows * def.cols) / 2;
    this.events.push({ type: "stageStart", stage: index });
  }

  private emit(ev: RelicEvent): void {
    this.events.push(ev);
  }

  drainEvents(): RelicEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** 推进一帧（秒）。交互式会话以固定 1/60 s 步进调用，测试可直接传入 dt。 */
  update(dt: number): void {
    if (this.status !== "playing" || dt <= 0) return;
    this.elapsed += dt;
    if (this.hintState) {
      this.hintState.ttl -= dt;
      if (this.hintState.ttl <= 0) this.hintState = null;
    }
    if (this.blocked) {
      this.blocked.ttl -= dt;
      if (this.blocked.ttl <= 0) this.blocked = null;
    }
    if (this.intermission > 0) {
      this.intermission -= dt;
      if (this.intermission <= 0) {
        this.intermission = 0;
        if (this.stageIndex + 1 < STAGES.length) this.loadStage(this.stageIndex + 1);
      }
      return;
    }
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
    const prevSec = Math.ceil(this.timeLeft);
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.selected = null;
      this.hintState = null;
      this.status = "over";
      this.overReason = "timeout";
      this.emit({ type: "sfx", name: "fail" });
      this.emit({ type: "timeout" });
      return;
    }
    const sec = Math.ceil(this.timeLeft);
    if (sec !== prevSec && sec <= 10 && sec > 0) {
      this.emit({ type: "sfx", name: "tick" });
      this.emit({ type: "tick", sec });
    }
  }

  /** 玩家点击一个格子（r,c 为真实棋盘坐标）。返回是否产生了消除。 */
  selectCell(r: number, c: number): boolean {
    if (this.status !== "playing" || this.intermission > 0) return false;
    const inside = r >= 0 && r < this.rows && c >= 0 && c < this.cols;
    const kind = inside ? this.board[r][c] : EMPTY;
    if (kind === EMPTY) {
      if (this.selected) {
        this.selected = null;
        this.emit({ type: "deselect" });
      }
      return false;
    }
    const cell: CellPos = { r, c };
    if (!this.selected) {
      this.selected = cell;
      this.emit({ type: "sfx", name: "select" });
      this.emit({ type: "select", cell });
      return false;
    }
    if (sameCell(this.selected, cell)) {
      this.selected = null;
      this.emit({ type: "deselect" });
      return false;
    }
    const first = this.selected;
    if (this.board[first.r][first.c] !== kind) {
      // 点到不同种类：切换选中目标
      this.selected = cell;
      this.emit({ type: "sfx", name: "select" });
      this.emit({ type: "select", cell });
      return false;
    }
    const path = findPath(this.board, this.rows, this.cols, first, cell);
    if (!path) {
      this.selected = null;
      this.blocked = { a: first, b: cell, ttl: BLOCKED_TTL };
      this.invalidTries += 1;
      this.emit({ type: "sfx", name: "invalid" });
      this.emit({ type: "blocked", a: first, b: cell });
      return false;
    }
    // 消除
    const kindId = RELICS[kind].id;
    const prevTier = this.tierOf(this.combo);
    this.board[first.r][first.c] = EMPTY;
    this.board[r][c] = EMPTY;
    this.selected = null;
    this.hintState = null;
    this.blocked = null;
    this.combo = this.combo > 0 && this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = COMBO_WINDOW;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const mult = comboMult(this.combo);
    const gained = Math.round(MATCH_BASE * mult);
    this.score += gained;
    this.matches += 1;
    const left = occupiedCount(this.board);
    this.emit({ type: "sfx", name: "match" });
    this.emit({
      type: "match",
      a: first,
      b: cell,
      kind: kindId,
      path,
      gained,
      combo: this.combo,
      mult,
      left,
    });
    const newTier = this.tierOf(this.combo);
    if (newTier && newTier.min !== prevTier?.min) {
      this.emit({ type: "sfx", name: "combo" });
      this.emit({ type: "comboTier", tier: newTier });
    }
    if (left === 0) {
      this.onStageCleared();
    } else if (!hasAnyMove(this.board, this.rows, this.cols)) {
      // 死局：自动重排（免费、保留连击）
      this.board = shuffleUntilPlayable(this.board, this.rows, this.cols, this.rng);
      this.autoShuffles += 1;
      this.emit({ type: "sfx", name: "deadlock" });
      this.emit({ type: "shuffle", auto: true });
    }
    return true;
  }

  private onStageCleared(): void {
    const tLeft = Math.max(0, this.timeLeft);
    const bonus = CLEAR_BASE + Math.ceil(tLeft) * CLEAR_TIME_BONUS;
    this.score += bonus;
    this.clearBonus += bonus;
    this.stagesCleared += 1;
    this.selected = null;
    this.hintState = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.emit({ type: "stageClear", stage: this.stageIndex, bonus, timeLeft: tLeft });
    if (this.stageIndex >= STAGES.length - 1) {
      const vBonus = VICTORY_BASE + Math.ceil(tLeft) * VICTORY_TIME_BONUS;
      this.score += vBonus;
      this.victoryBonus = vBonus;
      this.status = "over";
      this.overReason = "clear";
      this.emit({ type: "sfx", name: "win" });
      this.emit({ type: "victory", bonus: vBonus, timeLeft: tLeft });
    } else {
      this.intermission = INTERMISSION_TIME;
      this.emit({ type: "sfx", name: "stage" });
    }
  }

  /** 关卡间过场：立即进入下一层（点击 / Enter）。 */
  continueNow(): boolean {
    if (this.status !== "playing" || this.intermission <= 0) return false;
    this.intermission = 0;
    if (this.stageIndex + 1 < STAGES.length) this.loadStage(this.stageIndex + 1);
    return true;
  }

  /** 提示：高亮一对可消除的珍宝（每层有限次数）。 */
  hint(): boolean {
    if (this.status !== "playing" || this.intermission > 0 || this.hintsLeft <= 0) return false;
    const pair = findValidPair(this.board, this.rows, this.cols);
    if (!pair) return false;
    this.hintsLeft -= 1;
    this.hintsUsed += 1;
    this.selected = null;
    this.hintState = { a: pair.a, b: pair.b, path: pair.path, ttl: HINT_TTL, max: HINT_TTL };
    this.emit({ type: "sfx", name: "hint" });
    this.emit({ type: "hint", a: pair.a, b: pair.b, path: pair.path });
    return true;
  }

  /** 手动重排（每层有限次数；会清空当前选中与连击）。 */
  shuffle(): boolean {
    if (this.status !== "playing" || this.intermission > 0 || this.shufflesLeft <= 0) return false;
    this.shufflesLeft -= 1;
    this.shufflesUsed += 1;
    this.selected = null;
    this.hintState = null;
    this.blocked = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.board = shuffleUntilPlayable(this.board, this.rows, this.cols, this.rng);
    this.emit({ type: "sfx", name: "shuffle" });
    this.emit({ type: "shuffle", auto: false });
    return true;
  }

  private tierOf(combo: number): ComboTier | null {
    for (const t of COMBO_TIERS) if (combo >= t.min) return t;
    return null;
  }
}
