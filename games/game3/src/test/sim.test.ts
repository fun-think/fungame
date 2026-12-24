/**
 * 无头模拟压测（spec §10「无头模拟器」那一节，Task 21 Step 2–4）。
 *
 * 这是全套测试里唯一**跑一整局**的一份：其余 470 多条验的都是「这一步对不对」，
 * 只有它能回答「第 6 关随机走 30 步到底赢几次」以及「有没有哪块盘会走到第 40 连锁卡死」。
 * spec §10 那句话说它是「防止『玩到第 40 步偶发卡死』的唯一有效手段」，所以这份的价值在**局数**上，
 * 局数由 `CUBEFALL_SIM` 决定：默认每关 50 局（6 关共 300 局，`npm test` 里只占一两秒），
 * 调平与最终判定用 `CUBEFALL_SIM=2000 npx vitest run src/test/sim.test.ts`（每关 2000 局）。
 *
 * 一句话的统计纪律（Task 21 的裁定 4）：**50 局的样本在 60% / 15% 这两条线附近的 95% 置信半宽就有约 7pp**，
 * 所以打印的每一行都带 `±pp`。默认这一档只用来确认「没跑歪」，真正的调平结论只在 2000 局那一档下
 * （`summarise` 把半宽一起交出来，藏不住）。
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { EMPTY, size } from "../game/board";
import { type Level, LEVELS } from "../game/levels";
import { createBoard } from "../game/create";
import { MAX_CHAIN } from "../game/resolve";
import { allMoves, findAnyMove, isSwapValid } from "../game/moves";
import { mulberry32 } from "../game/rng";
import {
  percentile,
  playGame,
  playLevel,
  randomValidMove,
  summarise,
  type SimProbe,
  type SimResult,
  type SimSummary,
} from "./sim";
import { deadlockBoardFixture } from "./state/fixtures";

/** 默认每关 50 局（brief Step 2）；`CUBEFALL_SIM` 覆盖它，Step 4 的调平跑 2000。 */
const DEFAULT_GAMES = 50;

function gamesFromEnv(): number {
  const raw = process.env.CUBEFALL_SIM;
  if (raw === undefined || raw === "") return DEFAULT_GAMES;
  const n = Number(raw);
  // 只认正整数：`CUBEFALL_SIM=abc` 若被当成 0 局，下面那堆断言会全部空转通过（空套件不算通过）
  if (!Number.isInteger(n) || n <= 0) throw new Error(`CUBEFALL_SIM 必须是正整数，收到 "${raw}"`);
  return n;
}

const GAMES = gamesFromEnv();
/**
 * 每关一局的预算（毫秒）。50 局那一档给慢机器留足余量，2000 局那一档按局数线性放大。
 * 这一条**不是**「一局必须在多久内跑完」的验收（那是 `sim.ts` 里步数上限那道闸的活），
 * 它只保证一次死循环会报成「这条用例超时」，而不是把整个 vitest 进程挂住查都查不到。
 */
const BUDGET_MS = Math.max(30_000, GAMES * 250);

/** spec §6 的调平区间：第 1–3 关随机策略通关率 > 60%，第 6 关 < 15%。第 4、5 关 spec 没给数，只打印。 */
const BANDS: Readonly<Record<number, { min?: number; max?: number }>> = {
  1: { min: 0.6 },
  2: { min: 0.6 },
  3: { min: 0.6 },
  6: { max: 0.15 },
};

