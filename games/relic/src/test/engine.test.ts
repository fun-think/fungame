import { describe, expect, it } from "vitest";
import { EMPTY } from "../game/board";
import {
  COMBO_WINDOW,
  HINT_TTL,
  INTERMISSION_TIME,
  STAGES,
  comboMult,
  rankOf,
} from "../game/constants";
import { RelicEngine } from "../game/engine";
import {
  canSolve,
  findPath,
  findValidPair,
  hasAnyMove,
  makeBoard,
  mulberry32,
  shuffleUntilPlayable,
  turnsOf,
  type Board,
} from "../game/path";

function sheet(rows: string[]): Board {
  return rows.map((row) => [...row].map((ch) => (ch === "." ? EMPTY : Number(ch))));
}

/** 用「总能找到合法对」的机器人反复消除，返回步数。 */
function solveWithEngine(engine: RelicEngine, maxSteps = 200): number {
  let steps = 0;
  while (engine.status === "playing" && engine.intermission <= 0 && steps < maxSteps) {
    const pair = findValidPair(engine.board, engine.rows, engine.cols);
    if (!pair) break;
    const first = engine.selectCell(pair.a.r, pair.a.c);
    const second = engine.selectCell(pair.b.r, pair.b.c);
    expect(first).toBe(false);
    expect(second).toBe(true);
    steps += 1;
    engine.update(0.05);
    engine.drainEvents();
  }
  return steps;
}

