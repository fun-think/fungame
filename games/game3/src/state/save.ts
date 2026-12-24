/**
 * 存档层（spec §6「存档」：`localStorage` 单键 `cubefall.progress.v1`；spec §9「存档损坏 →
 * `try/catch` + 结构校验，回落默认值」）。
 *
 * ## 这一层的三条规矩
 *
 * 1. **净化是全部对外行为的入口**：`parseSave` / `serializeSave` / `loadSave` / `persistSave` 谁都
 *    可能拿到手改过的、旧版本的、截断的字符串（Step 6 就是让人去 DevTools 改坏它）。脏数据的后果
 *    都不是「难看一点」而是**玩法坏掉**：`unlocked` 大了等于全关卡开放、小了等于把玩家锁死在
 *    第 1 关；`stars` 的坏值直接喂给关卡表画星；`spread` 喂给相机半径 `R` 与每帧 lerp。
 *    所以这里不写「校验后原样返回」，只有「逐字段重建成一个合法 `Save`」。
 * 2. **本模块零 React、零 three、零 `localStorage` 顶层引用**：它必须能在 `environment: "node"`
 *    的测试里裸 import（`save.test.ts` 就是）。存储只在函数调用时经 `globalThis` 取，取不到就退回
 *    内存替身（`ambientStorage()` / `readSaveRaw()`），隐私模式与配额满都表现为「静默降级」而不是崩。
 *    也正因为不能 import `./store`，层间距区间在这里是**抄的一份**（见下面 `SPREAD_MIN`），
 *    由 `save.test.ts` 拿 `store.ts` 导出的常量钉住不漂移。
 * 3. **纯函数与存储访问分开**：`parseSave` / `serializeSave` / `applyResult` / `isLevelUnlocked`
 *    一个字节都不碰存储，全部可单测；只有 `loadSave` / `persistSave` / `loadSeenLevels` /
 *    `markLevelSeen` 碰。`store.ts` 只在开局与结算那几处调后者（每次点滑杆不写盘）。
 *
 * ## 净化规则一览（`save.test.ts` 逐条钉着）
 *
 * | 字段 | 规则 |
 * |---|---|
 * | 顶层 | 必须是非数组的对象；`null` / `""` / 非法 JSON / `[]` / `3` / `"null"` / 截断 → 整个默认值 |
 * | `unlocked` | 数字（NaN 除外，`±Infinity` 夹紧）→ 向下取整 → 夹紧 `[1, LEVELS.length]` |
 * | `stars` 键 | `/^[1-9]\d*$/`、落在 `1..LEVELS.length`、且**不超过同一份载荷里的 `unlocked`**，其余整条丢 |
 * | `stars` 值 | 有限数字 → 向下取整 → 上界夹紧 3；`< 1`（含 0 与负数）整条丢 |
 * | `best` 键 | 同 `stars`（同样不许越过 `unlocked`：锁着的关不该有历史最高分） |
 * | `best` 值 | 有限数字 → 向下取整 → 必须是安全整数且 `>= 0`，否则整条丢 |
 * | `settings.spread` | 数字 → 夹紧 `[1.0, 2.2]`；非数字回默认（默认就是上界 2.2） |
 * | `settings.tapMode` / `bloom` | **必须真是布尔**，否则回各自默认（`false` / `true`）；`!!v` 会把 `"false"` 收成真 |
 * | 未知键 | 一律不写进输出（输出键序固定 → 同一份进度序列化结果逐字节相同） |
 *
 * `stars` 的 0 为什么要丢（与 brief 那句「夹紧 0..3」的唯一分歧，测试字面量要求的）：赢一局至少
 * 1 星（`objectives.starsOf` 达成目标就返回 1~3），所以「0 星」这条记录没有任何信息，留着只会让
 * 关卡表给一关画出一排空星、看起来像坏了。上界仍然夹紧（`7 → 3`），因为旧版本存档真写过 7。
 */
import { LEVELS } from "../game/levels";

/** 单键名（spec §6）。后缀 `.v1` 是未来迁移的把手 —— 改它等于丢弃所有老玩家的进度。 */
export const SAVE_KEY = "cubefall.progress.v1";

/**
 * 目标卡「本关已经看过」的名单，单独一个键。
 *
 * 为什么不并进 `Save`：`Save` 的形状是 brief 与 spec §6 定死的四字段，`parseSave` 的往返测试
 * 也钉着「输出没有多余键」。目标卡看过与否是 UI 记账，不是玩家进度（清掉它只会让教学卡重弹一次），
 * 混在一起等于让「重置进度」和「重看教学」变成同一个操作。
 */