/**
 * 一颗专做「洗牌分支」的小关卡（`levels.ts` 里没有它，也不进关卡表）。
 * 目的只有一个：**正面**走一遍「死局 → shuffleTypes → 又有解」那条路。随机策略在真关卡上不一定
 * 每 50 局都能撞上死局，真撞不上的话「死局计数 == 洗牌计数」那条断言就成了 0 == 0 的空转。
 *
 * 参数是照着「一定走得出死局」挑的，不是随手填的：
 * - `typeCount: 6` 而体积只有 18 格 ⇒ 成线本来就稀，消两步就没步可走了（宝石种类一多，
 *   18 格里凑不出第 4 条线）；先前用 2 种宝石试，30 局一次死局都没撞上 —— 那正是这条用例存在的理由，
 *   它自己先被自己的前提红了一次。
 * - 目标是一个不可能达成的分数 ⇒ 每局都把 10 步走完，把洗牌机会用满。
 */
const SHUFFLE_PROBE_LEVEL: Level = {
  id: 99,
  name: "洗牌分支自测",
  w: 3,
  h: 3,
  d: 2,
  typeCount: 6,
  moves: 10,
  coef: 1,
  threeStar: Number.MAX_SAFE_INTEGER,
  targets: [{ kind: "score", n: Number.MAX_SAFE_INTEGER }],
  lesson: "",
};

interface Run {
  level: Level;
  results: SimResult[];
  summary: SimSummary;
}

let runs: Run[] = [];

beforeAll(() => {
  runs = LEVELS.map((level) => {
    const results = playLevel(level, GAMES);
    return { level, results, summary: summarise(level.id, results) };
  });
}, BUDGET_MS);

const pct = (v: number): string => (v * 100).toFixed(1);

/** 这一关「消除某色 N 个」那类目标里的 N（只给打印用；没有这类目标就给 `-`）。 */
const targetN = (level: Level): string => {
  for (const t of level.targets) if (t.kind === "clearType" || t.kind === "clearEach") return String(t.n);
  return "-";
};

