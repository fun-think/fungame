import { describe, it, expect, afterEach } from "vitest";
import {
  canAcceptBoardInput,
  canAutoHint,
  clampSpread,
  isBootPlaceholder,
  SPREAD_MIN,
  SPREAD_MAX,
  PHASE_MS,
  LAYER_MS,
  useGame,
  type GameStore,
} from "../../state/store";
import { LEVELS } from "../../game/levels";
import { allMoves, findAnyMove, isSwapValid } from "../../game/moves";
import { MAX_CHAIN } from "../../game/resolve";
import { lineClearCells } from "../../game/special";
import { findMatches } from "../../game/match";
import { type Board, LINE_NONE, LINE_X, LINE_Y, LINE_Z, clone, fromGrid, unidx } from "../../game/board";
import { deadlockBoardFixture, findInvalidNeighbor } from "./fixtures";

const G = () => useGame.getState();

describe("输入锁", () => {
  it("只有 idle 且没有弹层占屏才接受棋盘输入", () => {
    expect(canAcceptBoardInput({ phase: "idle", modalOpen: false })).toBe(true);
    for (const phase of ["swapping", "swapback", "resolving", "shuffling"] as const) {
      expect(canAcceptBoardInput({ phase, modalOpen: false })).toBe(false);
    }
    // Task 20：弹层占屏也算在这道门里。遮罩与棋盘之间那道屏障本来只是一条 CSS
    // （`.scrim { pointer-events: auto }`），CSS 一改就静默失效；这条判据是同一件事的规则层写法。
    for (const phase of ["idle", "swapping", "swapback", "resolving", "shuffling"] as const) {
      expect(canAcceptBoardInput({ phase, modalOpen: true })).toBe(false);
    }
  });

  it("弹层占屏时 attemptSwap / activateSpecial / select 三格棋盘输入一律不改状态", () => {
    G().startLevel(1, 42);
    const m = findAnyMove(G().board)!;
    G().reportModal("intro", true);
    const before = G();
    const moves = before.movesLeft;
    before.attemptSwap(m.swap.a, m.swap.b);
    before.activateSpecial(m.swap.a);
    before.select(m.swap.a);
    expect(G().phase).toBe("idle"); // 没进 swapping，也没进 resolving
    expect(G().movesLeft).toBe(moves); // 步数一格没动（扣步在 tick 的 swapping→resolving 那一支）
    expect(G().selected).toBeNull(); // 选中框也不许画在遮罩背后
    expect(G().resolution).toBeNull();
    G().reportModal("intro", false);
    // 关掉之后同一次交换立刻正常走 —— 挡的是「弹层占屏」这段时间，不是把输入永久锁死
    G().attemptSwap(m.swap.a, m.swap.b);
    expect(G().phase).toBe("swapping");
    expect(G().pendingSwapCell).toBe(m.swap.b);
    G().tick(200); // 走完 swapping 那一步：这时才轮到扣步
    expect(G().movesLeft).toBe(moves - 1);
  });

  it("闲置自动提示的判据：只有「在局中 + 还没提示 + 没弹层占屏」三条同时成立才亮", () => {
    G().startLevel(1, 42);
    expect(canAutoHint(G())).toBe(true);
    G().hintNow();
    expect(canAutoHint(G())).toBe(false); // 已经有提示了，不许再亮一次
    G().startLevel(1, 42);
    G().reportModal("intro", true);
    // 评审 I2 的那一条：目标卡不改 `status`，只有 `modalOpen` 知道「画面此刻归卡片」。
    // 删掉 IdleWatch 里那半句判据以前不会有任何测试变红，现在会。
    expect(canAutoHint(G())).toBe(false);
    G().reportModal("intro", false);
    expect(canAutoHint(G())).toBe(true);
    // 结算之后也不亮（`tick` 那一边已经不再走 idle 分支，这条是给人看的第二道）
    useGame.setState({ status: "won" });
    expect(canAutoHint(G())).toBe(false);
    useGame.setState({ status: "playing" });
  });
});
describe("层间距", () => {
  it("夹紧到 [1.00, 2.20]", () => {
    expect(SPREAD_MIN).toBe(1.0);
    expect(SPREAD_MAX).toBe(2.2);
    expect(clampSpread(0.5)).toBe(1.0);
    expect(clampSpread(9)).toBe(2.2);
    expect(clampSpread(1.35)).toBe(1.35);
  });
});

