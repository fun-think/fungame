import { describe, expect, it } from "vitest";
import {
  createInitialBoard,
  getStatus,
  isKingInCheck,
  legalMoves,
  legalMovesFrom,
  moveToChinese,
  positionKey,
  pseudoMovesFrom,
} from "../game/engine.ts";
import {
  ADVISOR,
  BLACK,
  CANNON,
  CHARIOT,
  ELEPHANT,
  HORSE,
  KING,
  RED,
  SOLDIER,
  SQUARES,
  sq,
  type Move,
  type Side,
} from "../game/types.ts";

function emptyBoard(): Int8Array {
  return new Int8Array(SQUARES);
}

function put(board: Int8Array, x: number, y: number, piece: number): Int8Array {
  board[sq(x, y)] = piece;
  return board;
}

function hasMove(moves: Move[], fx: number, fy: number, tx: number, ty: number): boolean {
  const from = sq(fx, fy);
  const to = sq(tx, ty);
  return moves.some((m) => m.from === from && m.to === to);
}

describe("初始局面", () => {
  it("32 枚棋子，红先，初始合法着法 44 步（含炮打马）", () => {
    const b = createInitialBoard();
    expect(b.filter((p) => p !== 0)).toHaveLength(32);
    const st = getStatus(b, RED);
    expect(st.over).toBe(false);
    expect(st.inCheck).toBe(false);
    expect(st.moves).toHaveLength(44);
  });

  it("双兵种价值：红正黑负", () => {
    const b = createInitialBoard();
    expect(b[sq(4, 0)]).toBe(KING);
    expect(b[sq(4, 9)]).toBe(-KING);
    expect(b[sq(1, 2)]).toBe(CANNON);
    expect(b[sq(1, 7)]).toBe(-CANNON);
    expect(b[sq(0, 3)]).toBe(SOLDIER);
    expect(b[sq(0, 6)]).toBe(-SOLDIER);
  });
});

describe("马", () => {
  it("走日字，蹩马腿不能走", () => {
    const b = emptyBoard();
    put(b, 4, 5, HORSE);
    put(b, 4, 4, RED * 1); // 下方马腿被挡
    const moves = pseudoMovesFrom(b, sq(4, 5));
    expect(moves).toHaveLength(6); // 8 个方向去掉下方两个
    expect(hasMove(moves, 4, 5, 3, 3)).toBe(false);
    expect(hasMove(moves, 4, 5, 5, 3)).toBe(false);
    expect(hasMove(moves, 4, 5, 3, 7)).toBe(true);
    expect(hasMove(moves, 4, 5, 5, 7)).toBe(true);
    expect(hasMove(moves, 4, 5, 2, 4)).toBe(true);
  });

  it("横向马腿被挡时只剩竖向跳跃", () => {
    const b = emptyBoard();
    put(b, 4, 5, HORSE);
    put(b, 5, 5, -KING);
    put(b, 3, 5, RED * 7);
    const moves = pseudoMovesFrom(b, sq(4, 5));
    expect(hasMove(moves, 4, 5, 6, 4)).toBe(false);
    expect(hasMove(moves, 4, 5, 6, 6)).toBe(false);
    expect(hasMove(moves, 4, 5, 2, 4)).toBe(false);
    expect(hasMove(moves, 4, 5, 2, 6)).toBe(false);
    // 前进方向马腿在 (4,6)，未被挡
    expect(hasMove(moves, 4, 5, 3, 7)).toBe(true);
    expect(hasMove(moves, 4, 5, 5, 7)).toBe(true);
  });
});

describe("相/象", () => {
  it("田字，塞象眼不能走，且不能过河", () => {
    const b = emptyBoard();
    put(b, 2, 0, ELEPHANT);
    put(b, 3, 1, SOLDIER); // 塞象眼
    let moves = pseudoMovesFrom(b, sq(2, 0));
    expect(hasMove(moves, 2, 0, 4, 2)).toBe(false);
    expect(hasMove(moves, 2, 0, 0, 2)).toBe(true);

    const b2 = emptyBoard();
    put(b2, 2, 4, ELEPHANT);
    moves = pseudoMovesFrom(b2, sq(2, 4));
    expect(hasMove(moves, 2, 4, 0, 6)).toBe(false); // 过河
    expect(hasMove(moves, 2, 4, 4, 6)).toBe(false);
    expect(hasMove(moves, 2, 4, 0, 2)).toBe(true);
    expect(hasMove(moves, 2, 4, 4, 2)).toBe(true);
  });

  it("黑象不能走到红方半场", () => {
    const b = emptyBoard();
    put(b, 2, 5, -ELEPHANT);
    const moves = pseudoMovesFrom(b, sq(2, 5));
    expect(hasMove(moves, 2, 5, 0, 3)).toBe(false);
    expect(hasMove(moves, 2, 5, 4, 3)).toBe(false);
    expect(hasMove(moves, 2, 5, 0, 7)).toBe(true);
    expect(hasMove(moves, 2, 5, 4, 7)).toBe(true);
  });
});

