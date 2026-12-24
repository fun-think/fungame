import { describe, it, expect, beforeEach } from "vitest";
import { SAVE_KEY, DEFAULT_SAVE, STARS_MAX, type StorageLike } from "../../state/save";
import { LEVELS, levelById } from "../../game/levels";
import { useGame } from "../../state/store";
import { create as createEmpty } from "../../game/board";

const G = () => useGame.getState();

/**
 * 存档**接线**的测试（`save.ts` 自己的净化在 `save.test.ts`，这里只管 store 怎么用它）。
 *
 * 装一个假的 `globalThis.localStorage` 是本文件的全部机关：`save.ts` 只在函数调用时经 `globalThis`
 * 取存储（模块顶层一个字节都不碰，这是硬约束），所以什么时候装都来得及 —— 但每件事一条自己的假存储，
 * 免得「上一件事写脏的内存替身」串到下一件事里。
 *
 * 「刷新一次」= `reloadForTest()`：把 dims 摆回那块 1×1×1 的占位盘再引导（`bootFromSave` 里面那道
 * `isBootPlaceholder` 守卫判的就是它；真实刷新会重新求值整个模块图，占位盘自然回来）。
 */
function installStore(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const st: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
  Object.defineProperty(globalThis, "localStorage", { value: st, configurable: true, writable: true });
  return {
    raw: () => map.get(SAVE_KEY) ?? null,
    parsed: () => JSON.parse(map.get(SAVE_KEY) ?? "null"),
  };
}

const EMPTY = createEmpty({ w: 1, h: 1, d: 1, typeCount: 1 });

/**
 * 复现一次刷新：把棋盘摆回那块 1×1×1 的占位盘，再引导。
 *
 * `bootFromSave()` 里唯一那道守卫判的就是 `isBootPlaceholder(dims)`（`store.ts`）：占位盘才引导，
 * 盘面活着就整条早退。真实刷新会重新求值整个模块图、占位盘自然回来，而测试文件里模块只加载一次，
 * 所以这一步必须手动摆 —— `board` / `shown` 跟着 dims 一起摆，免得留下「dims 是 1×1×1、board 还是
 * 上一关」这种运行中不可能出现的状态（`useGameLoop` 的闸门看的是 dims）。
 */
function reloadForTest(): void {
  useGame.setState({ dims: { w: 1, h: 1, d: 1, typeCount: 1 }, board: EMPTY, shown: EMPTY });
  useGame.getState().bootFromSave();
}

/** 把局面直接推到「目标达成 / 步数用完」，再让 tick 走一步结算（同 store.test.ts 的推法）。 */
/** 三星那一档的通关现场。分数**跟着门标走**：`threeStar` 是 Task 21 的调平对象，写死一个 7000 会在下次调平时红得没头没脑。 */
function settleWin() {
  G().startLevel(1, 42);
  useGame.setState({
    tally: { clearedByType: [9, 9, 9, 9], clearedAny: 25, brokenShells: 0, score: LEVELS[0].threeStar },
    movesLeft: 10,
  });
  G().tick(1);
}

beforeEach(() => {
  // 上一件事的假存储留着会让「没有存档」那种场景测不出来
  delete (globalThis as { localStorage?: StorageLike }).localStorage;
});