describe("phase 状态机", () => {
  it("开局进入 idle 且棋盘有解", () => {
    G().startLevel(1, 42);
    const s = G();
    expect(s.phase).toBe("idle");
    expect(s.status).toBe("playing");
    expect(s.movesLeft).toBe(20);
    expect(s.shown).toBe(s.board);
    expect(findAnyMove(s.board)).not.toBeNull();
  });

  it("startLevel 清掉上一块盘的 fadeMap（渲染层订阅它，留着就会换关后一片暗）", () => {
    G().startLevel(1, 42);
    G().setFade(new Map([[3, 0.85], [4, 0.25]]));
    expect(G().fadeMap.size).toBe(2);
    G().startLevel(2, 7);
    expect(G().fadeMap.size).toBe(0);
    G().setFade(new Map([[1, 0.85]]));
    G().restart();
    expect(G().fadeMap.size).toBe(0);
  });

  it("非法交换走 swapback 且不消耗步数", () => {
    G().startLevel(1, 42);
    const before = G().movesLeft;
    const b0 = [...G().board.types];
    const bad = findInvalidNeighbor(G());
    G().attemptSwap(bad.a, bad.b);
    expect(G().phase).toBe("swapback");
    G().tick(PHASE_MS.swapback + 1);
    expect(G().phase).toBe("idle");
    expect(G().movesLeft).toBe(before);
    expect([...G().board.types]).toEqual(b0);
  });

  it("合法交换消耗一步并进入 resolving", () => {
    G().startLevel(1, 42);
    const m = findAnyMove(G().board)!;
    G().attemptSwap(m.swap.a, m.swap.b);
    expect(G().phase).toBe("swapping");
    G().tick(PHASE_MS.swapping + 1);
    expect(G().phase).toBe("resolving");
    expect(G().movesLeft).toBe(19);
    expect(G().resolution!.layers.length).toBeGreaterThanOrEqual(1);
  });

  it("resolving 按 LAYER_MS 逐层推进，结束后回 idle 且 board 等于最终盘", () => {
    G().startLevel(1, 42);
    const m = findAnyMove(G().board)!;
    G().attemptSwap(m.swap.a, m.swap.b);
    G().tick(PHASE_MS.swapping + 1);
    const L = G().resolution!.layers.length;
    for (let k = 0; k < L; k++) {
      expect(G().layerIndex).toBe(k);
      expect(G().shown).toBe(G().resolution!.layers[k].boardAfter);
      G().tick(LAYER_MS);
    }
    expect(G().phase).toBe("idle");
    expect([...G().board.types]).toEqual([...G().resolution!.board.types]);
    expect(G().score).toBeGreaterThan(0);
    expect(G().clearedNow).toEqual([]);
  });

  it("非 idle 时吞掉棋盘输入（输入锁）", () => {
    G().startLevel(1, 42);
    const m = findAnyMove(G().board)!;
    G().attemptSwap(m.swap.a, m.swap.b);
    const t0 = G().movesLeft;
    G().attemptSwap(m.swap.b, m.swap.a);
    expect(G().movesLeft).toBe(t0);
    expect(G().phase).toBe("swapping");
  });

  it("单帧巨款 tick 最多推进一个阶段迁移", () => {
    G().startLevel(1, 42);
    const m = findAnyMove(G().board)!;
    G().attemptSwap(m.swap.a, m.swap.b);
    G().tick(60_000);
    expect(G().phase).toBe("resolving");
    expect(G().layerIndex).toBe(0);
  });

  it("死局自动洗牌并给 toast", () => {
    G().startLevel(1, 42);
    const dead = deadlockBoardFixture();
    useGame.setState({ board: dead, shown: dead, phase: "idle" });
    G().tick(1);
    expect(G().phase).toBe("shuffling");
    expect(G().toast).toBe("棋盘重排");
    G().tick(PHASE_MS.shuffling + 1);
    expect(G().phase).toBe("idle");
    expect(findAnyMove(G().board)).not.toBeNull();
  });

  it("达成目标 → won 与星级；步数耗尽未达成 → lost", () => {
    G().startLevel(1, 42);
    // 分数取「刚好够三星」那一档，跟着 `levels.ts` 的门标走（门标是 Task 21 的调平对象，写死数字会红得没头没脑）
    useGame.setState({
      tally: { clearedByType: [9, 9, 9, 9], clearedAny: 25, brokenShells: 0, score: LEVELS[0].threeStar },
      movesLeft: 10,
    });
    G().tick(1);
    expect(G().status).toBe("won");
    expect(G().stars).toBe(3);

    G().startLevel(1, 42);
    useGame.setState({ movesLeft: 0 });
    G().tick(1);
    expect(G().status).toBe("lost");
    expect(G().stars).toBe(0);
  });

  it("hint 给出的交换确实合法", () => {
    G().startLevel(2, 7);
    G().hintNow();
    expect(isSwapValid(G().board, G().hint)).toBe(true);
  });

  it("select 点到自己转深度循环，不改选中", () => {
    G().startLevel(1, 42);
    G().select(7);
    expect(G().selected).toBe(7);
    expect(G().depth).toBe(0);
    G().select(7);
    expect(G().depth).toBe(1);
    expect(G().selected).toBe(7);
    G().select(null);
    expect(G().selected).toBeNull();
    expect(G().depth).toBe(0);
  });

  it("闲置计时只在 idle 累加", () => {
    G().startLevel(1, 42);
    G().tick(10);
    expect(G().idleMs).toBe(10);
    const m = findAnyMove(G().board)!;
    G().attemptSwap(m.swap.a, m.swap.b);
    const frozen = G().idleMs;
    G().tick(10);
    expect(G().idleMs).toBe(frozen);
  });
});

