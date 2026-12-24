/**
 * 无头模拟器（spec §10「无头模拟器（`test/sim.test.ts`）」那一节，Task 21 Step 1）。
 *
 * 它把 `store.ts` 那台 phase 状态机的**顺序**搬进一个纯函数循环，但是**不等动画**：
 * 判死局用 `findAnyMove` → 选步用 `randomValidMove`（在所有合法步里等概率抽一个）→ `applySwap`
 * → `resolveBoard`（含 `maybeSpawnSpecial`）→ 结算目标 → 死局则 `shuffleTypes`。
 * 这是本仓库里唯一能回答「第 6 关到底打不打得过」的手段 ——
 * 其余测试都只验「这一步对不对」，没有一处能验「一整局的分布」。
 *
 * ## 为什么这里**不 import `store.ts`**
 *
 * 看着最省事的写法是直接驱动 store（那台机器本来就是权威），但 `store.ts` 带着两样模拟器碰不得的东西：
 *
 * 1. `lastDeadlockCheck`（`store.ts:238`）是**模块级可变记忆化**，按棋盘引用缓存死局结论。
 *    同一个棋盘对象在两次 `playGame` 里复现时它会跨局漏状态，2000 局的运行就此不可复现。
 * 2. `randomSeed()`（`store.ts:306`）读 `Date.now()` 与 `Math.random()`，`writeProgress()` 落 localStorage。
 *
 * 所以这里复刻的是**顺序**，不是那份实现。每一步都注上 `store.ts` 的行号，改动那边时对照着改；
 * `sim.test.ts` 的「确定性」那一节是这条复刻的合同（同种子 ⇒ 逐字段相同的 `SimResult`）。
 * 顺序上与 store 逐条对齐的三处：赢/输的判据在**整段连锁落定之后**才跑（`store.ts:582-594` 在 idle 分支），
 * 扣步发生在进入 resolving 那一刻（`store.ts:643`），死局检查在赢/输之后（`store.ts:595-610`）。
 *
 * ## 机器人的策略
 *
 * `randomValidMove` = 在**所有**合法步里等概率抽一个（spec §10「机器人用 `findAnyMove` 随机选合法步」）。
 * 它**从不调 `activateSpecial`**：真实玩家会去点线爆块（那是纯收益），机器人不会，所以这里量出来的
 * 通关率是**人类玩家的下界**。改这条策略等于换一把尺子，spec §6 那两条区间（1–3 关 > 60%、第 6 关 < 15%）
 * 认的就是这一把。
 *
 * ## 确定性的唯一来源
 *
 * 整局只吃 `mulberry32(seed)` 一个随机源（`game/rng.ts` 是纯函数）。本文件没有 `Date.now()` /
 * `Math.random()` / 模块级可变状态，唯一的非确定输入是 `seed` 本身。
 */
import { type Board, EMPTY, idx, inBounds, size, unidx } from "../game/board";
import { type Level } from "../game/levels";
import { createBoard } from "../game/create";
import { type Swap, applySwap, findAnyMove, isSwapValid, makeSwap } from "../game/moves";
import { MAX_CHAIN, resolveBoard } from "../game/resolve";
import { type Rng, mulberry32 } from "../game/rng";
import { shuffleTypes } from "../game/shuffle";
import { maybeSpawnSpecial } from "../game/special";
import { emptyTally, progressOf, starsOf, tallyFrom, targetsMet } from "../game/objectives";

/**
 * 拒绝抽样找合法步的重试上限。
 *
 * 为什么不是 `allMoves(b)`（`moves.ts:73`）：那是 882 次（7×7×6）`applySwap` + `findMatches` 的暴力枚举，
 * 一步就要毫秒级，2000 局 × 6 关跑不完。拒绝抽样每次只花一步的成本，期望重试次数是
 * `1/p`（p = 合法步占所有相邻对的比例，典型盘面 5%–20% ⇒ 期望 5–20 次）。
 * 2000 次仍抽不到只在「只剩一条合法步」的濒死盘面上才可能撞上，那时就退回 `findAnyMove` 的
 * **第一个**合法步 —— 仍然是合法步，只是那一步不再是等概率抽的（比 2000 次全抽空的死循环好）。
 */
export const RANDOM_MOVE_MAX_ATTEMPTS = 2000;

/**
 * 一轮循环 = 一次「idle 判据 + （洗牌 或 走一步）」。洗牌不消耗步数（`store.ts:600-607` 那条支路没碰
 * `movesLeft`），所以一轮的上限本就是 `level.moves`；这里给这么多**富余**：真超过 `moves + 富余` 就不是
 * 「这局比较长」而是死循环（= bug），宁可抛错带种子出来，也不要让测试挂到超时都看不出是谁。
 */
