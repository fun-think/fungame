import { describe, it, expect } from "vitest";
import {
  SAVE_KEY,
  SEEN_KEY,
  DEFAULT_SAVE,
  parseSave,
  serializeSave,
  loadSave,
  persistSave,
  hasSave,
  applyResult,
  isLevelUnlocked,
  isUnlockedAt,
  loadSeenLevels,
  markLevelSeen,
  hasLevelSeen,
  type Save,
  type StorageLike,
} from "../../state/save";
import { LEVELS } from "../../game/levels";
import { SPREAD_MAX, SPREAD_MIN, clampSpread } from "../../state/store";

/**
 * 存档解析的健壮性（Review Focus #4：「存档被旧版本或手改数据污染」）。
 *
 * 这里钉的是**净化后的形状**，不是「解析没崩」：`stars` 的坏值会直接喂给关卡表画星，`unlocked`
 * 的坏值会把整张关卡表锁死或全部解锁，`spread` 的坏值会喂给相机半径与 lerp。所以每条断言都读值。
 *
 * **顺序敏感性**（同 `fxLogic.test.ts` 那条先例）：`save.ts` 里那份「存储不可用时接手的内存替身」是
 * 模块级的，同文件共享。它只被**写失败/根本没有存储**那两条写脏，所以读它的那组排在最后，
 * 而且第一条（node 无 localStorage）必须排在它们之前。
 */

/** 可控假存储：既能读回自己写进去的东西，也留着「外部先塞垃圾」的口子。 */
function fakeStore(initial: Record<string, string> = {}): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map),
  };
}

/** 隐私模式 / 跨源 iframe：连读写都抛（Safari 隐私模式历史上就是 `setItem` 抛 QuotaExceeded）。 */
function throwingStore(): StorageLike {
  const boom = (): never => {
    throw new Error("SecurityError: storage access denied");
  };
  return { getItem: boom, setItem: boom };
}