describe("深度游标与预览（渲染层需要的两个小 action，Task 14 I4）", () => {
  it("resetDepth 只归零 depth，selected / previewCells / hovered 一律不碰", () => {
    G().startLevel(1, 42);
    G().select(7);
    G().cycleDepth();
    G().cycleDepth();
    G().setPreview([1, 2, 3]);
    G().hover(9);
    expect(G().depth).toBe(2);
    G().resetDepth();
    expect(G().depth).toBe(0);
    // 取消选中是 select(null) 的职责；混在一起的话，「位移超过 8px 归零」会把玩家选好的格一起弄丢
    expect(G().selected).toBe(7);
    expect(G().previewCells).toEqual([1, 2, 3]);
    expect(G().hovered).toBe(9);
  });

  it("resetDepth 与 select(null) 分工：后者仍一起清 selected / depth / previewCells", () => {
    G().startLevel(1, 42);
    G().select(7);
    G().cycleDepth();
    G().setPreview([9]);
    G().select(null);
    expect(G().selected).toBeNull();
    expect(G().depth).toBe(0);
    expect(G().previewCells).toEqual([]);
  });

  it("setPreview 原样收下格号表，空数组就是无预览", () => {
    G().startLevel(1, 42);
    G().setPreview([4, 5, 6]);
    expect(G().previewCells).toEqual([4, 5, 6]);
    G().setPreview([]);
    expect(G().previewCells).toEqual([]);
  });

  it("两个 action 都不越界改别的状态（不消耗步数、不动 phase）", () => {
    G().startLevel(1, 42);
    const moves = G().movesLeft;
    G().resetDepth();
    G().setPreview([1]);
    expect(G().phase).toBe("idle");
    expect(G().movesLeft).toBe(moves);
    expect(G().board).toBe(G().shown);
  });
});