describe("bootFromSave：开局从存档恢复", () => {
  it("三项设置 + 解锁到的那一关一起恢复回来", () => {
    installStore({
      [SAVE_KEY]: JSON.stringify({
        unlocked: 3,
        stars: { 1: 3, 2: 2 },
        best: { 1: 12345 },
        settings: { spread: 1.8, tapMode: true, bloom: false },
      }),
    });
    reloadForTest();
    const s = G();
    expect(s.spread).toBe(1.8);
    expect(s.targetSpread).toBe(1.8); // 两个必须一起，否则滑杆与画面从第一帧就对不上
    expect(s.tapMode).toBe(true);
    expect(s.bloomPref).toBe(false);
    expect(s.bloomOn).toBe(false);
    expect(s.unlocked).toBe(3);
    // 开的是已解锁的最高那一关，而不是写死的第 1 关
    expect(s.levelId).toBe(3);
    expect(s.dims).toEqual({ w: 5, h: 5, d: 5, typeCount: 5 });
    expect(s.status).toBe("playing");
    // 棋盘本身不进存档：同一关从头开始，步数与分数是满的 / 零
    expect(s.movesLeft).toBe(levelById(3).moves);
    expect(s.score).toBe(0);
  });

  // 层间距的两个默认值不是一回事：`DEFAULT_SAVE.settings.spread` = 夹紧上界 2.2 是**净化器的兜底值**
  // （brief 的测试字面量钉死），store 的初始 1.35 才是新玩家的第一眼。区分靠「键在不在」。
  it("存储里根本没有这个键 → 滑杆留在原地（新玩家那一档 1.35），不是净化器的兜底 2.2", () => {
    installStore();
    useGame.setState({ spread: 1.35, targetSpread: 1.35 }); // 摆回新玩家的初始档（本文件前面的用例改过它）
    reloadForTest();
    const s = G();
    expect(s.levelId).toBe(1);
    expect(s.unlocked).toBe(1);
    expect(s.dims.w).toBe(4);
    expect(s.spread).toBe(1.35);
    expect(s.targetSpread).toBe(s.spread);
    expect(s.tapMode).toBe(false);
    expect(s.bloomOn).toBe(true);
  });

  it("键在、但 spread 读不出值 → 净化器兜底 2.2（跟「没存过」是两条路）", () => {
    installStore({ [SAVE_KEY]: JSON.stringify({ unlocked: 1, settings: { spread: "wide" } }) });
    useGame.setState({ spread: 1.35 });
    reloadForTest();
    expect(G().spread).toBe(DEFAULT_SAVE.settings.spread); // 2.2
    expect(G().spread).not.toBe(1.35);
  });

  it("垃圾存档也照样开局（不抛、不白屏），滑杆同样走净化器兜底那一档", () => {
    installStore({ [SAVE_KEY]: '{"unlocked":' });
    useGame.setState({ spread: 1.35 });
    expect(() => reloadForTest()).not.toThrow();
    expect(G().levelId).toBe(1);
    expect(G().status).toBe("playing");
    expect(G().movesLeft).toBe(levelById(1).moves);
    expect(G().spread).toBe(DEFAULT_SAVE.settings.spread);
  });

  it("localStorage 读起来就抛（隐私模式）→ 引导照样完成", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("SecurityError");
        },
      } satisfies StorageLike,
    });
    expect(() => reloadForTest()).not.toThrow();
    expect(G().levelId).toBe(1);
    expect(G().bloomOn).toBe(true);
  });

  // 守卫在 action 内部（合同见 store.ts 接口那条）：占位盘才引导，盘面活着就一个字段都不改。
  // 下半条正是 StrictMode 双跑（`App` 的 useLayoutEffect 会连跑两次）要的行为 —— 引导再跑一次也不许动玩家。
  // 注：错误卡上的「刷新重试」是整页 reload，不是重挂，所以那边根本不经过这条早退。
  it("守卫：占位盘上完整引导，盘面活着时整条早退", () => {
    installStore({ [SAVE_KEY]: JSON.stringify({ unlocked: 4, settings: { spread: 1.2 } }) });
    reloadForTest();
    expect(G().levelId).toBe(4);
    expect(G().spread).toBe(1.2);

    G().setSpread(2.0); // 本轮改的（滑杆不落盘，见 setSpread 那条）
    G().startLevel(1, 42); // 回去打第 1 关，并且已经打了几步
    useGame.setState({ movesLeft: 3 });

    G().bootFromSave(); // 盘面活着 → 整条早退
    expect(G().spread).toBe(2.0); // 本轮设置没被打回存档值
    expect(G().levelId).toBe(1); // 棋盘没被重开
    expect(G().movesLeft).toBe(3);
  });

  it("越界的 unlocked 被夹紧后才拿去开局（levelById 拿不到第 99 关会抛）", () => {
    installStore({ [SAVE_KEY]: JSON.stringify({ unlocked: 99 }) });
    reloadForTest();
    expect(G().unlocked).toBe(LEVELS.length);
    expect(G().levelId).toBe(LEVELS.length);
    expect(G().dims).toEqual({ w: 7, h: 7, d: 6, typeCount: 6 });
  });
});