describe("仕/士与帅/将", () => {
  it("仕只能在九宫内斜走", () => {
    const b = emptyBoard();
    put(b, 4, 1, ADVISOR);
    const moves = pseudoMovesFrom(b, sq(4, 1));
    expect(moves.map((m) => m.to).sort((a, c) => a - c)).toEqual(
      [sq(3, 0), sq(5, 0), sq(3, 2), sq(5, 2)].sort((a, c) => a - c),
    );
    const b2 = emptyBoard();
    put(b2, 3, 2, ADVISOR);
    const m2 = pseudoMovesFrom(b2, sq(3, 2));
    expect(m2.map((m) => m.to)).toEqual([sq(4, 1)]);
  });

  it("帅只能在九宫内直走一步", () => {
    const b = emptyBoard();
    put(b, 4, 1, KING);
    const moves = pseudoMovesFrom(b, sq(4, 1));
    expect(moves.map((m) => m.to).sort((a, c) => a - c)).toEqual(
      [sq(4, 0), sq(4, 2), sq(3, 1), sq(5, 1)].sort((a, c) => a - c),
    );
    const b2 = emptyBoard();
    put(b2, 3, 0, KING);
    const m2 = pseudoMovesFrom(b2, sq(3, 0)).map((m) => m.to).sort((a, c) => a - c);
    expect(m2).toEqual([sq(3, 1), sq(4, 0)].sort((a, c) => a - c));
  });

  it("将帅照面：中间无子时互为将军，不能走成照面", () => {
    const open = emptyBoard();
    put(open, 4, 0, KING);
    put(open, 4, 9, -KING);
    expect(isKingInCheck(open, RED)).toBe(true);
    expect(isKingInCheck(open, BLACK)).toBe(true);

    // 中间隔一枚过河兵：未照面；兵横移会暴露帅，属非法，只能前进
    const b = emptyBoard();
    put(b, 4, 0, KING);
    put(b, 4, 9, -KING);
    put(b, 4, 5, SOLDIER);
    expect(isKingInCheck(b, RED)).toBe(false);
    expect(isKingInCheck(b, BLACK)).toBe(false);
    const moves = legalMovesFrom(b, sq(4, 5));
    expect(moves.map((m) => m.to)).toEqual([sq(4, 6)]);
  });
});

describe("炮", () => {
  it("不吃子时如车走直线，吃子必须隔一个炮架", () => {
    const b = emptyBoard();
    put(b, 4, 0, KING);
    put(b, 3, 9, -KING);
    put(b, 4, 4, CANNON);
    put(b, 4, 6, SOLDIER); // 炮架
    put(b, 4, 8, -CHARIOT);
    put(b, 4, 9, -HORSE);
    const raw = pseudoMovesFrom(b, sq(4, 4));
    const tos = new Set(raw.map((m) => m.to));
    expect(tos.has(sq(4, 5))).toBe(true);
    expect(tos.has(sq(4, 7))).toBe(false); // 不能越过炮架不吃子
    expect(tos.has(sq(4, 8))).toBe(true); // 隔一子吃车
    expect(tos.has(sq(4, 9))).toBe(false); // 两子之间不能吃第二个

    // 只有一格敌子作炮架时不能吃它，也不能越过去
    const b2 = emptyBoard();
    put(b2, 4, 4, CANNON);
    put(b2, 4, 8, -CHARIOT);
    const raw2 = pseudoMovesFrom(b2, sq(4, 4));
    expect(raw2.some((m) => m.captured !== 0)).toBe(false);
    expect(hasMove(raw2, 4, 4, 4, 7)).toBe(true);
    expect(hasMove(raw2, 4, 4, 4, 8)).toBe(false);
  });
});