describe("parseSave：非对象载荷一律回落默认", () => {
  // —— brief Step 1 的字面量，逐字保留 ——
  it("null / 非法 JSON / 非对象 → 默认值", () => {
    for (const raw of [null, "", "not json", "[]", "3", "null"]) expect(parseSave(raw)).toEqual(DEFAULT_SAVE);
  });

  // brief Step 1 的字面量，逐字保留 —— 唯一一处例外：载荷里的 `unlocked` 从 `null` 改成了 `3`。
  // 原因见下面那条「锁着的关卡带来的行」：`unlocked` 缺省净化成 1 之后，`stars: {"2": 7}` 在载荷里
  // 就是一句自相矛盾的话（第 2 关还锁着却有星级），而自相矛盾的行正是 M5 要丢的东西。
  // 键与值的净化规则一个字没改，其余四条字面量逐字未动。
  it("数字键与越界值被净化", () => {
    const s = parseSave(JSON.stringify({ unlocked: 3, stars: { "2": 7, "3": -4, "x": 2 }, best: { "1": "abc" } }));
    expect(s.stars).toEqual({ 2: 3 }); // 7 夹紧到 3，-4 与非法键 "x" 丢弃
    expect(s.best).toEqual({}); // 值是字符串 → 整行丢
    // 「进度本身缺省就是 1」仍然钉着（brief 原文那句 `unlocked: null` 管的就是这一条）
    expect(parseSave(JSON.stringify({ unlocked: null })).unlocked).toBe(1);
  });

  it("unlocked 夹紧到 [1, LEVELS.length]", () => {
    expect(parseSave(JSON.stringify({ unlocked: 99 })).unlocked).toBe(LEVELS.length);
    expect(parseSave(JSON.stringify({ unlocked: -3 })).unlocked).toBe(1);
    expect(parseSave(JSON.stringify({ unlocked: 2.7 })).unlocked).toBe(2);
  });

  it("settings 缺字段回落默认、spread 夹紧", () => {
    const s = parseSave(JSON.stringify({ settings: { spread: 99 } }));
    expect(s.settings).toEqual({ spread: 2.2, tapMode: false, bloom: true });
  });

  it("往返稳定", () => {
    const s = { unlocked: 3, stars: { 1: 3, 2: 2 }, best: { 1: 9000 }, settings: { spread: 1.8, tapMode: true, bloom: false } };
    expect(parseSave(serializeSave(s))).toEqual(s);
  });
  // —— brief 之外补的污染形状 ——

  it("空对象 / 布尔 / 字符串 / 截断的 JSON / 科学计数法标量", () => {
    for (const raw of ["{}", "true", "false", '"3"', "[1,2]", '{"unlocked":3', "1e999", '"null"', " \n "]) {
      expect(parseSave(raw)).toEqual(DEFAULT_SAVE);
    }
  });

  it("字段本身是错类型（数组 / 字符串 / 布尔 / null）时逐字段回落，不连坐", () => {
    const s = parseSave(JSON.stringify({ unlocked: "3", stars: [], best: "nope", settings: null }));
    expect(s.unlocked).toBe(1); // 字符串 "3" 不是数字，不隐式转换
    expect(s.stars).toEqual({});
    expect(s.best).toEqual({});
    expect(s.settings).toEqual(DEFAULT_SAVE.settings);
  });

  it("settings 是数组 / 数字时同样回落，bloom 坏值不等于 false", () => {
    expect(parseSave(JSON.stringify({ settings: [1, 2] })).settings).toEqual(DEFAULT_SAVE.settings);
    expect(parseSave(JSON.stringify({ settings: 7 })).settings).toEqual(DEFAULT_SAVE.settings);
    // bloom 必须是**真布尔**才收，坏值回默认 true（写成 `!!v` 会把 "false" 这种真值字符串收成 true）
    expect(parseSave(JSON.stringify({ settings: { bloom: "false", tapMode: "yes" } })).settings).toEqual({
      spread: DEFAULT_SAVE.settings.spread,
      tapMode: false,
      bloom: true,
    });
    expect(parseSave(JSON.stringify({ settings: { bloom: false, tapMode: true } })).settings).toEqual({
      spread: DEFAULT_SAVE.settings.spread,
      tapMode: true,
      bloom: false,
    });
  });

  it("NaN / Infinity 写不进存档（JSON 里根本没有这两个字面量，parse 出来的 Infinity 也要挡）", () => {
    const s = parseSave('{"settings":{"spread":1e999},"stars":{"1":1e999},"best":{"1":1e999},"unlocked":1e999}');
    expect(s.unlocked).toBe(LEVELS.length); // 1e999 = Infinity → 夹紧，不是 NaN
    expect(s.settings.spread).toBe(SPREAD_MAX);
    expect(s.stars).toEqual({}); // 星级与分数不接受非有限值
    expect(s.best).toEqual({});
  });
});