describe("resetIdle（Task 16 Step 4b：渲染层重置闲置计时的唯一入口）", () => {
  it("把 idleMs 归零，其余每一个字段都保持同一引用 / 同一值", () => {
    G().startLevel(1, 42);
    G().hintNow(); // 留一条提示：resetIdle 不许顺带把提示清了（提示是提示，计时是计时）
    G().setToast("棋盘重排");
    G().setFade(new Map([[3, 0.85]]));
    G().select(5);
    G().tick(10); // idle + playing 才累加；hintNow 自己已归过一次零，所以这里正好是 10
    const before = { ...G() };
    expect(before.idleMs).toBe(10);
    expect(before.hint).not.toBeNull();

    G().resetIdle();

    const after = G();
    expect(after.idleMs).toBe(0);
    // 逐键比对才是真正的哨兵：以后有人往 resetIdle 里多塞一个字段（顺带清 hint、清 toast、清 fadeMap…），
    // 这里立刻红。（原来旁边还有一句 `Object.keys(after)` 与 `Object.keys(before)` 相等 —— 两句都出自
    // 同一个 state 对象，键集天然相同，永远红不起来，是一句假断言，已删。）
    for (const key of Object.keys(before) as (keyof GameStore)[]) {
      if (key === "idleMs") continue;
      expect(after[key]).toBe(before[key]);
    }
  });

  it("不看 phase：连锁途中的活动同样能归零，也不碰 phase / movesLeft / hint", () => {
    G().startLevel(1, 42);
    G().tick(10);
    const m = findAnyMove(G().board)!;
    G().attemptSwap(m.swap.a, m.swap.b);
    expect(G().phase).toBe("swapping");
    G().tick(10); // 非 idle 阶段不累加（既有行为），idleMs 停在 10
    expect(G().idleMs).toBe(10);
    G().resetIdle();
    expect(G().idleMs).toBe(0);
    expect(G().phase).toBe("swapping"); // 阶段锁归 canAcceptBoardInput 管，与这个计时器无关
    expect(G().movesLeft).toBe(20);
    expect(G().hint).toBeNull();
  });

  it("归零之后 tick 从 0 重新累加（自动提示能一轮一轮地重新计时）", () => {
    G().startLevel(1, 42);
    G().tick(30);
    expect(G().idleMs).toBe(30);
    G().resetIdle();
    expect(G().idleMs).toBe(0);
    G().tick(25);
    expect(G().idleMs).toBe(25);
  });

  it("hintNow 自带归零 —— 闲置到点自动亮提示那条路靠的就是这一条", () => {
    G().startLevel(1, 42);
    G().tick(40);
    expect(G().idleMs).toBe(40);
    G().hintNow(); // Hud 的 IdleWatch 到点时只做这一件事（`hintNow` 那条 set 顺带把 idleMs 归零）
    expect(G().idleMs).toBe(0);
    expect(G().hint).not.toBeNull();
  });
});