describe("无头模拟器：每关的统计", () => {
  it(
    "打印每关的通关率 / 平均步数 / 平均最大连锁 / 洗牌次数（调平看这张表）",
    () => {
      console.log(`\n[CUBEFALL_SIM] 每关 ${GAMES} 局，种子 0..${GAMES - 1}`);
      for (const { level, summary: s } of runs) {
        console.log(
          `#${s.levelId} ${level.name} ${level.w}×${level.h}×${level.d}/${level.typeCount}色 ${level.moves}步` +
            ` | 通关 ${pct(s.winRate)}% ±${pct(s.winRateMargin)}pp (n=${s.games})` +
            ` | 用步 ${s.avgMoves.toFixed(1)}/${level.moves}` +
            ` | 连锁 ${s.avgMaxChain.toFixed(2)}` +
            ` | 消除 ${s.avgClearedAny.toFixed(1)}格` +
            ` | 分 p10/p50/p90 ${s.scoreP10}/${s.scoreP50}/${s.scoreP90}` +
            ` | 完成度 ${s.avgProgress.map(pct).join("/")}%` +
            ` | 洗牌/死局/重开 ${s.shuffles}/${s.deadlocks}/${s.regenerations}`,
        );
      }
      // 表打印出来就得有人看：局数为 0 时那六行全是 n=0，整份文件会「全绿但什么都没跑」
      expect(GAMES).toBeGreaterThan(0);
      expect(runs.every((r) => r.results.length === GAMES)).toBe(true);
      expect(runs.reduce((a, r) => a + r.results.length, 0)).toBe(GAMES * LEVELS.length);
    },
    BUDGET_MS,
  );

  // 逐格 / 逐局的检查**每关只开口一次**（把第一处违规攒进 `bad`，末尾一句 `expect(bad).toEqual([])`）。
  // 为什么不写成 `for … expect(...)`：2000 局那一档有 12000 局 × 294 格 ≈ 350 万次 `expect`，
  // 那份开销既买不到任何判据，也会把这一档活活拖成几分钟。报出来的字符串里带着关卡、种子与格号，
  // 与逐格 expect 给的信息一样，只是攒着一起说。
  it(
    "每局都在关卡步数内结束（无死循环、无「步数为负还在走」）",
    () => {
      const bad: string[] = [];
      for (const { level, results } of runs) {
        for (const [seed, r] of results.entries()) {
          // 死局洗牌不消耗步数（`store.ts:600-607` 那条支路没碰 movesLeft），所以上限就是关卡步数
          if (r.movesTotal !== level.moves || r.movesUsed > level.moves) {
            bad.push(`第 ${level.id} 关种子 ${seed}：用了 ${r.movesUsed} 步 / 声称总量 ${r.movesTotal}（关卡 ${level.moves} 步）`);
            break;
          }
          // 只有「步数耗尽且没达标」才会输，那必然把步数走完；达标即赢，可以提前收尾
          if (!r.won && r.movesUsed !== level.moves) {
            bad.push(`第 ${level.id} 关种子 ${seed}：输的局只走了 ${r.movesUsed}/${level.moves} 步`);
            break;
          }
        }
      }
      expect(bad, `${bad.length} 关的步数不收敛：\n${bad.join("\n")}`).toEqual([]);
    },
    BUDGET_MS,
  );

  it(
    "结束时棋盘无 EMPTY、索引与类型全在界内、最深连锁不超过 MAX_CHAIN",
    () => {
      const bad: string[] = [];
      for (const { level, results } of runs) {
        let issue: string | null = null;
        for (const [seed, r] of results.entries()) {
          const where = `第 ${level.id} 关种子 ${seed}`;
          const b = r.board;
          const total = size(b);
          // 连锁上限（`resolve.ts:8`）。读的是**测到的**深度，不是「resolve 没抛」那种同义反复。
          if (!(r.maxChain >= 1 && r.maxChain <= MAX_CHAIN)) {
            issue = `${where} 最大连锁 ${r.maxChain}（上限 ${MAX_CHAIN}）`;
            break;
          }
          if (total !== level.w * level.h * level.d || b.types.length !== total || b.shell.length !== total || b.special.length !== total) {
            issue = `${where} 棋盘尺寸不对：${total} / ${level.w}×${level.h}×${level.d}`;
            break;
          }
          for (let i = 0; i < total; i++) {
            // spec §10：「每局结束时棋盘无 EMPTY 残留」「索引永不越界」
            const t = b.types[i];
            if (t === EMPTY || t < 0 || t >= level.typeCount) {
              issue = `${where} 第 ${i} 格的类型是 ${t}（合法 0..${level.typeCount - 1}，EMPTY=${EMPTY}）`;
              break;
            }
            if (b.shell[i] > 1) {
              issue = `${where} 第 ${i} 格的壳值是 ${b.shell[i]}`;
              break;
            }
            // special 只有 0/1/2/3 四个合法值（`board.ts:7-10`）：洗牌与重力都只是搬运它
            if (b.special[i] > 3) {
              issue = `${where} 第 ${i} 格的 special 值是 ${b.special[i]}`;
              break;
            }
          }
          if (issue !== null) break;
        }
        if (issue !== null) bad.push(issue);
      }
      expect(bad, `${bad.length} 处棋盘不变量被破坏：\n${bad.join("\n")}`).toEqual([]);
    },
    BUDGET_MS,
  );

  it(
    "每次 findAnyMove === null 的时刻都确实走了 shuffleTypes（两个独立计数器 + 探针复算 + 正面带探针走一遍）",
    () => {
      // (1) 同局内两个计数器：`deadlocks` 在观察到死局那一刻 +1，`shuffles` 在真的调了 shuffleTypes 那一刻 +1。
      //     它们写在两处，漂开就红（比如以后有人在死局分支里加了条早退）。
      const drift: string[] = [];
      for (const { level, results } of runs) {
        for (const [seed, r] of results.entries()) {
          if (r.shuffles !== r.deadlocks || r.regenerations > r.shuffles) {
            drift.push(`第 ${level.id} 关种子 ${seed}：死局 ${r.deadlocks} / 洗牌 ${r.shuffles} / 重开 ${r.regenerations}`);
            break; // 每关报一处就够定位了，不必把 2000 行刷满
          }
        }
      }
      expect(drift, `${drift.length} 关的死局数与洗牌数漂开：\n${drift.join("\n")}`).toEqual([]);

      // (2) 探针复算：不信计数器 —— 探针里**自己再跑一遍 findAnyMove**，验「报出来的那块盘确实是死局」，
      //     以及「洗过之后那块盘一定有解（或整块重开过）」。样本封顶是为了让 2000 局那一档不因此翻倍：
      //     探针验的是「分支逻辑对不对」，那是与局数无关的定性判据，12 局与 60 局说的是一样的话。
      //     **计数器与探针必须同生共死、而且每局一对**：计数器若写在 seed 循环之外就会跨局累加，
      //     比的却是单局的 `r.deadlocks` —— 撞上一次真死局之后就永久错配，报成假的「漂移」。
      const probeSeeds = Math.min(GAMES, GAMES > DEFAULT_GAMES ? 60 : 12);
      const probeDrift: string[] = [];

      /** 带探针跑一局：探针自己数到的次数要和模拟器自报的计数器**在同一局里**对得上。 */
      const probeRun = (level: Level, seed: number): { probeDeadlocks: number; probeShuffles: number; r: SimResult } => {
        let reportedDeadlocks = 0;
        let reportedShuffles = 0;
        const probe: SimProbe = {
          deadlock: (board) => {
            reportedDeadlocks++;
            if (findAnyMove(board) !== null) probeDrift.push(`第 ${level.id} 关种子 ${seed}：探针报的死局盘其实有解`);
          },
          shuffled: (board, regenerated) => {
            reportedShuffles++;
            // 洗过之后必须有解（`shuffle.ts:35`），或整块重开（`createBoard` 保证有解，`create.ts:32`）
            if (!regenerated && findAnyMove(board) === null) {
              probeDrift.push(`第 ${level.id} 关种子 ${seed}：洗完牌仍然没有合法步`);
            }
          },
        };
        const r = playGame(level, seed, probe);
        if (reportedDeadlocks !== r.deadlocks || reportedShuffles !== r.shuffles) {
          probeDrift.push(
            `第 ${level.id} 关种子 ${seed}：探针 ${reportedDeadlocks}/${reportedShuffles}` +
              ` vs 计数器 ${r.deadlocks}/${r.shuffles}`,
          );
        }
        return { probeDeadlocks: reportedDeadlocks, probeShuffles: reportedShuffles, r };
      };

      for (const level of LEVELS) {
        const before = probeDrift.length;
        for (let seed = 0; seed < probeSeeds; seed++) {
          probeRun(level, seed);
          if (probeDrift.length > before) break; // 每关报一处就够定位了，不必把 2000 行刷满
        }
      }
      expect(probeDrift, `探针复算与模拟器不一致：\n${probeDrift.join("\n")}`).toEqual([]);

      // (3) 正面证据：真关卡那六圈很可能一次死局都不撞上（`CUBEFALL_SIM=2000` 那张表六关的
      //     「洗牌 / 死局 / 重开」全是 0 / 0 / 0），那样 (1)(2) 就全是 0 == 0 的空转。所以专造死局的小盘
      //     这一圈**也带着探针**跑：既对计数器，也让探针里那两次 `findAnyMove` 复算真的执行过 ——
      //     最后两条数量下限就是防这个的（探针接不上线时整段独立复算会静默空转）。
      let shuffledSomewhere = 0;
      let probeDeadlocks = 0;
      let probeShuffles = 0;
      const beforeProbeLevel = probeDrift.length;
      for (let seed = 0; seed < 30; seed++) {
        const one = probeRun(SHUFFLE_PROBE_LEVEL, seed);
        shuffledSomewhere += one.r.shuffles;
        probeDeadlocks += one.probeDeadlocks;
        probeShuffles += one.probeShuffles;
        if (probeDrift.length > beforeProbeLevel) break; // 同上：报一处就够
      }
      const probeLevelDrift = probeDrift.slice(beforeProbeLevel);
      expect(probeLevelDrift, `洗牌分支的计数器 / 探针复算漂开：\n${probeLevelDrift.join("\n")}`).toEqual([]);
      expect(shuffledSomewhere, "整份模拟里一次死局都没碰上 → 洗牌分支等于没被测过").toBeGreaterThan(0);
      // 这两条是「探针真的在线上」的机检：`SimProbe` 那两个回调只要有一个不再被调用，上面那些复算就是假绿
      expect(probeDeadlocks, "探针的 deadlock 回调一次都没响 → 死局盘的独立复算根本没跑").toBeGreaterThan(0);
      expect(probeShuffles, "探针的 shuffled 回调一次都没响 → 洗牌后的独立复算根本没跑").toBeGreaterThan(0);
    },
    BUDGET_MS,
  );

  it(
    "随机策略通关率落在 spec §6 的调平区间里（1–3 关 > 60%，第 6 关 < 15%）",
    () => {
      for (const { level, summary: s } of runs) {
        const band = BANDS[level.id];
        if (band === undefined) continue; // 第 4、5 关 spec 没给区间，只打印不判
        const sample = `${pct(s.winRate)}% ±${pct(s.winRateMargin)}pp（n=${s.games}）`;
        if (band.min !== undefined) {
          expect(s.winRate, `第 ${level.id} 关 ${sample} 应 > ${pct(band.min)}%`).toBeGreaterThan(band.min);
        }
        if (band.max !== undefined) {
          expect(s.winRate, `第 ${level.id} 关 ${sample} 应 < ${pct(band.max)}%`).toBeLessThan(band.max);
        }
      }
    },
    BUDGET_MS,
  );
});