describe("parseSave：键的净化", () => {
  // 这一组用例都自带 `unlocked: LEVELS.length`：不解锁到最后一关的话，靠前的 unlocked 会先把那些行
  // 按 M5 丢掉（下面那条 M5 用例专门测它），那这几条就会「因为错误的原因」变绿。
  it("stars / best 的键必须是 1..LEVELS.length 的十进制整数字符串", () => {
    const raw = JSON.stringify({
      unlocked: LEVELS.length,
      stars: { "0": 3, "1": 3, "6": 3, "7": 3, "2.5": 3, "-2": 3, "1e0": 3, "01": 3, " 1": 3, "1 ": 3, "+1": 3, "": 3 },
    });
    expect(parseSave(raw).stars).toEqual({ 1: 3, 6: 3 });
    expect(parseSave(raw.replace('"stars"', '"best"')).best).toEqual({ 1: 3, 6: 3 });
  });

  it("值不是数字就整条丢弃（0 与负数也丢：0 星这条记录没有任何信息）", () => {
    const s = parseSave(
      JSON.stringify({ unlocked: LEVELS.length, stars: { "1": 0, "2": -1, "3": true, "4": null, "5": "3" } }),
    );
    expect(s.stars).toEqual({});
  });

  it("小数向下取整，上界夹紧到 3", () => {
    const s = parseSave(JSON.stringify({ unlocked: LEVELS.length, stars: { "1": 2.9, "2": 3.9 } }));
    expect(s.stars).toEqual({ 1: 2, 2: 3 });
  });

  it("best 只收 [0, 安全整数] 的值，小数向下取整、负数丢弃", () => {
    const s = parseSave(JSON.stringify({ unlocked: LEVELS.length, best: { "1": 0, "2": 1200.7, "3": -5 } }));
    expect(s.best).toEqual({ 1: 0, 2: 1200 });
  });

  // 评审 M5：`stars` / `best` 的行除了「是关卡表里的关号」，还不能越过同一份存档里的 `unlocked`。
  it("锁着的关卡带来的 stars / best 行整条丢掉（手改存档不能凭空造一个三星记录）", () => {
    const s = parseSave('{"unlocked":1,"stars":{"1":3,"6":3},"best":{"1":100,"6":9999999}}');
    expect(s.stars).toEqual({ 1: 3 }); // 第 6 关进不去 → 那一行是编的
    expect(s.best).toEqual({ 1: 100 });
    // `unlocked` 恰好等于那一关 = 那一关进得去（与 `isUnlockedAt` 同一个口径：`id <= unlocked`）
    expect(parseSave('{"unlocked":2,"stars":{"2":2},"best":{"2":500}}').stars).toEqual({ 2: 2 });
    // 夹紧**之后**的 unlocked 才算门槛：99 夹回 LEVELS.length，第 6 关那一行于是是合法的
    expect(parseSave(`{"unlocked":99,"stars":{"${LEVELS.length}":3}}`).stars).toEqual({ [LEVELS.length]: 3 });
    // unlocked 脏到回落默认（1）时，锁着的行同样跟着丢 —— 不是「读不出进度就整份原样放过」
    expect(parseSave('{"unlocked":"3","stars":{"5":3}}').stars).toEqual({});
    // 序列化这一侧同样不放过：脏的内存值也带不出锁着的关卡（`persistSave` 走的就是这条路）
    expect(
      serializeSave({ unlocked: 1, stars: { 6: 3 }, best: { 6: 9 }, settings: DEFAULT_SAVE.settings } as never),
    ).toBe('{"unlocked":1,"stars":{},"best":{},"settings":{"spread":2.2,"tapMode":false,"bloom":true}}');
  });

  it("未知键整体丢弃，输出键序固定（同一种进度序列化结果逐字节相同）", () => {
    const s = parseSave(JSON.stringify({ junk: 1, best: {}, settings: {}, stars: {}, unlocked: 2, zz: "x" }));
    expect(Object.keys(s)).toEqual(["unlocked", "stars", "best", "settings"]);
    expect(serializeSave(s)).toBe('{"unlocked":2,"stars":{},"best":{},"settings":{"spread":2.2,"tapMode":false,"bloom":true}}');
  });

  // 评审 M4：`serializeSave` 里那句「先净化再 stringify」以前没有任何用例钉着 —— 每条走到序列化的
  // 数据都已经先过了一遍 `parseSave`，于是把 `sanitise` 删掉、372 条全绿。而这一句防的恰恰是
  // 「调用方递进来的是旧代码或手改的内存值」（`save.ts:218-219` 的注释写的就是这一种）：
  // `store.ts` 的 `writeProgress` / `flushSettings` 都是把内存里的对象直接交给 `persistSave` 的。
  // 删掉实现里那一句，本用例当场红。
  it("serializeSave 先净化再序列化（脏内存值写不出脏存档）", () => {
    expect(serializeSave({ unlocked: 99, stars: { x: 9 }, best: {}, settings: {} } as never)).toBe(
      `{"unlocked":${LEVELS.length},"stars":{},"best":{},"settings":{"spread":2.2,"tapMode":false,"bloom":true}}`,
    );
    // 值也要夹：脏 stars 的 7 夹紧到 3、脏 spread 的 99 夹到上界、布尔坏值回默认；未知键一个都不写
    expect(
      serializeSave({
        unlocked: 2,
        stars: { 1: 7, 9: 3 },
        best: { 1: -5 },
        junk: "带不进存档",
        settings: { spread: 99, tapMode: "yes", bloom: null },
      } as never),
    ).toBe('{"unlocked":2,"stars":{"1":3},"best":{},"settings":{"spread":2.2,"tapMode":false,"bloom":true}}');
  });

  it("净化是幂等的（serialize ∘ parse 不再改变任何东西）", () => {
    const junk = '{"unlocked":"4","stars":{"3":9,"x":1},"best":{"1":-2},"settings":{"spread":-7,"tapMode":1}}';
    const once = parseSave(junk);
    expect(parseSave(serializeSave(once))).toEqual(once);
    expect(parseSave(serializeSave(parseSave(serializeSave(once))))).toEqual(once);
  });

  it("spread 的上下界与 store 的夹紧常量同源（换边改会在这里红）", () => {
    expect(parseSave(JSON.stringify({ settings: { spread: -9 } })).settings.spread).toBe(SPREAD_MIN);
    expect(parseSave(JSON.stringify({ settings: { spread: 9 } })).settings.spread).toBe(SPREAD_MAX);
    // 存档那一侧不能自己另立一套夹紧：滑杆区间、相机半径 R 都按 store 那两个常量算
    expect(clampSpread(SPREAD_MIN)).toBe(SPREAD_MIN);
    expect(clampSpread(SPREAD_MAX)).toBe(SPREAD_MAX);
  });

  it("默认值是冻结的，且每次 parse 都给新对象（谁就地改都不会污染共享默认值）", () => {
    expect(Object.isFrozen(DEFAULT_SAVE)).toBe(true);
    expect(Object.isFrozen(DEFAULT_SAVE.settings)).toBe(true);
    const a = parseSave(null);
    expect(a).not.toBe(DEFAULT_SAVE);
    expect(a.stars).not.toBe(DEFAULT_SAVE.stars);
    a.stars[1] = 3;
    a.settings.bloom = false;
    expect(parseSave(null).stars).toEqual({});
    expect(DEFAULT_SAVE.settings.bloom).toBe(true);
  });

  it("版本键是迁移把手，改动它等于丢弃所有老玩家的进度", () => {
    expect(SAVE_KEY).toBe("cubefall.progress.v1");
    expect(SEEN_KEY).toBe("cubefall.seenLevels.v1");
  });

  it("hasSave 判的是「键在不在」，不是「parseSave 有没有回落默认」", () => {
    // 开局靠这一条区分两件事：没存过 → 滑杆留在 store 的初始 1.35；存过但读不出 → 净化器兜底 2.2。
    // （第 2 关的 lesson 教「把层间距拉大」，新玩家若被放到 2.2 就再也拉不动了。）
    expect(hasSave(fakeStore())).toBe(false);
    expect(hasSave(fakeStore({ [SAVE_KEY]: "" }))).toBe(true); // 空串也在，走兜底那一档
    expect(hasSave(fakeStore({ [SAVE_KEY]: "not json" }))).toBe(true);
    expect(hasSave(fakeStore({ [SAVE_KEY]: "{}" }))).toBe(true);
    // 别的键有值不算数
    expect(hasSave(fakeStore({ [SEEN_KEY]: "[1]" }))).toBe(false);
  });
});