// 评审 I2：弹层占屏时不许亮自动提示，喂它的闲置计时也得停下。判据是 store 里那**一个**字段
// （`modalOpen`），由弹层自己在挂载/卸载时经 `reportModal` 登记 —— 目标卡不改 `status`，
// 「课文读完之前提示别在遮罩背后亮起来」这件事只能由它来说。
describe("modalOpen / reportModal（弹层占屏）", () => {
  // 每个用例自己收尾：`modalOpen` 漏出去会让本文件后面所有 `tick` 都不再给 `idleMs` 加钱。
  afterEach(() => {
    useGame.getState().reportModal("intro", false);
    useGame.getState().reportModal("result", false);
    expect(useGame.getState().modalOpen).toBe(false);
  });

  it("登记「开」即占屏，并顺手把闲置计时归零（6 秒从关掉那一刻重新起算）", () => {
    G().startLevel(1, 42);
    G().tick(40);
    expect(G().idleMs).toBe(40);
    G().reportModal("intro", true);
    expect(G().modalOpen).toBe(true);
    expect(G().idleMs).toBe(0);
  });

  it("占屏期间 tick 不再累加；关掉之后从 0 重新数", () => {
    G().startLevel(1, 42);
    G().reportModal("intro", true);
    for (let i = 0; i < 20; i++) G().tick(50); // 每帧都在 tick，一格都不许涨
    expect(G().idleMs).toBe(0);
    G().reportModal("intro", false);
    expect(G().modalOpen).toBe(false);
    G().tick(30);
    expect(G().idleMs).toBe(30);
  });

  it("两个弹层一开一关不清对方的占屏（关卡表 → 新关目标卡那次交接跑在同一次提交里）", () => {
    G().reportModal("result", true); // 结算页（含关卡表那一页）在场
    G().reportModal("intro", true); // 选了下一关 → 目标卡弹出
    G().reportModal("result", false); // 结算页随后卸载；cleanup 与 setup 的先后顺序由组件树决定
    expect(G().modalOpen).toBe(true); // 无论谁先谁后，此刻仍然有弹层在场
    G().reportModal("intro", false);
    expect(G().modalOpen).toBe(false);
  });

  it("reportModal 只动 modalOpen（外加打开那一刻的 idleMs），其余字段一格都不碰", () => {
    G().startLevel(1, 42);
    const before = { ...G() };
    expect(before.idleMs).toBe(0); // startLevel 自己归零，所以「打开时也归零」这件事在这里是无害的重复
    G().reportModal("intro", true);
    const after = G();
    expect(after.modalOpen).toBe(true);
    expect(after.idleMs).toBe(0);
    // 逐键比对（同 resetIdle 那条的先例）：以后有人往 reportModal 里多塞一个字段，这里立刻红
    for (const key of Object.keys(before) as (keyof GameStore)[]) {
      if (key === "modalOpen") continue;
      expect(after[key]).toBe(before[key]);
    }
  });

  it("重复登记同一个人不重复占屏，撤两次也只撤干净一次", () => {
    G().reportModal("intro", true);
    G().reportModal("intro", true);
    expect(G().modalOpen).toBe(true);
    G().reportModal("intro", false);
    expect(G().modalOpen).toBe(false);
    G().reportModal("intro", false); // 没登记过的撤销不该把别人的占屏也摘掉
    expect(G().modalOpen).toBe(false);
  });
});