export const SEEN_KEY = "cubefall.seenLevels.v1";

/** 满星数（结算弹层与关卡表都按这个数画星）。 */
export const STARS_MAX = 3;

export interface SaveSettings {
  spread: number;
  tapMode: boolean;
  bloom: boolean;
}

export interface Save {
  /** 已解锁到第几关（这一关本身可玩；`1` = 只有第 1 关） */
  unlocked: number;
  /** 关卡号 → 历史最好星级（没有记录 = 没通过） */
  stars: Record<number, number>;
  /** 关卡号 → 历史最高分（失败的一局也记，只记不刷下去） */
  best: Record<number, number>;
  settings: SaveSettings;
}

/**
 * 只用到 `getItem` / `setItem` 两个方法的最小存储接口。
 *
 * 浏览器的 `Storage` 结构上就满足它（`localStorage` 可直接传进来），而测试可以塞一个抛错的假对象
 * 进来模拟隐私模式 —— `loadSave` / `persistSave` 的第二个实参就是为这个开的口子，不传即取环境的
 * `localStorage`。
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const LEVEL_MAX = LEVELS.length;

/**
 * 层间距区间 —— `store.ts:37-38` 的 `SPREAD_MIN` / `SPREAD_MAX` 的**副本**。
 *
 * 抄一份而不是 import：`store.ts` 经 zustand 拉进了 react（`store.ts:1` 的 `create`），本模块一旦
 * import 它就再不能在 node 里裸跑，而且会形成 `store ↔ save` 的循环依赖（`store.ts` 要调本模块）。
 * 漂移由 `save.test.ts` 那条「与 store 的夹紧常量同源」钉住：它 import 两边的常量比结果。
 */
const SPREAD_MIN = 1.0;
const SPREAD_MAX = 2.2;

const DEFAULT_SPREAD = SPREAD_MAX;
const DEFAULT_TAP_MODE = false;
/** bloom 的默认值是 true：spec §6 的示例存档就这么写，且没有偏好记录时宁可开着（玩家可关）。 */
const DEFAULT_BLOOM = true;

const DEFAULT_SAVE_VALUE: Save = {
  unlocked: 1,
  stars: {},
  best: {},
  settings: { spread: DEFAULT_SPREAD, tapMode: DEFAULT_TAP_MODE, bloom: DEFAULT_BLOOM },
};

/**
 * 冻结的默认值：谁要是拿它当「可写的初值」就地改（`DEFAULT_SAVE.stars[1] = 3`），严格模式下当场
 * TypeError，而不是悄悄把共享默认值改坏、让后面每次回落都带上脏数据。
 * `parseSave` 从不自荐这个对象（永远返回新建的），见 `save.test.ts` 那条 `not.toBe`。
 */
Object.freeze(DEFAULT_SAVE_VALUE.stars);
Object.freeze(DEFAULT_SAVE_VALUE.best);
Object.freeze(DEFAULT_SAVE_VALUE.settings);
Object.freeze(DEFAULT_SAVE_VALUE);

export const DEFAULT_SAVE: Save = DEFAULT_SAVE_VALUE;

/* ── 净化（纯函数） ───────────────────────────────────────────────────── */