describe("兵/卒", () => {
  it("未过河只能向前，过河后可左右横走，永不后退", () => {
    const b = emptyBoard();
    put(b, 4, 4, SOLDIER);
    let moves = pseudoMovesFrom(b, sq(4, 4));
    expect(moves.map((m) => m.to)).toEqual([sq(4, 5)]);

    put(b, 4, 5, SOLDIER);
    b[sq(4, 4)] = 0;
    moves = pseudoMovesFrom(b, sq(4, 5));
    expect(moves.map((m) => m.to).sort((a, c) => a - c)).toEqual(
      [sq(3, 5), sq(5, 5), sq(4, 6)].sort((a, c) => a - c),
    );
    expect(hasMove(moves, 4, 5, 4, 4)).toBe(false);
  });

  it("黑卒向前是 y-1", () => {
    const b = emptyBoard();
    put(b, 4, 5, -SOLDIER);
    expect(pseudoMovesFrom(b, sq(4, 5)).map((m) => m.to)).toEqual([sq(4, 4)]);
    put(b, 4, 4, -SOLDIER);
    b[sq(4, 5)] = 0;
    const moves = pseudoMovesFrom(b, sq(4, 4));
    expect(hasMove(moves, 4, 4, 3, 4)).toBe(true);
    expect(hasMove(moves, 4, 4, 5, 4)).toBe(true);
    expect(hasMove(moves, 4, 4, 4, 5)).toBe(false);
  });
});

describe("将军与合法性", () => {
  it("被牵制的马不能离开纵线送将", () => {
    const b = emptyBoard();
    put(b, 4, 0, KING);
    put(b, 4, 4, HORSE);
    put(b, 4, 9, -CHARIOT);
    put(b, 3, 9, -KING);
    expect(isKingInCheck(b, RED)).toBe(false);
    expect(legalMovesFrom(b, sq(4, 4))).toHaveLength(0);
  });

  it("逆向马检测：马腿位置正确", () => {
    // 黑马在 (3,7) 踩红帅 (4,5)，马腿在 (3,6)/(4,8?)：dx=1,dy=-2 → 马腿在 (3,6)
    const b = emptyBoard();
    put(b, 4, 5, KING);
    put(b, 3, 7, -HORSE);
    put(b, 0, 9, -KING);
    expect(isKingInCheck(b, RED)).toBe(true);
    b[sq(3, 6)] = RED * SOLDIER; // 蹩马腿
    expect(isKingInCheck(b, RED)).toBe(false);
  });

  it("将军状态下的合法着法必须应将，且帅不能横移到与将照面的纵线", () => {
    const b = emptyBoard();
    put(b, 4, 0, KING);
    put(b, 3, 9, -KING);
    put(b, 4, 8, -CHARIOT);
    put(b, 0, 5, CHARIOT);
    expect(isKingInCheck(b, RED)).toBe(true);
    const moves = legalMoves(b, RED);
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) {
      const after = b.slice();
      after[m.from] = 0;
      after[m.to] = m.piece;
      expect(isKingInCheck(after, RED)).toBe(false);
    }
    expect(hasMove(moves, 0, 5, 4, 5)).toBe(true); // 车垫在将帅之间
    expect(hasMove(moves, 4, 0, 5, 0)).toBe(true); // 帅避开纵线
    expect(hasMove(moves, 4, 0, 3, 0)).toBe(false); // 帅平到黑将所在纵线 → 照面
  });

  it("将死：黑方被将且无解", () => {
    const b = emptyBoard();
    put(b, 4, 0, KING);
    put(b, 4, 7, RED * CHARIOT);
    put(b, 3, 8, RED * CHARIOT);
    put(b, 5, 8, RED * CHARIOT);
    put(b, 4, 9, -KING);
    const st = getStatus(b, BLACK);
    expect(st.inCheck).toBe(true);
    expect(st.moves).toHaveLength(0);
    expect(st.over).toBe(true);
    expect(st.winner).toBe(RED);
    expect(st.reason).toBe("checkmate");
  });

  it("困毙（无子可动但未被将）同样判负", () => {
    const b = emptyBoard();
    put(b, 3, 0, KING);
    put(b, 4, 9, -KING);
    put(b, 3, 8, RED * CHARIOT);
    put(b, 5, 8, RED * CHARIOT);
    put(b, 0, 0, RED * SOLDIER);
    // 红兵在 (0,0) 可动，先确认黑方无着
    const st = getStatus(b, BLACK);
    expect(st.inCheck).toBe(false);
    expect(st.moves).toHaveLength(0);
    expect(st.over).toBe(true);
    expect(st.winner).toBe(RED);
    expect(st.reason).toBe("stalemate");
  });
});