describe("线爆块：点爆它恰好消耗一步（spec §5.8，Task 21 接线）", () => {
  /**
   * 在第 `cell` 格塞一个线爆块（`special` 是 `Uint8Array`，`createBoard` 给的全是 0，所以「只有这一格」
   * 是能保证的）。`board` 与 `shown` 必须同时换成**同一个引用** —— 那是 idle 态的不变量
   * （`store.ts:431-432` 开局、`:696-697` 连锁收尾都成对写），只写一个就是在测一个浏览器里不存在的状态。
   */
  const plant = (levelId: number, seed: number, cell: number, code: number): Board => {
    G().startLevel(levelId, seed);
    const b = clone(G().board);
    b.special[cell] = code;
    useGame.setState({ board: b, shown: b });
    return b;
  };

  /** 把 resolving（以及可能的 shuffling）走到回 idle，每 tick 推一层，带死循环保险。 */
  const settle = (): void => {
    for (let guard = 0; guard < MAX_CHAIN + 8 && G().phase !== "idle"; guard++) G().tick(LAYER_MS);
  };

  it("点它 → 清掉穿过它那根轴的整条线，整段只花一步，之后照样回 idle", () => {
    // 4×4×4 的第 1 关，idx 9 = (1,2,0)；LINE_X 清的是同 (y,z) 的那一整行 = 8..11
    const b = plant(1, 42, 9, LINE_X);
    const moves = G().movesLeft;
    const line = lineClearCells(b, 9);
    expect(line).toEqual([8, 9, 10, 11]); // 整行 = w 格，轴对得上（`special.ts:20-31`）

    G().select(9);
    G().attemptSwap(9, 13); // 13 = (1,3,0)，是 9 的六邻；attemptSwap 看见 special[a] 就转交 activateSpecial
    expect(G().phase).toBe("resolving"); // **没有**经过 swapping：这不是交换，是引爆
    expect(G().movesLeft).toBe(moves - 1); // 扣步就发生在点爆这一刻
    expect(G().clearedNow).toEqual(line); // 第一层清的就是那整行
    // 强清那一层没有成线（`resolve.ts:55-58` 把 lines 留空）⇒ 光条没素材、这一刀本身不计分，
    // 计分从连锁第 2 层起。Task 18 裁定的那条在这里落地，所以它也该被钉住。
    expect(G().resolution!.layers[0].lines).toEqual([]);
    expect(G().score).toBe(0);
    expect(G().selected).toBeNull(); // 点完就把选中让开（同交换成功那一条）

    settle();
    expect(G().phase).toBe("idle");
    // 这一条才是 brief 那句「不消耗额外步数触发二次交换」的落点：整段走完，步数只动了 1
    expect(G().movesLeft).toBe(moves - 1);
    expect(G().clearedNow).toEqual([]); // ClearFx 靠这个引用换掉旧光条
    expect(G().board.special[9]).toBe(LINE_NONE); // 它自己也跟着没了（spec §5.8 第三条）
    for (const c of line) expect(G().board.special[c]).toBe(LINE_NONE);
  });

  it("三根轴各自清自己那条线：LINE_Y 清整列、LINE_Z 清整深道", () => {
    for (const [code, expectLen] of [[LINE_Y, 4], [LINE_Z, 4]] as const) {
      const b = plant(1, 42, 9, code);
      const cells = lineClearCells(b, 9);
      expect(cells.length).toBe(expectLen);
      const moves = G().movesLeft;
      G().activateSpecial(9);
      expect(G().clearedNow).toEqual(cells);
      expect(G().movesLeft).toBe(moves - 1);
      // 清出去的格必须真的共轴：LINE_Y ⇒ x 与 z 不动；LINE_Z ⇒ x 与 y 不动。
      // 再加一条「这一列/深道里确实出现过别的格」，否则「共轴」在只有一格的集合上是空转。
      const [x0, y0, z0] = unidx(b, 9);
      let sawAnother = false;
      for (const c of cells) {
        const [x, y, z] = unidx(b, c);
        if (code === LINE_Y) expect([x, z]).toEqual([x0, z0]);
        else expect([x, y]).toEqual([x0, y0]);
        if (c !== 9) sawAnother = true;
      }
      expect(sawAnother, `code=${code} 只清了自己一格，那不是线`).toBe(true);
      settle();
      expect(G().phase).toBe("idle");
    }
  });

  it("没有线爆块的格点不动：不扣步、不进 resolving", () => {
    G().startLevel(1, 42);
    const moves = G().movesLeft;
    expect(G().board.special.every((s) => s === LINE_NONE)).toBe(true);
    G().activateSpecial(9);
    expect(G().phase).toBe("idle");
    expect(G().movesLeft).toBe(moves);
    expect(G().resolution).toBeNull();
  });

  it("拖一块普通宝石换进线爆块格 = 普通交换（不替玩家引爆）", () => {
    // `attemptSwap` 只看 `special[a]`（a = 拖拽的起点 / 点选里先选中的那格）。反向那一条留给交换路径，
    // 线爆块跟着宝石一起搬走（`moves.applySwap` 连 `special` 一起换）—— `Picker` 那一边靠
    // `tapAction` 的 `detonate` 支补上「点它 = 引爆」，两条合起来才覆盖 spec §5.8 那句话。
    // 线爆块塞在**某一步合法步的一端**，这样「从外面换进它」那一步一定存在（先前这里写死格号 9，
    // 而那个种子的 9 格没有任何合法步，测到的是 swapback —— 结论碰巧没错，钉住的却是「弹回来了」
    // 而不是「走的是交换那条相」）。格号从 allMoves 现取，不跟着种子漂。
    G().startLevel(1, 42);
    const m = allMoves(G().board)[0];
    expect(m, "开局盘该有合法步").toBeDefined();
    const b = clone(G().board);
    b.special[m!.a] = LINE_X;
    useGame.setState({ board: b, shown: b });
    expect(b.special[m!.b]).toBe(LINE_NONE);
    G().attemptSwap(m!.b, m!.a);
    expect(G().phase).toBe("swapping"); // 交换相，不是引爆后的 resolving
    expect(G().pendingSwapCell).toBe(m!.a);
    expect(G().resolution).toBeNull();
    expect(G().movesLeft).toBe(20); // 扣步在 swapping → resolving 那一刀，这里还没扣
  });

  it("resolving 途中再点一次不会二次引爆（输入锁 + 步数不重复扣）", () => {
    plant(1, 42, 9, LINE_X);
    const moves = G().movesLeft;
    G().activateSpecial(9);
    const afterFirst = G().movesLeft;
    expect(G().phase).toBe("resolving");
    // 同一块盘上它还活着（`board` 要到连锁收尾才换成 `resolution.board`），
    // 所以「第二次点击被闸门挡住」这件事只能靠「步数没再动」来验，不能靠格子上那个记号消失来验
    expect(G().board.special[9]).not.toBe(LINE_NONE);
    G().activateSpecial(9);
    expect(G().movesLeft).toBe(afterFirst);
    settle();
    expect(G().movesLeft).toBe(moves - 1);
  });

  it("结算之后（status 不在局中）点它不动", () => {
    plant(1, 42, 9, LINE_X);
    useGame.setState({ status: "won" });
    const moves = G().movesLeft;
    G().activateSpecial(9);
    expect(G().phase).toBe("idle");
    expect(G().movesLeft).toBe(moves);
    useGame.setState({ status: "playing" });
  });

  /**
   * 生成侧的接线（与上面那半「点爆它」是 spec §5.8 的两半）。`maybeSpawnSpecial` 本身在 Task 11 就有
   * 纯函数单测（`test/game/special.test.ts`），这条钉的是**store 真的调了它**、而且喂的是
   * `store.ts:634-637` 那两个参数：第一层 `base.layers[0]` 与 `pendingSwapCell`（被交换**到达**的那一格）。
   * 把那一行删掉（`resolution = base`）全套测试原本不会红 —— 只有这一条会。
   *
   * 盘面是手搓的「补空缺」形：底排 `A A · A`（A=3），把一颗 A 摆在空缺正上方。
   * 这样成线**之前**整块盘没有任何 3 连（下面第一条断言现场验，不靠我说的），
   * 所以随后出现的那条 4 连只能是这一步造出来的 —— 反过来若靠一条本来就存在的线，测的就是 resolve 了。
   */
  it("交换形成 ≥4 的线 → 线爆块落在被交换到达的那一格，并跟着连锁收尾进 board", () => {
    G().startLevel(1, 42);
    const A = 3;
    const idx = (x: number, y: number, z: number): number => x + 4 * (y + 4 * z);
    const grid: number[] = [];
    // 打底：`(x+2y+z) % 4` —— 三轴上相邻格必然不同色（x/z 每步 +1，y 每步 +2 ⇒ 0,2,0,2 交替），
    // 所以这块盘天生没有线，只有下面五处改写造出来的那个坑。
    for (let z = 0; z < 4; z++)
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) grid[idx(x, y, z)] = (x + 2 * y + z) % 4;
    grid[idx(0, 0, 0)] = A;
    grid[idx(1, 0, 0)] = A;
    grid[idx(3, 0, 0)] = A;
    grid[idx(2, 0, 0)] = 1; // 空缺
    grid[idx(2, 1, 0)] = A; // 空缺正上方那颗，等下换下来
    const before = fromGrid({ w: 4, h: 4, d: 4, typeCount: 4 }, grid);
    expect(findMatches(before).length, "手搓盘在交换前就该没有线").toBe(0);
    expect(before.special.every((s) => s === LINE_NONE)).toBe(true);
    useGame.setState({ board: before, shown: before });

    G().attemptSwap(idx(2, 1, 0), idx(2, 0, 0)); // a = 上面那颗，b = 被填进空缺的那格
    expect(G().phase).toBe("swapping");
    expect(G().pendingSwapCell).toBe(idx(2, 0, 0));

    G().tick(LAYER_MS); // swapping(150ms) 一跳就进 resolving，`maybeSpawnSpecial` 就在这一刀
    const res = G().resolution;
    expect(res, "该进 resolving 了").not.toBeNull();
    // 前提：第一层里确实有一条 ≥4 且穿过 b 的线（否则下面的断言是在空转）
    expect(res!.layers[0].lines.some((l) => l.length >= 4 && l.cells.includes(idx(2, 0, 0)))).toBe(true);
    expect(res!.board.special[idx(2, 0, 0)]).toBe(LINE_X); // 轴向 = 那条线的轴（x）
    expect(res!.board.special[idx(2, 1, 0)]).toBe(LINE_NONE); // 是「到达的那格」，不是起点那格
    expect(Array.from(res!.board.special).filter((s) => s !== LINE_NONE), "一次交换只生成一个").toEqual([LINE_X]);

    settle();
    expect(G().phase).toBe("idle");
    expect(G().board.special[idx(2, 0, 0)]).toBe(LINE_X); // `board: res.board` 那一刀把它带进 live 盘
  });
});