function isObject(v: unknown): v is Record<string, unknown> {
  // 数组也是 object，但 `Save` 不可能是数组：`[]` 必须算「结构不符 → 默认值」（brief 的字面量之一）
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** 数字（含 `±Infinity`，NaN 单独挡 —— `Math.floor(NaN)` 还是 NaN，会一路污染到界面）。 */
function numOf(v: unknown): number | null {
  return typeof v === "number" && !Number.isNaN(v) ? v : null;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function boolOf(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

/** 关卡号键：只收十进制整数字符串（`" 1"` / `"01"` / `"1e0"` / `"2.5"` 全部不要）。 */
function levelKey(k: string): number | null {
  if (!/^[1-9]\d*$/.test(k)) return null;
  const n = Number(k);
  return n >= 1 && n <= LEVEL_MAX ? n : null;
}

/** 星级：有限数字 → 向下取整 → 夹紧到 3；小于 1 的（0 与负数）丢弃。 */
function starsValue(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const n = Math.floor(v);
  return n < 1 ? null : Math.min(STARS_MAX, n);
}

/** 最高分：有限数字 → 向下取整 → 必须是非负安全整数。 */
function bestValue(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const n = Math.floor(v);
  return n >= 0 && Number.isSafeInteger(n) ? n : null;
}

/**
 * `stars` / `best` 共用的逐行净化。`unlocked` 是**同一份载荷里**那条进度（先夹完才传进来）。
 *
 * 键除了「是关卡表里的关号」，还必须**不越过 unlocked**（评审 M5）：关卡号落在 `1..LEVELS.length`
 * 只保证「这一关存在」，不保证「这个玩家进得去」。手改的 `{"unlocked":1,"stars":{"6":3},"best":{"6":9999999}}`
 * 以前原样存活 —— 内存里那份存档于是声称第 6 关三星 + 999 万分，而第 6 关是锁着的。今天 UI 只给
 * 解锁的格子画星（`src/ui/ResultModal.tsx:96` 的 `open`）所以看不见，但它确确实实是一份 nonsense 内存状态：
 * 谁以后加一个「总星数」「按最高分排名」之类的读处，就把伪造的数字当真了。既然净化层的定位是
 * 「重建成一个合法 `Save`」，自相矛盾的行就属于这里该丢的东西。
 *
 * 与 `applyResult` 不冲突：赢一局写的是 `stars[id]` 且把 `unlocked` 推到 `id + 1`，输的那局写的
 * `best[id]` 满足 `id <= unlocked`（进得去才打得成），所以合法路径永远不会写出被这条丢掉的数据。
 */
function sanitiseLevels(raw: unknown, pick: (v: unknown) => number | null, unlocked: number): Record<number, number> {
  const out: Record<number, number> = {};
  if (!isObject(raw)) return out;
  for (const key of Object.keys(raw)) {
    const id = levelKey(key);
    if (id === null || id > unlocked) continue;
    const v = pick(raw[key]);
    if (v !== null) out[id] = v;
  }
  return out;
}

function freshDefault(): Save {
  return {
    unlocked: 1,
    stars: {},
    best: {},
    settings: { spread: DEFAULT_SPREAD, tapMode: DEFAULT_TAP_MODE, bloom: DEFAULT_BLOOM },
  };
}

/**
 * 任意已 parse 的值 → 合法 `Save`。
 *
 * 输出**只写这四个键**，所以未知键自然消失；`stars` / `best` 的键是整数样字符串，
 * JS 对这类键按数值升序枚举，序列化结果因此是确定的（同样进度 → 同样字符串，方便肉眼比对）。
 * 幂等：`sanitise(sanitise(x)) === 结构相同的 sanitise(x)`，`serializeSave` 靠这一条保证往返稳定。
 */
function sanitise(raw: unknown): Save {
  if (!isObject(raw)) return freshDefault();
  const settings = isObject(raw.settings) ? raw.settings : {};
  const unlocked = numOf(raw.unlocked);
  const spread = numOf(settings.spread);
  // 先夹进度，再拿它当 `stars` / `best` 的上界：顺序反了就会让「越界的解锁数」反过来放宽星级行的门槛
  // （`{"unlocked":99,"stars":{"6":3}}` 里 99 夹回 6 之后，第 6 关那一行仍然是合法的）。
  const level = unlocked === null ? 1 : clamp(Math.floor(unlocked), 1, LEVEL_MAX);
  return {
    // `Math.floor(±Infinity)` 仍是 ±Infinity，夹紧后正好贴到边界（NaN 已被 numOf 挡掉）
    unlocked: level,
    stars: sanitiseLevels(raw.stars, starsValue, level),
    best: sanitiseLevels(raw.best, bestValue, level),
    settings: {
      // 非有限值在这里夹紧而不是回默认：`1e999` 是合法的 JSON 数字，读起来就是「拉到最开」
      spread: spread === null ? DEFAULT_SPREAD : clamp(spread, SPREAD_MIN, SPREAD_MAX),
      tapMode: boolOf(settings.tapMode, DEFAULT_TAP_MODE),
      bloom: boolOf(settings.bloom, DEFAULT_BLOOM),
    },
  };
}

/** 存档字符串 → `Save`。`null`（没存过）与任何垃圾都得到默认值，绝不抛。 */
export function parseSave(raw: string | null): Save {
  if (typeof raw !== "string" || raw === "") return freshDefault();
  try {
    return sanitise(JSON.parse(raw));
  } catch {
    return freshDefault(); // 非法 JSON（含截断的 `{"unlocked":3`）
  }
}

/**
 * `Save` → 字符串。**先净化再序列化**：调用方递进来的对象可能来自旧代码或手改的内存值，
 * 净化过的纯数据也保证 `JSON.stringify` 不会因为循环引用之类抛错（那个错会砸在结算路径上）。
 */
export function serializeSave(s: Save): string {
  return JSON.stringify(sanitise(s));
}

/* ── 结算合并（纯函数） ───────────────────────────────────────────────── */

/**
 * 把一局的结果并进存档：星级与最高分**只升不降**，通关把解锁推进到下一关。
 *
 * `stars` 传 0 表示这一局输了（`objectives.starsOf` 未达成目标就是 0）：不写星级记录、不推进解锁，
 * 但最高分仍然记（失败的那局分数也是玩家打出来的）。坏 `levelId` 直接原样返回同一个对象 ——
 * 关卡表将来万一给了脏 id，宁可什么都不记，也不要往存档里写 `"0"`、`"7"` 这种永远读不出来的键。
 */
export function applyResult(s: Save, levelId: number, stars: number, score: number): Save {
  const id = levelKey(String(levelId));
  if (id === null) return s;
  const nStars = starsValue(stars) ?? 0;
  const nBest = bestValue(score) ?? 0;
  const starsOut: Record<number, number> = { ...s.stars };
  const bestOut: Record<number, number> = { ...s.best };
  if (nStars > (starsOut[id] ?? 0)) starsOut[id] = nStars;
  // `?? -1`：第一次记录哪怕只有 0 分也要写进去（`0 > 0` 为假会把「打过这一关」这件事整个丢掉）
  if (nBest > (bestOut[id] ?? -1)) bestOut[id] = nBest;
  return {
    unlocked: nStars >= 1 ? Math.max(s.unlocked, Math.min(id + 1, LEVEL_MAX)) : s.unlocked,
    stars: starsOut,
    best: bestOut,
    settings: { ...s.settings },
  };
}

/**
 * `unlocked` 这条进度下能不能玩 `id` 这一关。脏 id（0 / 越界 / 小数 / NaN）一律算锁着。
 *
 * 单独导出这一层是因为 `store.ts` 手上只有 `unlocked` 一个数（它不搬整份存档），
 * 而「用一份 Save 判」是关卡表那种拿到存档的调用方才需要的形状。
 */
export function isUnlockedAt(unlocked: number, id: number): boolean {
  if (!Number.isInteger(id)) return false;
  return id >= 1 && id <= Math.min(unlocked, LEVEL_MAX);
}

/** 存档版：关卡表能不能开这一关。 */
export function isLevelUnlocked(s: Save, id: number): boolean {
  return isUnlockedAt(s.unlocked, id);
}

/* ── 存储访问（唯一会碰 localStorage 的一节） ─────────────────────────── */

/**
 * 本会话内读或写抛过错的存储对象。**只丢这一份存储，不丢游戏**：之后再不碰它，读走内存替身。
 *
 * 为什么按对象记（`WeakSet`）而不是一个布尔闸门：读得到但写不进去（配额满）这种存储，一旦写失败
 * 就不该再信它的读 —— 否则本轮改动蒸发，玩家看到的是开局时那份旧进度。而闸门式的全局布尔会把
 * 测试里另塞的健康假存储一起判死。
 */
const untrusted = new WeakSet<object>();

/** 没能落进存储的最后一份序列化结果（完全没存储时也是它）。读不到存储时由它接手。 */
let memorySave: string | null = null;

/** 环境里的 `localStorage`；取不到、不可用、或已知抛过错 → `null`。 */
function ambientStorage(): StorageLike | null {
  try {
    // 顶层不能碰 `localStorage`（node 里连这个标识符都没有），只能在调用时经 globalThis 取。
    // 整段包 try 是因为「取这个属性」在某些宿主环境里本身就可能抛（沙箱化的 iframe 是其中一种），
    // 而本模块的任何一条读写都必须「最多丢存档、绝不抛」。
    const s = (globalThis as { localStorage?: StorageLike }).localStorage;
    if (typeof s?.getItem !== "function" || typeof s.setItem !== "function") return null;
    return untrusted.has(s) ? null : s;
  } catch {
    return null;
  }
}

function resolveStorage(explicit: StorageLike | null | undefined): StorageLike | null {
  if (explicit === undefined || explicit === null) return ambientStorage();
  // 已经抛过错的对象连读都不再信（显式传进来的也一样）：配额满就是这个形状 —— 读还正常、写抛，
  // 继续读它就等于把「开局时那份旧进度」当成最新的。
  return untrusted.has(explicit) ? null : explicit;
}

function readSaveRaw(st: StorageLike | null): string | null {
  if (st === null) return memorySave; // 没存储：内存那份（没写过 = null = 「没存档」）
  try {
    return st.getItem(SAVE_KEY);
  } catch {
    untrusted.add(st);
    return memorySave;
  }
}

function writeSaveRaw(st: StorageLike | null, raw: string): void {
  if (st !== null) {
    try {
      st.setItem(SAVE_KEY, raw);
      return;
    } catch {
      // 写不进去就静默（配额满 / 存储被禁用），交给下面的内存替身 —— 结算那一刀跑在 rAF 里，
      // 这里抛出异常等于把那一帧的渲染整个带走。
      untrusted.add(st);
    }
  }
  memorySave = raw;
}

/** 读存档。没有存储、存储抛错、内容垃圾 → 都得到一个合法 `Save`（可能是全默认），绝不抛。 */
export function loadSave(from?: StorageLike | null): Save {
  return parseSave(readSaveRaw(resolveStorage(from)));
}

/**
 * 存储里**到底有没有**一份存档 —— 与「有一份但内容读不出」是两件事。
 *
 * 开局需要这个区分，因为只有 `spread` 一项的两个默认值不一样：
 * `DEFAULT_SAVE.settings.spread` 是**净化器的兜底值**（就是夹紧上界 2.2，brief 的测试字面量
 * `parseSave('{"settings":{"spread":99}}') → {spread: 2.2, …}` 把它钉死了，动它等于让那条红），
 * 而 store 给新玩家的初始一眼是 1.35（`store.ts` 里那句 `spread: 1.35`）。
 * 没有这一层区分的话，**从来没存过档的新玩家会一开局就被放到 2.2**（最大间距），
 * 而第 2 关的 `lesson` 教的正是「把层间距拉大」—— 已经拉到底的滑杆没法教这一课。
 *
 * 于是规则是：**什么都没存 → 用 store 现在这套初始值；存过但读不出设置 → 用净化器的兜底 2.2**。
 * 后者是极少数路径（存档存在、能读、但里面没有合法的 settings）。
 */
export function hasSave(from?: StorageLike | null): boolean {
  return readSaveRaw(resolveStorage(from)) !== null;
}

/** 写存档。写不进去就留在内存替身里（本轮会话照常进度），绝不抛。 */
export function persistSave(s: Save, to?: StorageLike | null): void {
  writeSaveRaw(resolveStorage(to), serializeSave(s));
}

/* ── 目标卡的一次性记录 ───────────────────────────────────────────────── */

function sanitiseSeen(raw: string | null): number[] {
  if (raw === null) return [];
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const out = new Set<number>();
  for (const item of v) {
    if (typeof item === "number" && Number.isInteger(item) && item >= 1 && item <= LEVEL_MAX) out.add(item);
  }
  return [...out].sort((a, b) => a - b);
}

/** 已经看过目标卡的关卡号（升序去重）。存储不可用或内容是垃圾 → 空表（每关都弹一次卡，比永远不弹好）。 */
export function loadSeenLevels(from?: StorageLike | null): number[] {
  const st = resolveStorage(from);
  if (st === null) return [];
  let raw: string | null;
  try {
    raw = st.getItem(SEEN_KEY);
  } catch {
    untrusted.add(st);
    return [];
  }
  return sanitiseSeen(raw);
}

/**
 * 记下「这一关的目标卡已经弹过」。
 *
 * 与进度不同，这里**没有内存替身**：弹过没有是纯 UI 记账，存储写不进去的后果只是「下次进来再弹一次」，
 * 而同一会话内的重复由 `LevelIntro` 自己那份 `useRef` 挡掉（不写替身，免得测试与真实路径两份状态打架）。
 */
export function markLevelSeen(id: number, to?: StorageLike | null): void {
  if (!Number.isInteger(id) || id < 1 || id > LEVEL_MAX) return;
  const st = resolveStorage(to);
  if (st === null) return;
  const cur = loadSeenLevels(st);
  if (cur.includes(id)) return; // 已经记着就不必再写一次盘
  cur.push(id);
  cur.sort((a, b) => a - b);
  try {
    st.setItem(SEEN_KEY, JSON.stringify(cur));
  } catch {
    untrusted.add(st);
  }
}

/** 这一关的目标卡是不是首次进入。 */
export function hasLevelSeen(id: number, from?: StorageLike | null): boolean {
  return loadSeenLevels(from).includes(id);
}