describe("pathfinding (≤ 2 turns, outer ring allowed)", () => {
  it("finds a direct line and rejects blocked lines", () => {
    const b = sheet(["0.0", "111"]);
    expect(findPath(b, 2, 3, { r: 0, c: 0 }, { r: 0, c: 2 })).toHaveLength(2);
    const b2 = sheet(["010", "111"]);
    expect(findPath(b2, 2, 3, { r: 0, c: 0 }, { r: 0, c: 2 })).not.toBeNull(); // 绕外圈上方：2 次转弯
    expect(turnsOf(findPath(b2, 2, 3, { r: 0, c: 0 }, { r: 0, c: 2 })!)).toBe(2);
  });

  it("finds an L-shaped one-turn path", () => {
    const b = sheet(["0...", ".11.", ".11.", "...0"]);
    const p = findPath(b, 4, 4, { r: 0, c: 0 }, { r: 3, c: 3 });
    expect(p).not.toBeNull();
    expect(p).toHaveLength(3);
    expect(turnsOf(p!)).toBe(1);
  });

  it("finds a 2-turn path through a corridor (no 1-turn shortcut)", () => {
    const b = sheet(["0.1", "1.1", "1.0"]);
    const p = findPath(b, 3, 3, { r: 0, c: 0 }, { r: 2, c: 2 });
    expect(p).not.toBeNull();
    expect(p).toHaveLength(4);
    expect(turnsOf(p!)).toBe(2);
  });

  it("connects two top-corner tiles through the outer ring with 2 turns", () => {
    const b = sheet(["0110", "1111", "1111"]);
    const p = findPath(b, 3, 4, { r: 0, c: 0 }, { r: 0, c: 3 });
    expect(p).not.toBeNull();
    expect(p!.length).toBe(4);
    expect(turnsOf(p!)).toBe(2);
    // 经过外圈（填充坐标含 0 行）
    expect(p!.some((pt) => pt.r === 0)).toBe(true);
  });

  it("rejects an interior diagonal pair walled in on all sides", () => {
    const b = sheet(["111", "101", "111"]);
    b[1][0] = 0;
    // (1,1) 被堵死，无法出线；把另一个 0 放在 (2,2) 也不可达（3 次转弯不允许）
    expect(findPath(b, 3, 3, { r: 1, c: 0 }, { r: 2, c: 2 })).toBeNull();
    expect(findPath(b, 3, 3, { r: 1, c: 0 }, { r: 1, c: 1 })).not.toBeNull(); // 相邻可连
  });

  it("never returns more than 2 turns on random valid pairs", () => {
    const rng = mulberry32(42);
    const b = makeBoard(6, 8, 8, rng);
    let checked = 0;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 8; c++) {
        for (let r2 = 0; r2 < 6; r2++) {
          for (let c2 = 0; c2 < 8; c2++) {
            if (r === r2 && c === c2) continue;
            if (b[r][c] === EMPTY || b[r][c] !== b[r2][c2]) continue;
            const path = findPath(b, 6, 8, { r, c }, { r: r2, c: c2 });
            if (path) {
              expect(turnsOf(path)).toBeLessThanOrEqual(2);
              expect(path.length).toBeLessThanOrEqual(4);
              checked++;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("board generation & shuffling", () => {
  it("generates solvable, pair-balanced boards for every stage", () => {
    for (const stage of STAGES) {
      for (let seed = 1; seed <= 40; seed++) {
        const rng = mulberry32(seed * 977 + stage.id);
        const b = makeBoard(stage.rows, stage.cols, stage.kinds, rng);
        expect(b).toHaveLength(stage.rows);
        expect(b[0]).toHaveLength(stage.cols);
        const counts = new Map<number, number>();
        for (const row of b) {
          for (const v of row) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(stage.kinds);
            counts.set(v, (counts.get(v) ?? 0) + 1);
          }
        }
        expect(counts.size).toBe(stage.kinds);
        for (const n of counts.values()) expect(n % 2).toBe(0);
        expect(hasAnyMove(b, stage.rows, stage.cols)).toBe(true);
        expect(canSolve(b, stage.rows, stage.cols, mulberry32(seed), 2)).toBe(true);
      }
    }
  });

  it("shuffle keeps occupancy and tile multiset, and always leaves a move", () => {
    const rng = mulberry32(7);
    let b = makeBoard(8, 10, 10, rng);
    // 挖掉几对
    b[0][0] = EMPTY;
    b[0][1] = EMPTY;
    b[4][4] = EMPTY;
    b[7][9] = EMPTY;
    const occ = b.map((row) => row.map((v) => (v !== EMPTY ? 1 : 0)));
    const count = (board: Board) => {
      const m = new Map<number, number>();
      for (const row of board) for (const v of row) if (v !== EMPTY) m.set(v, (m.get(v) ?? 0) + 1);
      return [...m.entries()].sort((a, b2) => a[0] - b2[0]);
    };
    const before = count(b);
    b = shuffleUntilPlayable(b, 8, 10, rng);
    expect(b.map((row) => row.map((v) => (v !== EMPTY ? 1 : 0)))).toEqual(occ);
    expect(count(b)).toEqual(before);
    expect(hasAnyMove(b, 8, 10)).toBe(true);
  });
});

describe("engine selection & scoring", () => {
  it("is deterministic for the same seed and differs across seeds", () => {
    const a = new RelicEngine(20261229);
    const b = new RelicEngine(20261229);
    const c = new RelicEngine(20261230);
    expect(a.board).toEqual(b.board);
    expect(a.board).not.toEqual(c.board);
    expect(a.timeLeft).toBe(STAGES[0].time);
  });

  it("select → switch → deselect → blocked flow", () => {
    const e = new RelicEngine(11);
    // 手工摆一个「同类但被堵死」的 4×4 盘
    e.rows = 4;
    e.cols = 4;
    e.board = sheet(["1111", "0111", "1101", "1111"]);
    // (1,0) 与 (2,2) 都是 0，但被 1 堵死
    expect(e.selectCell(1, 0)).toBe(false);
    expect(e.selected).toEqual({ r: 1, c: 0 });
    // 点到不同种类：切换目标
    e.selectCell(0, 3);
    expect(e.selected).toEqual({ r: 0, c: 3 });
    // 再点自己：取消
    e.selectCell(0, 3);
    expect(e.selected).toBeNull();
    // 同类但不可连：blocked，棋盘不变
    e.selectCell(1, 0);
    const evs = e.drainEvents();
    expect(evs.some((v) => v.type === "select")).toBe(true);
    expect(e.selectCell(2, 2)).toBe(false);
    expect(e.selected).toBeNull();
    expect(e.blocked).toEqual({ a: { r: 1, c: 0 }, b: { r: 2, c: 2 }, ttl: 0.5 });
    expect(e.invalidTries).toBe(1);
    expect(e.score).toBe(0);
    expect(e.board[1][0]).toBe(0);
    expect(e.board[2][2]).toBe(0);
    const evs2 = e.drainEvents();
    expect(evs2.some((v) => v.type === "blocked")).toBe(true);
    expect(evs2.some((v) => v.type === "sfx" && v.name === "invalid")).toBe(true);
  });

  it("clicking an empty cell clears the selection", () => {
    const e = new RelicEngine(12);
    e.board[0][0] = EMPTY;
    e.board[0][1] = 2;
    e.selectCell(0, 1);
    expect(e.selected).toEqual({ r: 0, c: 1 });
    expect(e.selectCell(0, 0)).toBe(false);
    expect(e.selected).toBeNull();
  });

  it("matches a pair, awards base score, and removes both tiles", () => {
    const e = new RelicEngine(13);
    e.rows = 2;
    e.cols = 4;
    e.board = sheet(["0011", "2233"]);
    expect(e.selectCell(0, 0)).toBe(false);
    expect(e.selectCell(0, 1)).toBe(true);
    expect(e.board[0][0]).toBe(EMPTY);
    expect(e.board[0][1]).toBe(EMPTY);
    expect(e.score).toBe(100);
    expect(e.combo).toBe(1);
    expect(e.mult).toBe(1);
    expect(e.matches).toBe(1);
    const evs = e.drainEvents();
    const match = evs.find((v) => v.type === "match");
    expect(match).toMatchObject({ kind: "jade", gained: 100, combo: 1, mult: 1, left: 6 });
    if (match?.type === "match") {
      expect(turnsOf(match.path)).toBe(0);
      expect(match.path[0]).toEqual({ r: 1, c: 1 });
    }
  });

  it("ramps combo multipliers 1 → 1.5 → 2 → 2.5 → 3 and emits tier events", () => {
    expect(comboMult(1)).toBe(1);
    expect(comboMult(2)).toBe(1);
    expect(comboMult(3)).toBe(1.5);
    expect(comboMult(6)).toBe(2);
    expect(comboMult(10)).toBe(2.5);
    expect(comboMult(15)).toBe(3);
    const e = new RelicEngine(20261229);
    const gains: number[] = [];
    let tiers = 0;
    while (e.status === "playing" && e.intermission <= 0) {
      const pair = findValidPair(e.board, e.rows, e.cols);
      if (!pair) break;
      e.selectCell(pair.a.r, pair.a.c);
      e.selectCell(pair.b.r, pair.b.c);
      for (const ev of e.drainEvents()) {
        if (ev.type === "match") gains.push(ev.gained);
        if (ev.type === "comboTier") tiers += 1;
      }
      e.update(0.1);
    }
    expect(gains[0]).toBe(100);
    expect(gains[2]).toBe(150);
    expect(gains[5]).toBe(200);
    expect(gains[9]).toBe(250);
    expect(gains[14]).toBe(300);
    expect(tiers).toBeGreaterThanOrEqual(4);
    expect(e.maxCombo).toBe(24);
    // 第一层 24 对全部连击：5700 分消除 + 过关奖励
    expect(e.clearBonus).toBeGreaterThanOrEqual(500);
    expect(e.score).toBeGreaterThan(5700);
  });

  it("drops the combo after the 5 s window passes", () => {
    const e = new RelicEngine(21);
    e.rows = 2;
    e.cols = 4;
    e.board = sheet(["0011", "2233"]);
    e.selectCell(0, 0);
    e.selectCell(0, 1);
    expect(e.combo).toBe(1);
    e.update(COMBO_WINDOW - 0.2);
    expect(e.combo).toBe(1);
    e.update(0.3);
    expect(e.combo).toBe(0);
    expect(e.comboTimer).toBe(0);
  });

  it("auto-shuffles on deadlock after a match (free, keeps combo)", () => {
    const e = new RelicEngine(31);
    e.rows = 2;
    e.cols = 4;
    // 右侧相邻的 3 3 消除后，剩下 2×3 的死局（A B C / C A B）
    e.board = sheet(["0123", "2013"]);
    e.selectCell(0, 3);
    expect(e.selectCell(1, 3)).toBe(true);
    expect(e.remaining).toBe(6);
    expect(e.autoShuffles).toBe(1);
    expect(e.combo).toBe(1);
    expect(hasAnyMove(e.board, 2, 4)).toBe(true);
    const evs = e.drainEvents();
    expect(evs.some((v) => v.type === "shuffle" && v.auto)).toBe(true);
    expect(evs.some((v) => v.type === "sfx" && v.name === "deadlock")).toBe(true);
  });
});

describe("hints, shuffles & timers", () => {
  it("hint highlights a valid pair, expires after HINT_TTL and respects the count", () => {
    const e = new RelicEngine(41);
    expect(e.hint()).toBe(true);
    expect(e.hintsLeft).toBe(STAGES[0].hints - 1);
    expect(e.hintState).not.toBeNull();
    const h = e.hintState!;
    expect(e.board[h.a.r][h.a.c]).toBe(e.board[h.b.r][h.b.c]);
    expect(e.board[h.a.r][h.a.c]).not.toBe(EMPTY);
    expect(turnsOf(h.path)).toBeLessThanOrEqual(2);
    e.update(HINT_TTL + 0.05);
    expect(e.hintState).toBeNull();
    while (e.hint()) e.update(HINT_TTL + 0.05);
    expect(e.hintsLeft).toBe(0);
    expect(e.hintsUsed).toBe(STAGES[0].hints);
    expect(e.hint()).toBe(false);
  });

  it("manual shuffle respects the count, keeps tiles, resets combo & selection", () => {
    const e = new RelicEngine(42);
    const pair = findValidPair(e.board, e.rows, e.cols)!;
    e.selectCell(pair.a.r, pair.a.c);
    e.selectCell(pair.b.r, pair.b.c);
    expect(e.combo).toBe(1);
    e.drainEvents();
    const before = e.remaining;
    expect(e.shuffle()).toBe(true);
    expect(e.shufflesLeft).toBe(STAGES[0].shuffles - 1);
    expect(e.shufflesUsed).toBe(1);
    expect(e.remaining).toBe(before);
    expect(e.combo).toBe(0);
    expect(e.selected).toBeNull();
    expect(hasAnyMove(e.board, e.rows, e.cols)).toBe(true);
    expect(e.drainEvents().some((v) => v.type === "shuffle" && v.auto === false)).toBe(true);
    while (e.shuffle()) {
      /* drain */
    }
    expect(e.shufflesLeft).toBe(0);
    expect(e.shuffle()).toBe(false);
  });

  it("counts down, emits ticks in the last 10 seconds, then times out", () => {
    const e = new RelicEngine(51);
    const ticks: number[] = [];
    const seen: string[] = [];
    for (let i = 0; i < 60; i++) {
      e.update(1);
      for (const ev of e.drainEvents()) if (ev.type === "tick") ticks.push(ev.sec);
    }
    expect(e.timeLeft).toBeCloseTo(STAGES[0].time - 60, 5);
    expect(e.status).toBe("playing");
    for (let i = 0; i < 20; i++) {
      e.update(1);
      for (const ev of e.drainEvents()) {
        if (ev.type === "tick") ticks.push(ev.sec);
        else if (ev.type === "sfx") seen.push(ev.name);
        else seen.push(ev.type);
      }
    }
    expect(e.status).toBe("over");
    expect(e.overReason).toBe("timeout");
    expect(e.won).toBe(false);
    expect(e.timeLeft).toBe(0);
    expect(ticks).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(seen).toContain("timeout");
    expect(seen).toContain("fail");
    // 超时后不再接受点击
    expect(e.selectCell(0, 0)).toBe(false);
  });

  it("stage clear pauses the clock during intermission and advances automatically", () => {
    const e = new RelicEngine(61);
    const steps = solveWithEngine(e);
    expect(steps).toBe(24);
    expect(e.remaining).toBe(0);
    expect(e.stagesCleared).toBe(1);
    expect(e.intermission).toBeGreaterThan(0);
    expect(e.status).toBe("playing");
    const bonus = 500 + Math.ceil(e.timeLeft) * 10;
    expect(e.clearBonus).toBe(bonus);
    // 过场期间计时冻结，且点击无效
    const frozen = e.timeLeft;
    e.update(INTERMISSION_TIME * 0.5);
    expect(e.timeLeft).toBe(frozen);
    expect(e.selectCell(0, 0)).toBe(false);
    expect(e.stageIndex).toBe(0);
    // 过场结束自动进入第二层
    e.update(INTERMISSION_TIME);
    expect(e.stageIndex).toBe(1);
    expect(e.rows).toBe(8);
    expect(e.cols).toBe(10);
    expect(e.remaining).toBe(80);
    expect(e.timeLeft).toBe(STAGES[1].time);
    expect(e.hintsLeft).toBe(STAGES[1].hints);
    expect(e.combo).toBe(0);
  });

  it("continueNow skips the intermission immediately", () => {
    const e = new RelicEngine(62);
    solveWithEngine(e);
    expect(e.intermission).toBeGreaterThan(0);
    expect(e.continueNow()).toBe(true);
    expect(e.stageIndex).toBe(1);
    expect(e.timeLeft).toBe(STAGES[1].time);
    expect(e.continueNow()).toBe(false);
  });

  it("a full three-stage bot run reaches victory with bonuses and an S/A rank", () => {
    const e = new RelicEngine(20261229);
    let wins = 0;
    let guard = 0;
    while (e.status === "playing" && guard < 10) {
      if (e.intermission > 0) {
        e.update(INTERMISSION_TIME + 0.01);
        guard += 1;
        continue;
      }
      const pair = findValidPair(e.board, e.rows, e.cols);
      if (!pair) throw new Error("deadlock without auto shuffle");
      e.selectCell(pair.a.r, pair.a.c);
      e.selectCell(pair.b.r, pair.b.c);
      for (const ev of e.drainEvents()) if (ev.type === "victory") wins += 1;
      e.update(0.1);
    }
    expect(e.status).toBe("over");
    expect(e.overReason).toBe("clear");
    expect(e.won).toBe(true);
    expect(e.stagesCleared).toBe(3);
    expect(e.matches).toBe(24 + 40 + 48);
    expect(wins).toBe(1);
    expect(e.victoryBonus).toBeGreaterThan(1000);
    expect(e.score).toBeGreaterThan(24000);
    const r = rankOf(true, 35000, 3);
    expect(r.rank).toBe("S");
    expect(rankOf(true, 31000, 3).rank).toBe("A");
    expect(rankOf(true, 25000, 3).rank).toBe("B");
    expect(rankOf(true, 10000, 3).rank).toBe("C");
    expect(rankOf(false, 99999, 0).rank).toBe("D");
    expect(rankOf(false, 99999, 2).rank).toBe("C");
  });
});