describe("applyResult：结算合并（纯函数，不碰存储）", () => {
  it("通关 → 星级与 best 取大、解锁推进到下一关", () => {
    const s = applyResult(DEFAULT_SAVE, 1, 2, 4820);
    expect(s).toEqual({
      unlocked: 2,
      stars: { 1: 2 },
      best: { 1: 4820 },
      settings: DEFAULT_SAVE.settings,
    });
    // 默认值本身没被改（返回新对象）
    expect(DEFAULT_SAVE.unlocked).toBe(1);
  });

  it("更差的第二次通关不会把星级或分数刷下去", () => {
    const first = applyResult(DEFAULT_SAVE, 1, 3, 9000);
    expect(applyResult(first, 1, 1, 1200)).toEqual(first);
  });

  it("失败（0 星）只刷新 best，不写 stars、不推进解锁", () => {
    const s = applyResult(applyResult(DEFAULT_SAVE, 1, 3, 1000), 2, 0, 777);
    expect(s.unlocked).toBe(2);
    expect(s.stars).toEqual({ 1: 3 }); // 第 2 关没留星级记录
    expect(s.best).toEqual({ 1: 1000, 2: 777 });
  });

  it("最后一关通关 unlocked 不动（不会凭空多出一个不存在的第 7 关）", () => {
    const s = applyResult({ ...DEFAULT_SAVE, unlocked: LEVELS.length }, LEVELS.length, 3, 1);
    expect(s.unlocked).toBe(LEVELS.length);
    expect(s.stars[LEVELS.length]).toBe(3);
  });

  it("坏 levelId（0 / 越界 / 小数 / NaN）原样返回，不写出脏键", () => {
    const base = applyResult(DEFAULT_SAVE, 1, 3, 10);
    for (const id of [0, -1, LEVELS.length + 1, 2.5, Number.NaN]) {
      expect(applyResult(base, id, 3, 999)).toBe(base);
    }
  });

  it("坏 stars / 坏 score 当作 0 星 + 0 分处理（不写 NaN 进存档）", () => {
    const s = applyResult(DEFAULT_SAVE, 1, 9, Number.NaN);
    expect(s.stars).toEqual({ 1: 3 }); // stars 夹紧到 3
    expect(s.best).toEqual({ 1: 0 });
    expect(serializeSave(s)).not.toContain("null");
  });
});