export const SIM_STEP_CAP_SLACK = 16;

/** 六向偏移，与 `board.ts:151` `neighbors6` 的六邻一致（顺序不影响均匀性，见 `randomValidMove`）。 */
const OFF6: readonly (readonly [number, number, number])[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/**
 * 在**所有合法步**里等概率抽一个。
 *
 * 均匀性：先按格均匀抽（`rng.int(size)`），再从六个方向里均匀抽一个 ⇒ 每个**无向**相邻对被抽中的概率
 * 都是 `2 / (6·n)`（两个端点各贡献 `1 / (6·n)`），越界与带壳/空格只是被拒（不接受 ≠ 概率不均）。
 * 接受判据就是规则引擎那一条（`makeSwap` 结构合法 + `isSwapValid` 成线），与 `findAnyMove` 用的完全相同，
 * 所以接受后的样本在所有合法步上是均匀的。抽不到就退回 `findAnyMove` 的第一个（见上面的重试上限），
 * 因此返回 `null` 只有一种意思：**这块盘没有合法步**（调用方该走 `shuffleTypes` 那条路）。
 *
 * brief 写的签名是 `randomValidMove(b, rng): Swap`；这里把返回类型放宽成 `Swap | null`，因为
 * 「死局」是模拟器必须能表示的一个状态（返回 `Swap` 就得为它抛错，而抛错会伪装成 bug）。
 */
export function randomValidMove(b: Board, rng: Rng): Swap | null {
  const total = size(b);
  for (let attempt = 0; attempt < RANDOM_MOVE_MAX_ATTEMPTS; attempt++) {
    const a = rng.int(total);
    // `a` 来自 rng.int，一定在界内；unidx 因此不会给出越界坐标
    const [x, y, z] = unidx(b, a);
    const off = OFF6[rng.int(OFF6.length)];
    const nx = x + off[0];
    const ny = y + off[1];
    const nz = z + off[2];
    if (!inBounds(b, nx, ny, nz)) continue; // 出界：这一对根本不是相邻格（含 x 方向绕到下一行那种假相邻）
    const swap = makeSwap(b, a, idx(b, nx, ny, nz));
    if (swap === null) continue; // 带壳 / 空格 / 不是相邻一格
    if (!isSwapValid(b, swap)) continue;
    return swap;
  }
  const fallback = findAnyMove(b);
  return fallback === null ? null : fallback.swap;
}

/** 一次线爆块都不点、只在「有解时随机走一步」的一局结果。 */
export interface SimResult {
  won: boolean;
  /** 0–3；输的局恒为 0（`objectives.starsOf` 那条） */
  stars: number;
  score: number;
  /** 真正消耗掉的步数（线爆块也算一步，但机器人不会去点） */
  movesUsed: number;
  /** 本关总步数，用来判「有没有在 moves 步内结束」 */
  movesTotal: number;
  /** 真的调过 `shuffleTypes` 的次数（与 `deadlocks` 必须相等 —— 那条断言在测试里） */
  shuffles: number;
  /** 观察到 `findAnyMove === null` 的次数（**独立于 `shuffles` 的计数器**，两条相等才是「每次死局都走了洗牌」） */
  deadlocks: number;
  /** 洗牌 50 次仍无解 → `createBoard` 重开整块盘（`shuffle.ts:38` 那条 `regenerated`） */
  regenerations: number;
  /** 单局里最深的一次连锁（层数，不是分数） */
  maxChain: number;
  /** 结束时消除的总格数（调目标数值时看的就是它，spec §6 那列「消除 N 个」） */
  clearedAny: number;
  /** 结束时各宝石类型的消除数（下标 = 类型号）。`clearType` / `clearEach` 那两类目标调的就是它的某几格。 */
  clearedByType: number[];
  /** 结束时各条目标的完成度（0..1，顺序与 `level.targets` 一致）。输的局靠它说「差多少」而不只是「输了」。 */
  progressAtEnd: number[];
  /** 结束时那块盘，测试拿它验「无 EMPTY / 索引在界内」（spec §10 那两条） */
  board: Board;
}

/**
 * 逐事件探针（可选）。测试用它把「每次死局都确实走了洗牌」这条断言变成**独立复算**：
 * 探针里自己再跑一遍 `findAnyMove`，而不是信模拟器递出来的计数器。
 * 探针只读棋盘，改不了任何状态，因此带不带探针结果都一样（`sim.test.ts` 钉这一条）。
 */
export interface SimProbe {
  deadlock(board: Board): void;
  shuffled(board: Board, regenerated: boolean): void;
}

/**
 * 跑一局。`seed` 是唯一的随机源；`level` 直接吃 `levels.ts` 那份（改 `moves` / `targets` / `threeStar`
 * 就是改这里的结果，调平因此只动数据）。
 *
 * 抛错 = 不变量被破坏（连锁超上限 / 死循环 / 越界格号），测试把它当失败，不当「跳过」。
 */
export function playGame(level: Level, seed: number, probe?: SimProbe): SimResult {
  const rng = mulberry32(seed);
  const ctx = `第 ${level.id} 关（种子 ${seed}）`;
  let board = createBoard(level, rng); // 同 store.startLevel：`store.ts:424-425`
  let tally = emptyTally(level.typeCount);
  let movesLeft = level.moves;
  let movesUsed = 0;
  let shuffles = 0;
  let deadlocks = 0;
  let regenerations = 0;
  let maxChain = 0;
  let steps = 0;
  const cap = level.moves + SIM_STEP_CAP_SLACK;

  /** 结算。两个出口（达标 / 步数耗尽）共用一份字段表，免得改一个忘一个。 */
  const finish = (won: boolean): SimResult => ({
    won,
    stars: starsOf(won, movesLeft, level.moves, tally.score, level.threeStar),
    score: tally.score,
    movesUsed,
    movesTotal: level.moves,
    shuffles,
    deadlocks,
    regenerations,
    maxChain,
    clearedAny: tally.clearedAny,
    // 拷一份：tally 是逐层重建的不可变值，但没人保证以后不原地改，模拟器交出去的东西不该被回收改动作废
    clearedByType: [...tally.clearedByType],
    progressAtEnd: level.targets.map((t) => progressOf(t, tally)),
    board,
  });

  for (;;) {
    if (++steps > cap) {
      throw new Error(`${ctx}: ${steps} 轮仍未结算（上限 ${cap}）—— 死循环`);
    }

    // ── idle 分支的三条判据，顺序与 `store.ts:582-610` 逐字对齐：先判赢，再判步数耗尽，最后判死局。
    // 「先赢后输」是有意的：最后一步正好达成目标必须算通关（`store.ts:584` 在 `:590` 之前）。
    if (targetsMet(level.targets, tally)) return finish(true);
    if (movesLeft <= 0) return finish(false);

    if (findAnyMove(board) === null) {
      deadlocks++;
      probe?.deadlock(board);
      // 与 `store.ts:598-606` 同一套：洗出来无解就整块重开（`pendingRegen` 那两支）
      const sh = shuffleTypes(board, rng);
      shuffles++;
      if (sh.regenerated) {
        board = createBoard(level, rng);
        regenerations++;
      } else {
        board = sh.board;
      }
      probe?.shuffled(board, sh.regenerated);
      continue;
    }

    const swap = randomValidMove(board, rng);
    if (swap === null) {
      // 上面 `findAnyMove` 刚说有解，这里却抽不到 → 两条判据漂开了（或随机源坏了一个字节）
      throw new Error(`${ctx}: findAnyMove 说有解，randomValidMove 却抽不到`);
    }
    const trial = applySwap(board, swap);

    // 进入 resolving 那一刻扣步（`store.ts:643`），不是回合结束时补
    movesLeft--;
    movesUsed++;

    // `maybeSpawnSpecial` 吃的是**第一层**与 `pendingSwapCell = b`（`store.ts:634-637` 那一刀），
    // 机器人不点线爆块，但它会留在盘上跟着重力走，所以这一步不能省（省了就与 store 不同一块盘）。
    const base = resolveBoard(trial, rng);
    const resolution = { ...base, board: maybeSpawnSpecial(base.board, base.layers[0], swap.b) };
    if (resolution.layers.length > maxChain) maxChain = resolution.layers.length;
    if (resolution.layers.length > MAX_CHAIN) {
      // resolve 自己会抛（`resolve.ts:71`），这一条是留给「以后有人把那里改成静默截断」的哨兵
      throw new Error(`${ctx}: 连锁 ${resolution.layers.length} 层 > MAX_CHAIN ${MAX_CHAIN}`);
    }
    const total = size(board);
    for (const layer of resolution.layers) {
      for (const c of layer.cleared) {
        if (!(c >= 0 && c < total)) throw new Error(`${ctx}: 消除格 ${c} 越界（体积 ${total}）`);
      }
      // clearedTypes 与 cleared 一一对齐（`resolve.ts:16`），目标计数直接拿它当下标 —— 越界会静默开出空洞
      for (const t of layer.clearedTypes) {
        if (!(t >= 0 && t < level.typeCount)) throw new Error(`${ctx}: 消除出的宝石类型 ${t} 不在 0..${level.typeCount - 1}`);
      }
    }
    // store 是「第 1 层在 swapping 时并入、其后每层在 resolving 里并一次」（`store.ts:639` + `applyLayer`），
    // 逐层与一次并完在算术上同值（`tallyFrom` 就是一层一层的加法），这里逐层写以免看着像抄近路。
    for (const layer of resolution.layers) tally = tallyFrom([layer], tally, level.coef);
    board = resolution.board;
    if (board.types.some((t) => t === EMPTY)) {
      // refill 的不变量（`refill.ts:24` 之后不留 EMPTY）。逐格扫一遍只在**每步一次**，不是每帧。
      throw new Error(`${ctx}: 第 ${movesUsed} 步之后仍有空格`);
    }
  }
}

/** 一关跑 `games` 局（种子 `0..games-1`）的结果，按关卡顺序。 */
export function playLevel(level: Level, games: number): SimResult[] {
  const out: SimResult[] = [];
  for (let seed = 0; seed < games; seed++) out.push(playGame(level, seed));
  return out;
}

/** 一关的汇总（`sim.test.ts` 打印的就是这张表，调平看的是它）。 */
export interface SimSummary {
  levelId: number;
  games: number;
  wins: number;
  /** 通关率，0..1 */
  winRate: number;
  /** winRate 的 95% 置信区间半宽（百分点的小数形式）。样本 50 局时它有 ±7pp，别把 61% 当「调好了」。 */
  winRateMargin: number;
  avgMoves: number;
  avgMaxChain: number;
  avgScore: number;
  /** 分数分布的三个点（p10 / p50 / p90）。调 `threeStar` 看的是 p90：门标定在随机策略的头部才算门。 */
  scoreP10: number;
  scoreP50: number;
  scoreP90: number;
  /** 平均每局消除的总格数（调「消除 N 个」那类目标看它） */
  avgClearedAny: number;
  /** 结束时各条目标的平均完成度（0..1），顺序同 `level.targets`。输得有多远就看它。 */
  avgProgress: number[];
  shuffles: number;
  deadlocks: number;
  regenerations: number;
  /** 有死局的局数 */
  gamesWithShuffle: number;
}

/**
 * 经验分位数（最近秩法）。`p` 取 0..1；空样本给 0。
 * 不用「线性插值分位数」是有意的：这里只拿它看分布形状，最近秩给出的**永远是某一局的真实分数**，
 * 报告里引用它时不会报出一个谁也没打出来的数。
 */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const q = Math.min(1, Math.max(0, Number.isFinite(p) ? p : 0));
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

/** 二项比例的 95% 置信区间半宽（正态近似）。n = 0 给 0（没有样本就没有结论可下）。 */
export function winRateMargin95(winRate: number, n: number): number {
  if (!(n > 0)) return 0;
  return (1.96 * Math.sqrt((winRate * (1 - winRate)) / n));
}

export function summarise(levelId: number, results: readonly SimResult[]): SimSummary {
  const n = results.length;
  let wins = 0;
  let moves = 0;
  let chains = 0;
  let score = 0;
  let shuffles = 0;
  let deadlocks = 0;
  let regenerations = 0;
  let gamesWithShuffle = 0;
  let cleared = 0;
  const scores: number[] = [];
  // 完成度按目标下标累加。条数取样本里最长的那份（同一关的每一局 targets 都同长，取最大只是防越界样本）
  let targetCount = 0;
  for (const r of results) targetCount = Math.max(targetCount, r.progressAtEnd.length);
  const progress: number[] = new Array(targetCount).fill(0);
  for (const r of results) {
    if (r.won) wins++;
    moves += r.movesUsed;
    chains += r.maxChain;
    score += r.score;
    cleared += r.clearedAny;
    scores.push(r.score);
    shuffles += r.shuffles;
    deadlocks += r.deadlocks;
    regenerations += r.regenerations;
    if (r.shuffles > 0) gamesWithShuffle++;
    for (let i = 0; i < r.progressAtEnd.length; i++) progress[i] += r.progressAtEnd[i];
  }
  const winRate = n > 0 ? wins / n : 0;
  return {
    levelId,
    games: n,
    wins,
    winRate,
    winRateMargin: winRateMargin95(winRate, n),
    avgMoves: n > 0 ? moves / n : 0,
    avgMaxChain: n > 0 ? chains / n : 0,
    avgScore: n > 0 ? score / n : 0,
    scoreP10: percentile(scores, 0.1),
    scoreP50: percentile(scores, 0.5),
    scoreP90: percentile(scores, 0.9),
    avgClearedAny: n > 0 ? cleared / n : 0,
    avgProgress: progress.map((v) => (n > 0 ? v / n : 0)),
    shuffles,
    deadlocks,
    regenerations,
    gamesWithShuffle,
  };
}