describe("中文记谱", () => {
  it("开局常见着法", () => {
    const b = createInitialBoard();
    // 红炮二平五：x=7 → x=4
    expect(
      moveToChinese(b, { from: sq(7, 2), to: sq(4, 2), piece: CANNON, captured: 0 }),
    ).toBe("炮二平五");
    // 红马八进七：(1,0) → (2,2)
    expect(
      moveToChinese(b, { from: sq(1, 0), to: sq(2, 2), piece: HORSE, captured: 0 }),
    ).toBe("马八进七");
    // 红车九进一：(0,0) → (0,1)
    expect(
      moveToChinese(b, { from: sq(0, 0), to: sq(0, 1), piece: CHARIOT, captured: 0 }),
    ).toBe("车九进一");
    // 黑马8进7：(7,9) → (6,7)
    expect(
      moveToChinese(b, { from: sq(7, 9), to: sq(6, 7), piece: -HORSE, captured: 0 }),
    ).toBe("马8进7");
    // 黑炮2平5：(1,7) → (4,7)
    expect(
      moveToChinese(b, { from: sq(1, 7), to: sq(4, 7), piece: -CANNON, captured: 0 }),
    ).toBe("炮2平5");
    // 红兵五进一：(4,3) → (4,4)
    expect(
      moveToChinese(b, { from: sq(4, 3), to: sq(4, 4), piece: SOLDIER, captured: 0 }),
    ).toBe("兵五进一");
  });

  it("同列同兵种用前/后区分", () => {
    const b = emptyBoard();
    put(b, 4, 4, SOLDIER);
    put(b, 4, 3, SOLDIER);
    expect(moveToChinese(b, { from: sq(4, 4), to: sq(4, 5), piece: SOLDIER, captured: 0 })).toBe(
      "前兵进一",
    );
    expect(moveToChinese(b, { from: sq(4, 3), to: sq(3, 3), piece: SOLDIER, captured: 0 })).toBe(
      "后兵平六",
    );

    const bb = emptyBoard();
    put(bb, 0, 7, -CHARIOT);
    put(bb, 0, 9, -CHARIOT);
    // 黑方 y 小者为前
    expect(moveToChinese(bb, { from: sq(0, 9), to: sq(4, 9), piece: -CHARIOT, captured: 0 })).toBe(
      "后车平5",
    );
    expect(moveToChinese(bb, { from: sq(0, 7), to: sq(0, 6), piece: -CHARIOT, captured: 0 })).toBe(
      "前车进1",
    );
  });

  it("马/相/仕 进退记目标纵线，车炮直进记步数", () => {
    const b = emptyBoard();
    put(b, 4, 1, ADVISOR);
    expect(moveToChinese(b, { from: sq(4, 1), to: sq(5, 2), piece: ADVISOR, captured: 0 })).toBe(
      "仕五进四",
    );
    put(b, 2, 0, ELEPHANT);
    expect(moveToChinese(b, { from: sq(2, 0), to: sq(4, 2), piece: ELEPHANT, captured: 0 })).toBe(
      "相七进五",
    );
    put(b, 0, 2, CHARIOT);
    expect(moveToChinese(b, { from: sq(0, 2), to: sq(0, 6), piece: CHARIOT, captured: 0 })).toBe(
      "车九进四",
    );
    const bb = emptyBoard();
    put(bb, 4, 9, ADVISOR * -1);
    expect(moveToChinese(bb, { from: sq(4, 9), to: sq(3, 8), piece: -ADVISOR, captured: 0 })).toBe(
      "士5进4",
    );
  });
});

describe("局面键", () => {
  it("行动方与棋子排布共同决定键值", () => {
    const b = createInitialBoard();
    const k1 = positionKey(b, RED);
    const k2 = positionKey(b, BLACK);
    expect(k1).not.toBe(k2);
    const c = b.slice();
    c[sq(0, 0)] = 0;
    expect(positionKey(c, RED)).not.toBe(k1);
  });
});

// 避免未使用告警：Side 仅作为类型在辅助函数签名里使用
export type _Side = Side;