describe("isLevelUnlocked", () => {
  it("store 用的那层只认 unlocked 这个数（整份 Save 只是它的包装）", () => {
    expect(isUnlockedAt(3, 3)).toBe(true);
    expect(isUnlockedAt(3, 4)).toBe(false);
    // 存档版与它必须同一个答案，否则「关卡表画的锁」和「openLevel 放的行」会各说一套
    for (const unlocked of [1, 3, LEVELS.length]) {
      for (const id of [0, 1, 2, 3, 4, LEVELS.length, LEVELS.length + 1, 2.5]) {
        const s: Save = { ...DEFAULT_SAVE, unlocked };
        expect(isLevelUnlocked(s, id)).toBe(isUnlockedAt(unlocked, id));
      }
    }
  });

  it("1 恒解锁；unlocked 那一关本身解锁；再往上一律锁", () => {
    const s: Save = { ...DEFAULT_SAVE, unlocked: 3 };
    expect(isLevelUnlocked(s, 1)).toBe(true);
    expect(isLevelUnlocked(s, 3)).toBe(true);
    expect(isLevelUnlocked(s, 4)).toBe(false);
  });
  it("非整数与越界 id 都是锁（关卡表拿到脏 id 也不会开放不该开的关）", () => {
    const s: Save = { ...DEFAULT_SAVE, unlocked: LEVELS.length };
    for (const id of [0, -2, LEVELS.length + 1, 2.5, Number.NaN]) expect(isLevelUnlocked(s, id)).toBe(false);
  });
});