describe("结算落盘", () => {
  // 这一条以前写的是 `toEqual({ ...DEFAULT_SAVE, unlocked: 2, … })` —— 那份 `DEFAULT_SAVE` 的
  // `settings.spread` 是 2.2，等于把「结算把设置回滚成默认值」这个 bug 当成期望行为钉下来（评审 I1）。
  // 现在期望的是**实时值**：新玩家那一档 1.35。摆一次 setState 是为了不依赖前面用例留下的滑杆位置。
  it("通关写星级、最高分与解锁，设置写的是当前这三格（不是默认那三格）", () => {
    const st = installStore();
    useGame.setState({ spread: 1.35, targetSpread: 1.35, tapMode: false, bloomPref: true });
    settleWin();
    expect(G().status).toBe("won");
    expect(G().stars).toBe(3);
    expect(G().unlocked).toBe(2);
    expect(st.parsed()).toEqual({
      unlocked: 2,
      stars: { 1: 3 },
      best: { 1: LEVELS[0].threeStar },
      settings: { spread: 1.35, tapMode: false, bloom: true },
    });
  });

  it("更差的第二次通关不把存档刷下去（只升不降）", () => {
    const st = installStore({
      [SAVE_KEY]: JSON.stringify({ unlocked: 2, stars: { 1: 3 }, best: { 1: 99999 }, settings: DEFAULT_SAVE.settings }),
    });
    settleWin();
    expect(st.parsed().stars).toEqual({ 1: 3 });
    expect(st.parsed().best).toEqual({ 1: 99999 });
    expect(st.parsed().unlocked).toBe(2);
  });

  it("输了只记最高分：不写星级、不推进解锁", () => {
    const st = installStore();
    G().startLevel(1, 42);
    useGame.setState({ tally: { clearedByType: [1, 1, 1, 1], clearedAny: 3, brokenShells: 0, score: 4321 }, movesLeft: 0 });
    G().tick(1);
    expect(G().status).toBe("lost");
    expect(G().unlocked).toBe(1);
    const s = st.parsed();
    expect(s.stars).toEqual({});
    expect(s.best).toEqual({ 1: 4321 });
  });

  it("结算之后刷新页面（再引导一次）回到第 2 关，星级与分数都还在", () => {
    installStore();
    settleWin();
    reloadForTest();
    expect(G().levelId).toBe(2);
    expect(G().unlocked).toBe(2);
    expect(G().stars).toBe(0); // 星级是「这一局」的，新局归零；历史星级在存档里（关卡表读它）
  });
});

// 评审 I1：**设置是玩家的现状，现状只在 store 里有一份。** 落盘的两条路（结算与 flushSettings）都必须
// 读实时值。三条失败场景都在这儿钉着 —— 它们全是玩家会实际感受到的静默回退，而且第 2 关的
// `lesson`（`src/game/levels.ts` 「用底部滑杆把层间距拉大」）正好依赖滑杆没被推到上界。
describe("落盘写的是实时设置（评审 I1）", () => {
  it("新玩家一次滑杆都没碰就通关 → 磁盘记 1.35 那一档，不是 2.2", () => {
    const st = installStore();
    useGame.setState({ spread: 1.35, targetSpread: 1.35, tapMode: false, bloomPref: true });
    settleWin();
    expect(st.parsed().settings).toEqual({ spread: 1.35, tapMode: false, bloom: true });
    // 这一句才是第 2 关那节课的前提：滑杆还在中间，才还拉得动
    expect(st.parsed().settings.spread).not.toBe(DEFAULT_SAVE.settings.spread);
  });

  it("通关之后刷新，滑杆仍在 1.35（不是从此每次开局都 2.2）", () => {
    installStore();
    useGame.setState({ spread: 1.35, targetSpread: 1.35 });
    settleWin();
    reloadForTest();
    expect(G().spread).toBe(1.35);
    expect(G().targetSpread).toBe(1.35);
  });

  it("玩家把滑杆调到 1.1 再通关 → 磁盘记 1.1（不刷新直接杀进程也不丢这一格）", () => {
    const st = installStore();
    reloadForTest();
    G().setSpread(1.1); // 滑杆自己不落盘（60Hz 事件），靠结算与 pagehide 补写
    settleWin();
    expect(st.parsed().settings.spread).toBe(1.1);
  });

  it("磁盘上已有一份 2.2 的设置，玩家拉到 1.5 后通关 → 覆盖成 1.5，不是搬回磁盘那份旧值", () => {
    const st = installStore({
      [SAVE_KEY]: JSON.stringify({ unlocked: 1, settings: { spread: 2.2, tapMode: false, bloom: true } }),
    });
    reloadForTest();
    expect(G().spread).toBe(2.2); // 读侧照旧从存档恢复
    G().setSpread(1.5);
    settleWin();
    expect(st.parsed().settings.spread).toBe(1.5);
  });

  it("完全没有存档时点一下「点选模式」→ 三项都按实时值落盘（第一次落盘不写默认三格）", () => {
    const st = installStore();
    useGame.setState({ spread: 1.7, targetSpread: 1.7, tapMode: false, bloomPref: true });
    G().setTapMode(true); // 点击级事件，当场落盘（走 flushSettings）
    expect(st.parsed()).toEqual({
      unlocked: 1,
      stars: {},
      best: {},
      settings: { spread: 1.7, tapMode: true, bloom: true },
    });
  });
});