describe("isBootPlaceholder（useGameLoop 的空转闸门与 App 的 HUD 闸门共用）", () => {
  it("初始 dims 就是占位盘 —— 两道闸门判的正是它", () => {
    // 用 getInitialState 而不是当前 state：本文件前面的测试早就把全局 store 开过盘了
    expect(isBootPlaceholder(useGame.getInitialState().dims)).toBe(true);
  });

  it("1×1×1 为真；任何一维不是 1 即为假（三个条件是和，不是或）", () => {
    expect(isBootPlaceholder({ w: 1, h: 1, d: 1, typeCount: 4 })).toBe(true);
    expect(isBootPlaceholder({ w: 2, h: 1, d: 1, typeCount: 4 })).toBe(false);
    expect(isBootPlaceholder({ w: 1, h: 2, d: 1, typeCount: 4 })).toBe(false);
    expect(isBootPlaceholder({ w: 1, h: 1, d: 2, typeCount: 4 })).toBe(false);
  });

  it("真实关卡一关都不算占位盘（最小也是 4×4×4，所以判据不会把真盘当成没开局）", () => {
    for (const level of LEVELS) {
      expect(isBootPlaceholder({ w: level.w, h: level.h, d: level.d, typeCount: level.typeCount })).toBe(false);
      expect(level.w).toBeGreaterThanOrEqual(4);
      expect(level.h).toBeGreaterThanOrEqual(4);
      expect(level.d).toBeGreaterThanOrEqual(4);
    }
  });

  it("startLevel 之后闸门开、HUD 该出现（占位判据跟着 dims 走，不需要额外状态位）", () => {
    G().startLevel(1, 42);
    expect(isBootPlaceholder(G().dims)).toBe(false);
    G().startLevel(5, 7);
    expect(isBootPlaceholder(G().dims)).toBe(false);
  });
});