describe("目标卡的一次性 seen 记录", () => {
  it("空存储 → 没有 seen 记录；垃圾载荷 → 空表而不是崩", () => {
    expect(loadSeenLevels(fakeStore())).toEqual([]);
    for (const raw of ["not json", "{}", "3", "null", '"1"', '[1.5,"2",null,{},3.5,-4,0,7]']) {
      expect(loadSeenLevels(fakeStore({ [SEEN_KEY]: raw }))).toEqual([]);
    }
  });

  it("mark 之后读得回，重复 mark 不重复写，越界 id 丢弃", () => {
    const st = fakeStore();
    expect(hasLevelSeen(2, st)).toBe(false);
    markLevelSeen(2, st);
    markLevelSeen(2, st);
    markLevelSeen(LEVELS.length, st);
    markLevelSeen(0, st);
    markLevelSeen(LEVELS.length + 1, st);
    markLevelSeen(2.5, st);
    expect(loadSeenLevels(st)).toEqual([2, LEVELS.length]);
    expect(hasLevelSeen(2, st)).toBe(true);
    expect(hasLevelSeen(1, st)).toBe(false);
    expect(st.dump()[SEEN_KEY]).toBe("[2,6]"); // 升序去重，手改 localStorage 也能看出来记了什么
  });

  it("读不到存储时 hasLevelSeen 当作没看过（每关都弹一次卡，比永远不弹好）", () => {
    expect(hasLevelSeen(1, throwingStore())).toBe(false);
    expect(loadSeenLevels(throwingStore())).toEqual([]);
    expect(() => markLevelSeen(1, throwingStore())).not.toThrow();
  });
});

/* ↓ 这四条依赖模块级的内存替身与「哪个存储对象不可信」那张表，必须排在最后（见文件头的顺序敏感性）。 */
describe("存储不可用时的降级（隐私模式 / 配额满 / node 里根本没有 localStorage）", () => {
  it("node 环境没有 localStorage：读回默认、写不抛", () => {
    // vitest 的 environment 是 node，v22.14 不加 `--experimental-webstorage` 就没有 localStorage。
    // 这条钉的是「save.ts 不许在模块顶层碰它」——顶层一碰，本文件 import 的那一刻就炸。
    expect((globalThis as { localStorage?: StorageLike }).localStorage).toBeUndefined();
    expect(loadSave()).toEqual(DEFAULT_SAVE);
    expect(() => persistSave(DEFAULT_SAVE)).not.toThrow();
  });

  it("读写都抛的存储：persistSave 不抛，之后同一个坏存储仍读得到本轮进度", () => {
    const st = throwingStore();
    const s = applyResult(DEFAULT_SAVE, 4, 3, 4242);
    expect(() => persistSave(s, st)).not.toThrow();
    expect(loadSave(st)).toEqual(s); // 内存替身接手，本轮进度不丢
    expect(loadSave(throwingStore())).toEqual(s); // 换一个刚抛过的存储也读得到（同一份内存）
  });

  it("读得到但写不进去的存储：写失败之后不再信它的读，本轮改动静默蒸发这件事不许发生", () => {
    // 配额满就是这个形状：读还正常、写抛。
    const st: StorageLike = {
      getItem: () => JSON.stringify({ unlocked: 1 }),
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(loadSave(st).unlocked).toBe(1); // 写之前它还是可信的
    const s = applyResult(DEFAULT_SAVE, 1, 3, 10);
    persistSave(s, st);
    expect(loadSave(st)).toEqual(s);
  });

  it("可信存储优先于内存替身（外部先塞的存档说了算，写成功的也不该被替身盖掉）", () => {
    const st = fakeStore({ [SAVE_KEY]: JSON.stringify({ unlocked: 5, stars: { 5: 1 } }) });
    expect(loadSave(st).unlocked).toBe(5);
    persistSave(applyResult(DEFAULT_SAVE, 2, 2, 50), st);
    expect(JSON.parse(st.dump()[SAVE_KEY])).toEqual({
      unlocked: 3,
      stars: { 2: 2 },
      best: { 2: 50 },
      settings: DEFAULT_SAVE.settings,
    });
    expect(loadSave(st).unlocked).toBe(3);
  });
});