describe("泛光开关与自动降级（裁定 2）", () => {
  it("降级式的 setBloom(false) 之后落盘，存档里必须还是 bloom: true", () => {
    const st = installStore();
    reloadForTest();
    expect(G().bloomOn).toBe(true);

    // 自动降级唯一够得着的那条 action
    G().setBloom(false);
    expect(G().bloomOn).toBe(false);
    expect(G().bloomPref).toBe(true); // 偏好没被碰

    // 任何一次落盘（这里用同样会写盘的 setTapMode 触发）都不许把降级当成玩家设置写进去
    G().setTapMode(true);
    const saved = st.parsed();
    expect(saved.settings.bloom).toBe(true);
    expect(saved.settings.tapMode).toBe(true);
    expect(G().bloomOn).toBe(false); // 内存里仍然是降级的样子
  });

  it("玩家点开关：两个字段一起翻，并且当场落盘", () => {
    const st = installStore();
    reloadForTest();
    G().setBloomPref(false);
    expect(G().bloomOn).toBe(false);
    expect(G().bloomPref).toBe(false);
    expect(st.parsed().settings.bloom).toBe(false);
    G().setBloomPref(true);
    expect(st.parsed().settings.bloom).toBe(true);
  });

  it("被降级过之后刷新页面画质回来了（存档里从来没写过 false）", () => {
    installStore();
    reloadForTest();
    G().setBloom(false); // 这一局卡，自动降了
    reloadForTest();
    expect(G().bloomOn).toBe(true);
    expect(G().bloomPref).toBe(true);
  });

  it("结算那一刀也不许把 bloomOn 写进存档", () => {
    const st = installStore();
    reloadForTest();
    G().setBloom(false);
    settleWin();
    expect(st.parsed().settings.bloom).toBe(true);
    expect(st.parsed().stars[1]).toBeLessThanOrEqual(STARS_MAX);
  });

  it("点选模式当场落盘（它是点击级事件，不是滑杆那种 60Hz）", () => {
    const st = installStore();
    reloadForTest();
    G().setTapMode(true);
    expect(st.parsed().settings.tapMode).toBe(true);
  });
});

describe("openLevel：唯一检查解锁的入口", () => {
  it("锁着的关只给一句 toast，棋盘不动（脏 id 也不会让 levelById 抛）", () => {
    installStore();
    reloadForTest();
    expect(G().unlocked).toBe(1);
    G().setToast(null);

    G().openLevel(4);
    expect(G().levelId).toBe(1);
    expect(G().toast).toBe("这一关还没解锁");

    G().openLevel(99);
    expect(G().levelId).toBe(1);
    expect(G().toast).toBe("没有这一关");

    G().openLevel(Number.NaN);
    expect(G().levelId).toBe(1);
  });

  it("解锁了就真开这一关，并且结算弹层随之闭掉（status 回 playing）", () => {
    installStore({ [SAVE_KEY]: JSON.stringify({ unlocked: 3, stars: {}, best: {}, settings: DEFAULT_SAVE.settings }) });
    reloadForTest();
    G().openLevel(2);
    expect(G().levelId).toBe(2);
    expect(G().status).toBe("playing");
    expect(G().movesLeft).toBe(levelById(2).moves);
    expect(G().dims.h).toBe(5);
  });

  it("通关后立刻开新解锁的那一关（unlocked 是结算时写回 state 的那个数）", () => {
    installStore();
    reloadForTest();
    settleWin();
    expect(G().unlocked).toBe(2);
    G().openLevel(2);
    expect(G().levelId).toBe(2);
  });
});