describe("满预算分布（调平用的那把尺子）", () => {
  /**
   * 把每一关的目标换成一个**永远达不成**的分数，同一关就必然把步数走完 —— 于是量到的是
   * 「随机策略在 N 步里到底能消多少」，而不是「达标那会儿消了多少」（真关卡的局一达标就停，
   * 第 1 关平均只走 3.5 步，拿它调目标等于拿刹车后的里程调限速）。
   * spec §6 那句「步数与门标是初值，依 2000 局模拟器的通关率分布调平」用的就是这张表。
   */
  const fullBudget = (level: Level): Level => ({
    ...level,
    targets: [{ kind: "score", n: Number.MAX_SAFE_INTEGER }],
  });

  /** 探针局数封顶 200：p90 要的是分布形状，200 局够看了，2000 局那一档不必把成本再翻一倍。 */
  const PROBE_GAMES = Math.min(GAMES, GAMES > DEFAULT_GAMES ? 200 : 20);

  /**
   * 这张表只在调平那一档跑（`CUBEFALL_SIM` 显式给了局数时）。理由就一条成本账：满预算的局一定把步数走完，
   * 是最贵的那种局（第 6 关 30 步 ≈ 每局 25ms），默认那一档再叠六关进去会把「跑 300 局」的预算顶到十几秒。
   * 调平时的那一档（Step 4）它一定跑，`levels.ts` 里每个数都是从这里抄的。
   */
  const probeIt = GAMES > DEFAULT_GAMES ? it : it.skip;

  probeIt(
    "打印满预算下的消除量 / 各宝石类型分布（调 targets 与 threeStar 看这张表）",
    () => {
      console.log(`\n[CUBEFALL_SIM] 满预算探针：每关 ${PROBE_GAMES} 局（目标设为不可达，一定走满步数）`);
      for (const level of LEVELS) {
        const results: SimResult[] = [];
        for (let seed = 0; seed < PROBE_GAMES; seed++) results.push(playGame(fullBudget(level), seed));
        // 探针自己的有效性：目标不可达 ⇒ 每局都必须把步数走满，否则下面这些数就不是「满预算」
        const short = results.find((r) => r.movesUsed !== level.moves);
        expect(short, `第 ${level.id} 关有一局只走了 ${short?.movesUsed} 步，探针没走满预算`).toBeUndefined();
        const cleared = results.map((r) => r.clearedAny);
        const at = (vals: readonly number[], q: number): number => percentile(vals, q);
        // 这一关的目标点名要哪几种宝石（`clearType` / `clearEach`）；`clearEach` 判的是**最少数到的那一种**，
        // 所以真正决定通关率的是下面那条 `min(#x #y #z)`，不是任何一种的边际分布。
        const wanted = level.targets.flatMap((t) =>
          t.kind === "clearType" ? [t.type] : t.kind === "clearEach" ? [...t.types] : [],
        );
        const mins = results.map((r) => Math.min(...wanted.map((t) => r.clearedByType[t] ?? 0)));
        console.log(
          `#${level.id} ${level.name} 满 ${level.moves} 步` +
            ` | 消除格 p10/p50/p90 ${at(cleared, 0.1)}/${at(cleared, 0.5)}/${at(cleared, 0.9)}` +
            (wanted.length > 0
              ? ` | 目标色 min p10/p50/p90 ${at(mins, 0.1)}/${at(mins, 0.5)}/${at(mins, 0.9)}（要凑的颜色 ${wanted.join("/")}` +
                ` 当前 n=${targetN(level)}）`
              : "") +
            ` | 每色 p50 ${Array.from({ length: level.typeCount }, (_, t) => at(results.map((r) => r.clearedByType[t] ?? 0), 0.5)).join("/")}`,
        );
      }
    },
    BUDGET_MS,
  );

  it(
    "三星门标高于随机策略的中位得分（spec §6：门标是初值，依模拟器分布调平）",
    () => {
      // 门标若低于随机策略的中位得分，那么「三星」就不是门 —— 随机走都能拿满星，梯度就没了。
      // 比的是**全体局**（含输的）的分数：输的局一定走满步数，那才是「这一关一局能打多少分」的稳分布；
      // 只挑赢的局会在第 6 关那种低通关率上拿到一个偏小的样本。
      const low: string[] = [];
      for (const { level, results } of runs) {
        const scores = results.map((r) => r.score);
        const median = percentile(scores, 0.5);
        const p90 = percentile(scores, 0.9);
        if (level.threeStar <= median) {
          low.push(`第 ${level.id} 关门标 ${level.threeStar} ≤ 随机策略中位得分 ${median}（p90 ${p90}，n=${scores.length}）`);
        }
      }
      expect(low, `三星门标定得形同虚设：\n${low.join("\n")}`).toEqual([]);
    },
    BUDGET_MS,
  );
});

