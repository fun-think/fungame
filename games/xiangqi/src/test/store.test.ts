import { beforeEach, describe, expect, it } from "vitest";
import { getStatus, positionKey } from "../game/engine.ts";
import { useGame } from "../game/store.ts";
import { KING, HORSE, RED, SQUARES, sq, type Side } from "../game/types.ts";

function setPosition(pieces: [number, number, number][], turn: Side = RED) {
  const board = new Int8Array(SQUARES);
  for (const [x, y, p] of pieces) board[sq(x, y)] = p;
  const status = getStatus(board, turn);
  const prev = useGame.getState();
  useGame.setState({
    phase: "playing",
    mode: "local",
    playerSide: RED,
    board,
    turn,
    selected: null,
    legal: status.moves,
    history: [],
    capturedByRed: [],
    capturedByBlack: [],
    inCheck: status.inCheck,
    aiThinking: false,
    hint: null,
    hintLoading: false,
    hintsLeft: 3,
    lastMove: null,
    result: null,
    noProgress: 0,
    repetition: { [positionKey(board, turn)]: 1 },
    elapsedMs: 0,
    turnStartedAt: Date.now(),
    moveCount: 0,
    fx: { id: 0, kind: "start" },
    gameId: prev.gameId + 1,
    eventSeq: prev.eventSeq + 1,
  });
}

function move(fromX: number, fromY: number, toX: number, toY: number) {
  const store = useGame.getState();
  store.selectSquare(sq(fromX, fromY));
  useGame.getState().selectSquare(sq(toX, toY));
}

beforeEach(() => {
  useGame.setState({
    phase: "menu",
    history: [],
    result: null,
    aiThinking: false,
    selected: null,
    hint: null,
  });
});

describe("对局状态机", () => {
  it("本地对弈：轮流落子、记谱、悔棋还原局面", () => {
    // 仅保留双帅（错开纵线）与双马，便于反复走马
    setPosition([
      [4, 0, KING],
      [1, 0, HORSE],
      [3, 9, -KING],
      [1, 9, -HORSE],
    ]);
    move(1, 0, 2, 2); // 红马
    expect(useGame.getState().history.map((h) => h.notation)).toEqual(["马八进七"]);
    expect(useGame.getState().turn).toBe(-1);

    move(1, 9, 2, 7); // 黑马
    const s = useGame.getState();
    expect(s.history.map((h) => h.notation)).toEqual(["马八进七", "马2进3"]);
    expect(s.turn).toBe(1);

    s.undo();
    let u = useGame.getState();
    expect(u.history).toHaveLength(1);
    expect(u.turn).toBe(-1);
    expect(u.board[sq(2, 7)]).toBe(0);
    expect(u.board[sq(1, 9)]).toBe(-HORSE);

    u.undo();
    u = useGame.getState();
    expect(u.history).toHaveLength(0);
    expect(u.turn).toBe(1);
    expect(u.lastMove).toBeNull();
    expect(u.board[sq(1, 0)]).toBe(HORSE);
    expect(u.board[sq(2, 2)]).toBe(0);
  });

  it("同一局面第三次出现时判和", () => {
    setPosition([
      [4, 0, KING],
      [1, 0, HORSE],
      [3, 9, -KING],
      [1, 9, -HORSE],
    ]);
    // 两个来回后回到初始局面（第 3 次），判三次重复和棋
    for (let cycle = 0; cycle < 2; cycle++) {
      move(1, 0, 2, 2);
      move(1, 9, 2, 7);
      move(2, 2, 1, 0);
      move(2, 7, 1, 9);
    }
    const s = useGame.getState();
    expect(s.history).toHaveLength(8);
    expect(s.phase).toBe("over");
    expect(s.result).toEqual({ winner: 0, reason: "repetition" });
  });

  it("认输：当前行棋方负，终局后不再接受落子", () => {
    setPosition([
      [4, 0, KING],
      [1, 0, HORSE],
      [3, 9, -KING],
    ]);
    useGame.getState().resign();
    const s = useGame.getState();
    expect(s.phase).toBe("over");
    expect(s.result).toEqual({ winner: -1, reason: "resign" });
    const before = Array.from(s.board);
    s.selectSquare(sq(1, 0));
    expect(Array.from(useGame.getState().board)).toEqual(before);
    expect(useGame.getState().selected).toBeNull();
  });

  it("锦囊：每局三次，提示后扣除一次", () => {
    setPosition([
      [4, 0, KING],
      [1, 0, HORSE],
      [3, 9, -KING],
    ]);
    useGame.getState().requestHint();
    const s = useGame.getState();
    expect(s.hintsLeft).toBe(2);
    expect(s.hint).not.toBeNull();
    // 提示着法应属于合法着法集合
    const legal = getStatus(s.board, s.turn).moves;
    expect(
      legal.some((m) => m.from === s.hint!.from && m.to === s.hint!.to),
    ).toBe(true);
  });

  it("吃子进入吃子栏，并在被吃方手札统计中体现", () => {
    setPosition([
      [4, 0, KING],
      [0, 5, 5],
      [0, 9, -5],
      [3, 9, -KING],
    ]);
    // 红车 (0,5) 吃黑车 (0,9)
    move(0, 5, 0, 9);
    const s = useGame.getState();
    expect(s.capturedByRed).toEqual([-5]);
    expect(s.capturedByBlack).toEqual([]);
    expect(s.history[0].notation).toBe("车九进四");
  });
});