describe("模拟器自身的可信度", () => {
  it("同一颗种子跑两遍，逐字段完全相同（没有 Date.now / Math.random / 模块级可变状态）", () => {
    for (const level of LEVELS) {
      for (const seed of [0, 7, 1234]) {
        const a = playGame(level, seed);
        const b = playGame(level, seed);
        expect(b, `第 ${level.id} 关种子 ${seed}`).toEqual(a);
      }
    }
  });

  it("换一个种子就是另一局（同种子同结果不是「整局其实没随机」巧合出来的）", () => {
    // 只要有一关在 0 / 1 两颗种子上给出不同分数或不同步数，就证明随机源真的进了循环
    const differs = LEVELS.some((level) => {
      const a = playGame(level, 0);
      const b = playGame(level, 1);
      return a.score !== b.score || a.movesUsed !== b.movesUsed || a.maxChain !== b.maxChain;
    });
    expect(differs).toBe(true);
  });

  /**
   * 确定性的**静态**那一半（Task 21 裁定 2：这条是整份模拟器的承重墙）。
   * 上面那条「同种子跑两遍」只在运行时抓漂移，抓不到「哪天有人顺手在 `randomValidMove` 里加了个
   * `Math.random()` 兜底」—— 那种代码要到某次 2000 局给出两个不同结论才会暴露，而那时候已经查不动了。
   * 所以这里直接读源码钉死（node 环境下读文件是现成的，先例见 `src/test/wiring.test.ts`）。
   *
   * 判的是**剥掉注释之后**的代码：本文件的注释里大量引用 `Date.now()` / `store.ts:238` 这些名字（正是在
   * 说明为什么不能用），拿原文比会立刻假红。注释剥离是最朴素的正则（`/* … *\/` 与行尾 `// …`），
   * 对这份没有字符串字面量含 `//` 的文件够用。
   */
  it("sim.ts 里没有任何非确定输入：不 import store、不用 Math.random / Date.now、没有模块级可变状态", () => {
    const raw = readFileSync(new URL("./sim.ts", import.meta.url), "utf8");
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    for (const banned of ["Math.random", "Date.now", "performance.now", "new Date(", "localStorage"]) {
      expect(code, `sim.ts 的代码里出现了 ${banned} —— 同种子就跑不出同一个结果了`).not.toContain(banned);
    }
    // store 带两样模拟器碰不得的东西：`lastDeadlockCheck`（按棋盘引用的死局记忆化）与落盘
    expect(code, "sim.ts 不许 import state/（那里面有模块级记忆化与 localStorage）").not.toMatch(/from "\.\.\/state\//);
    // 模块级可变状态：顶层 `let` / `var` 一出现就是跨局漏状态的现成渠道（`const` 的表与函数声明不算）
    expect(code, "sim.ts 有模块级 let/var（跨局漏状态）").not.toMatch(/^(let|var)\s/m);
  });

  it("带探针与不带探针结果一致（探针只读，不参与任何判据）", () => {
    const probe: SimProbe = { deadlock: () => {}, shuffled: () => {} };
    for (const level of LEVELS) {
      expect(playGame(level, 11, probe)).toEqual(playGame(level, 11));
    }
  });

  it("randomValidMove 给出的每一步都真是合法步，而且 40 次不是同一个；死局盘给 null", () => {
    const rng = mulberry32(20261115);
    for (const level of LEVELS) {
      const board = createBoard(level, rng);
      const seen = new Set<string>();
      for (let i = 0; i < 40; i++) {
        const s = randomValidMove(board, rng);
        expect(s, `第 ${level.id} 关开局盘有解，不该抽不到`).not.toBeNull();
        expect(isSwapValid(board, s), `第 ${level.id} 关抽到非法步`).toBe(true);
        seen.add(`${s!.a}-${s!.b}`);
      }
      // 「随机」二字也要有证据：40 次只抽出一个固定格 = 实现退化回 findAnyMove（那正是它要顶替的东西）
      expect(seen.size, `第 ${level.id} 关 40 次抽样只落在 ${seen.size} 个地方`).toBeGreaterThan(1);
    }
    expect(randomValidMove(deadlockBoardFixture(), mulberry32(3))).toBeNull();
  });

  it("留着的线爆块不参与成线：special 数组不改变合法步集合", () => {
    // 模拟器从头到尾不点线爆块，这条钉住这么做的正当性：`findMatches` 只看 types/shell，
    // 所以 `maybeSpawnSpecial` 写进 special[] 的那个记号既不多给一步、也不少给一步。
    const level = LEVELS[5];
    const board = createBoard(level, mulberry32(5));
    const withSpecial = createBoard(level, mulberry32(5)); // 同种子 ⇒ 同一块盘
    expect([...withSpecial.types]).toEqual([...board.types]);
    withSpecial.special[0] = 1; // LINE_X
    expect(allMoves(withSpecial)).toEqual(allMoves(board));
  });
});
