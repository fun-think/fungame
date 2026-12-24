import { describe, it, expect } from "vitest";
import {
  FATAL_BURST_DISTINCT,
  FATAL_BURST_WINDOW_MS,
  FATAL_LEDGER_CAP,
  FATAL_PERSIST_MS,
  FATAL_REPEAT_GAP_MS,
  type FatalSignal,
  createFatalLedger,
  fatalSignatureOf,
  isFatalHalted,
  markFatalHalted,
  noteFatal,
} from "../../state/fatalLedger";

/**
 * 未捕获异常判据的算术（Task 20 评审 I1：`useFrame` / three 内部抛错时**没有一张卡**，
 * 画面停在最后一帧而 HUD 的分数与步数照涨）。
 *
 * 这里钉的是**判据本身**：什么算致命、什么算噪声、什么时候定罪。接线（`window` 监听挂在哪、
 * 摘没摘、`useGameLoop` 有没有查那只闩、`main.tsx` 有没有把边界套上）不在这里 —— 本文件在
 * `environment: "node"` 下跑，没有 DOM 也没有 rAF，接线由 `src/test/wiring.test.ts`（读源码的机检）
 * 与浏览器实测一起钉。
 *
 * ## 「根因 = 抛出位置」，message 不参与（收尾轮 Important 1，本文件一半的用例在钉这一条）
 *
 * 上一轮把 message 放进了根因键，于是「每帧换一个 message」的抛错每帧都是一个新根因：同一台机器、
 * 同一个抛点、同样 500ms 自愈，message 固定那一次无事，带计数器那一次 410ms 出卡且再也不回来
 * （`task-20-rereview2.md`）。所以两条判据现在都按**栈顶帧**归位，本文件因此分成三组来钉：
 *
 * 1. **同一个位置换 message ⇒ 仍然只有一个根因**（判据 A 不许定罪），且**同一个位置换 message 的真坏帧
 *    仍然会在 2500ms 被定罪**（判据 B 也不许看不见它）—— 两条必须共用同一个根因定义，只改一条会把
 *    这一类真致命修成永久隐身。
 * 2. **不同位置 ⇒ 判据 A 照旧定罪**，哪怕三条 message 一字不差（去重不许是靠 message 撑起来的）。
 * 3. **拿不到栈的那一类**（`throw "字符串"` / `throw { message }` / 只有 `ErrorEvent.message`）
 *    故意按**归一化后的文案骨架**归位：换下标、换计数器、换引号里的 key 都算同一个根因，
 *    文案真不同才算两个。方向偏保守（宁可少判一次，也不让自愈抖动黑屏）。
 *
 * 三条最要紧的老账照钉：一条每帧重放的坏异常**不许**在第一个坏帧定罪；一次孤立异常**永不**定罪；
 * 归因不到游戏头上的一律不记账。
 */

const ORIGIN = "http://localhost:5221";
/** 一个「同源脚本里抛出来的真异常」默认的那个抛点（栈顶帧）。 */
const FRAME_A = "at GemField (http://localhost:5221/src/three/GemField.tsx:210:7)";

/** 一个「同源脚本里抛出来的真异常」—— 浏览器会给出 message + filename + 带栈的 Error。 */
function ownError(message: string, at = FRAME_A): FatalSignal {
  const err = new Error(message);
  err.stack = `Error: ${message}\n    ${at}\n    at loop (http://localhost:5221/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js:17549:3)`;
  return { message: `Uncaught Error: ${message}`, filename: `${ORIGIN}/src/three/GemField.tsx`, reason: err, origin: ORIGIN };
}

/** **同一个**抛点、第 `n` 条换了样子的 message（Important 1 那类噪声的形状）。 */
function sameSiteVaryingMessage(n: number): FatalSignal {
  return ownError(`__probe__ jitter #${n} at ${(1234.5 + n).toFixed(3)}`);
}

/** 第 `i` 个**互不相同**的抛点（文案可以完全一样 —— 位置才是根因）。 */
function siteError(i: number, message = "同一个文案"): FatalSignal {
  return ownError(message, `at thrower${i} (http://localhost:5221/src/three/GemField.tsx:${300 + i}:${i})`);
}

const site = (s: FatalSignal): string => {
  const call = fatalSignatureOf(s);
  if (call.kind === "ignored") throw new Error(`本该记账，却判成忽略：${call.why}`);
  return call.site;
};
const ignored = (s: FatalSignal): string => {
  const call = fatalSignatureOf(s);
  if (call.kind === "fatal") throw new Error(`本该忽略，却记成致命：${call.site}`);
  return call.why;
};

/** 每 `step` 毫秒重放同一个根因，走到 `until` 为止；返回定罪那一刻的时刻（没定就 `null`）。 */
function replay(ledger: ReturnType<typeof createFatalLedger>, rootCause: string, from: number, until: number, step: number): number | null {
  for (let t = from; t <= until; t += step) if (noteFatal(ledger, rootCause, t)) return t;
  return null;
}

describe("判据 A：窗内的**不同抛出位置**个数（不是条数，也不是 message 的个数）", () => {
  it("同一条堆栈每帧重放 1 秒（60fps = 60 条）只算一个根因，不定罪", () => {
    const l = createFatalLedger();
    const s = site(ownError("boom"));
    const fired = replay(l, s, 0, FATAL_BURST_WINDOW_MS, 1000 / 60);
    expect(fired, "按次数计的判据会在第一个坏帧就定罪").toBeNull();
    expect(l.entries.size).toBe(1);
    expect(l.entries.get(s)?.count).toBeGreaterThan(50);
  });

  it("同一个位置每帧换一个 message（61 条各不相同）仍然只算**一个**根因 ——  Important 1 的回归", () => {
    // 这一条就是上一轮那个洞本身：键里带上 message 时，第三条（999ms 窗内的第三帧）就会定罪，
    // 60fps 的机器上约是 50ms 的自愈抖动换掉一局能打的游戏。
    const l = createFatalLedger();
    for (let t = 0, n = 0; t <= FATAL_BURST_WINDOW_MS; t += 1000 / 60, n++) {
      expect(noteFatal(l, site(sameSiteVaryingMessage(n)), t), `第 ${Math.round(t)}ms（第 ${n} 条 message）就定罪了`).toBe(false);
    }
    expect(l.entries.size, "换 message 不该多出账本格子").toBe(1);
    expect(l.tripped).toBe(false);
  });

  it("两个不同位置落在同一秒里不定罪（页面还在，只是被打扰了）", () => {
    const l = createFatalLedger();
    expect(noteFatal(l, site(siteError(1)), 0)).toBe(false);
    expect(noteFatal(l, site(siteError(2)), 400)).toBe(false);
  });

  it("第三个不同位置进窗 → 当场定罪（三个子系统在同一秒里各抛一次 = 状态已经烂了）", () => {
    const l = createFatalLedger();
    noteFatal(l, site(siteError(1)), 0);
    noteFatal(l, site(siteError(2)), 500);
    expect(noteFatal(l, site(siteError(3)), 900)).toBe(true);
    expect(l.tripped).toBe(true);
  });

  it("三条 message 一字不差、只有位置不同 → 照样定罪（去重不是靠 message 撑起来的）", () => {
    const l = createFatalLedger();
    const a = site(siteError(1, "Cannot read properties of undefined"));
    const b = site(siteError(2, "Cannot read properties of undefined"));
    const c = site(siteError(3, "Cannot read properties of undefined"));
    expect(new Set([a, b, c]).size, "三个位置必须给出三个不同的键").toBe(3);
    noteFatal(l, a, 0);
    noteFatal(l, b, 300);
    expect(noteFatal(l, c, 600)).toBe(true);
  });

  it("窗是**滑动的**：三个位置摊到 2 秒里（每个都不进同一条 1 秒窗）不算突发", () => {
    const l = createFatalLedger();
    expect(noteFatal(l, site(siteError(1)), 0)).toBe(false);
    expect(noteFatal(l, site(siteError(2)), 700)).toBe(false);
    // 第三个到来时第一个已经出窗 400ms（1400 - 0 = 1400 > FATAL_BURST_WINDOW_MS），窗里只剩两个
    expect(noteFatal(l, site(siteError(3)), 1400)).toBe(false);
  });

  it("同一条突发里同一个位置重复出现不额外计数", () => {
    const l = createFatalLedger();
    noteFatal(l, site(siteError(1)), 0);
    noteFatal(l, site(siteError(1)), 100); // 重放，不是第二个根因
    noteFatal(l, site(siteError(2)), 200);
    expect(noteFatal(l, site(siteError(2)), 300)).toBe(false); // 窗内仍然只有两个位置
  });
});

describe("判据 B：同一个抛出位置**连续**重放多久才算坏掉的循环", () => {
  it("每帧重放的同一异常在 2500ms 那一刻定罪（不多不少）", () => {
    const l = createFatalLedger();
    const s = site(ownError("drawElements is not a function"));
    for (let t = 0; t < FATAL_PERSIST_MS; t += 16) {
      expect(noteFatal(l, s, t), `第 ${t}ms 就定罪了`).toBe(false);
    }
    expect(noteFatal(l, s, FATAL_PERSIST_MS)).toBe(true);
  });

  it("同一个位置每帧换 message 的真坏帧，也照样在 2500ms 定罪（判据 B 用的是同一个根因定义）", () => {
    // 只把判据 A 改成按位置、B 还留在 message 上的话，这一类会**两头落空**：A 只看到一个位置，
    // B 每条都是新键、`count` 永远是 1 ⇒ 一条真的坏掉的渲染循环永远不出卡。
    const l = createFatalLedger();
    for (let t = 0, n = 0; t < FATAL_PERSIST_MS; t += 16, n++) {
      expect(noteFatal(l, site(sameSiteVaryingMessage(n)), t), `第 ${t}ms 就定罪了`).toBe(false);
    }
    expect(l.entries.size).toBe(1);
    expect(noteFatal(l, site(sameSiteVaryingMessage(9999)), FATAL_PERSIST_MS)).toBe(true);
  });

  it("一次孤立的异常永不定罪：哪怕一小时后再看它", () => {
    const l = createFatalLedger();
    expect(noteFatal(l, site(ownError("一次性的")), 0)).toBe(false);
    // 之后没有任何新观测 ⇒ 判据 B 的钟根本没人在走（`count >= 2` 是硬条件）
    expect(noteFatal(l, site(siteError(9, "别的、一次性")), 3_600_000)).toBe(false);
    expect(l.tripped).toBe(false);
  });

  it("同一异常隔 10 秒各抛一次，抛满一分钟也不定罪（断过链就从 runStart 重数）", () => {
    const l = createFatalLedger();
    const s = site(ownError("偶发"));
    let fired: number | null = null;
    for (let t = 0; t <= 60_000 && fired === null; t += FATAL_PERSIST_MS * 4) fired = noteFatal(l, s, t) ? t : null;
    expect(fired).toBeNull();
    expect(l.entries.get(s)?.count).toBeGreaterThan(3); // 确实记了很多次，只是每次都不连续
  });

  it("每 1500ms 重放一次（超过 FATAL_REPEAT_GAP_MS）持续 20 秒：不算连续，不定罪", () => {
    const l = createFatalLedger();
    const s = site(ownError("慢速偶发"));
    const fired = replay(l, s, 0, 20_000, FATAL_REPEAT_GAP_MS + 500);
    expect(fired).toBeNull();
  });

  it("每 900ms 重放一次（没断链）到 2500ms 定罪 —— 「还在继续抛」这件事本身是判据", () => {
    const l = createFatalLedger();
    const s = site(ownError("半死不活"));
    const fired = replay(l, s, 0, 5_000, FATAL_REPEAT_GAP_MS - 100);
    expect(fired).not.toBeNull();
    expect(fired).toBeGreaterThanOrEqual(FATAL_PERSIST_MS);
  });

  it("重放中途好了就翻篇：连续段不留下任何能攒够的东西", () => {
    const l = createFatalLedger();
    const s = site(ownError("自愈的抖动"));
    replay(l, s, 0, 1000, 16); // 抖了 1 秒
    expect(noteFatal(l, s, 60_000)).toBe(false); // 之后再没出现，回来一次也不算
    expect(l.tripped).toBe(false);
  });
});

describe("判据的边界条件", () => {
  it("定罪之后粘住：后面的每一条都只返回 false（卡片已经在屏幕上，余震不再改判）", () => {
    const l = createFatalLedger();
    noteFatal(l, site(siteError(1)), 0);
    noteFatal(l, site(siteError(2)), 10);
    expect(noteFatal(l, site(siteError(3)), 20)).toBe(true);
    expect(noteFatal(l, site(siteError(4)), 30)).toBe(false);
    expect(noteFatal(l, site(siteError(1)), 99_000)).toBe(false);
    expect(l.tripped).toBe(true);
  });

  it("坏时钟（NaN / Infinity）一个字节都不写，也不定罪", () => {
    const l = createFatalLedger();
    expect(noteFatal(l, "x", Number.NaN)).toBe(false);
    expect(noteFatal(l, "x", Number.POSITIVE_INFINITY)).toBe(false);
    expect(l.entries.size).toBe(0);
  });

  it("账本不超过 FATAL_LEDGER_CAP（键换成位置之后基本摸不到，这条是兜底）", () => {
    const l = createFatalLedger();
    for (let i = 0; i < FATAL_LEDGER_CAP + 10; i++) {
      // 每条都得走自己的时刻，否则判据 A 会在第三条就把账本钉死
      expect(noteFatal(l, `site-${i}`, i * 5_000)).toBe(false);
    }
    expect(l.entries.size).toBe(FATAL_LEDGER_CAP);
    expect(l.entries.has("site-0")).toBe(false); // 这些键每 5 秒见一次，最久没见到的就是最早那条
    expect(l.entries.has(`site-${FATAL_LEDGER_CAP + 9}`)).toBe(true);
  });

  it("账本满了踢的是**最久没再见到**那条，不是插入最早那条（热点位置不能被打回新根因）", () => {
    const l = createFatalLedger();
    // hot **插得最早**（FIFO 的踢法第一个就踢它），但它是**最后被再见到**的那条 ⇒ 只有 LRU 会留下它。
    // 顺序很要紧：先插 hot，再灌 63 条冷的（每 5 秒一条，判据 A 不参与），最后再见到 hot 一次。
    const hot = site(ownError("还在每帧重放的热点"));
    expect(noteFatal(l, hot, 1_000)).toBe(false);
    for (let i = 0; i < FATAL_LEDGER_CAP - 1; i++) expect(noteFatal(l, `cold-${i}`, (i + 1) * 5_000)).toBe(false);
    expect(noteFatal(l, hot, FATAL_LEDGER_CAP * 5_000)).toBe(false); // 又见到它 ⇒ 它是最新的格子
    expect(l.entries.size).toBe(FATAL_LEDGER_CAP);
    expect(noteFatal(l, "newcomer", (FATAL_LEDGER_CAP + 1) * 5_000)).toBe(false);
    expect(l.entries.size).toBe(FATAL_LEDGER_CAP);
    expect(l.entries.has(hot), "热点位置被踢掉就等于它的 runStart 被打回去、判据 B 重新数").toBe(true);
    expect(l.entries.has("newcomer")).toBe(true);
    expect(l.entries.has("cold-0")).toBe(false); // 最久没再见到的是它
  });

  it("新账本从零开始（判据是每只挂载一次的看门狗自己拿着一份，同 createPerfWatch 的规矩）", () => {
    const l = createFatalLedger();
    expect(l.entries.size).toBe(0);
    expect(l.tripped).toBe(false);
  });

  it("常量本身：突发 3 个 / 1 秒，持续 2.5 秒，断链 1 秒 —— 且 2.5 秒与 fxLogic.FPS_CONFIRM_MS 同数", () => {
    // 「一条每帧重放的坏循环必须**能**走到定罪」这件事全靠下面这组不等式；把它们写反，判据 B 就是死代码
    expect(FATAL_BURST_DISTINCT).toBe(3);
    expect(FATAL_BURST_WINDOW_MS).toBe(1000);
    expect(FATAL_PERSIST_MS).toBe(2500);
    expect(FATAL_REPEAT_GAP_MS).toBe(1000);
    expect(FATAL_REPEAT_GAP_MS).toBeGreaterThan(100); // 至少容得下 10fps 的帧距，慢机器的重放不该被当成断链
    expect(FATAL_REPEAT_GAP_MS).toBeLessThan(FATAL_PERSIST_MS); // 否则连续段永远攒不到 2500ms
  });
});

describe("归因：什么噪声连账都记不上，以及记上账的那个键长什么样", () => {
  it("真·同源异常记账，键是**栈顶帧**，message 一个字都不进键", () => {
    const call = fatalSignatureOf(ownError("boom"));
    expect(call.kind).toBe("fatal");
    if (call.kind !== "fatal") return;
    expect(call.site).toContain("GemField.tsx:210:7"); // 栈顶，而不是第二条那条 fiber 的 loop 帧
    expect(call.site).not.toContain("boom");
    expect(call.site).not.toContain("events-e51d7528"); // 完整栈不进键：它会随源码改动一路变
  });

  it("同一个位置两次给出**同一个**键（判据 A 的去重与判据 B 的连续段都靠这一条）", () => {
    expect(site(ownError("boom"))).toBe(site(ownError("boom")));
    // 换 message 不换位置 ⇒ 还是同一个根因（上一轮就是这条不成立才把阈值打穿的）
    expect(site(ownError("boom"))).toBe(site(ownError("bang")));
    expect(site(sameSiteVaryingMessage(1))).toBe(site(sameSiteVaryingMessage(2)));
  });

  it("位置不同就是两个根因，message 相同也一样", () => {
    expect(site(siteError(1, "same"))).not.toBe(site(siteError(2, "same")));
  });

  it("真·跨域脱敏（`Script error.` + error 为 null + filename 空）不记账", () => {
    // 形状按规范：跨源脚本的报错被抹成 message="Script error."，`ErrorEvent.error` 为 null
    expect(ignored({ message: "Script error.", filename: "", reason: null, origin: ORIGIN })).toContain("跨域");
    expect(ignored({ message: "Script error", filename: "", reason: null, origin: ORIGIN })).toContain("跨域");
    expect(ignored({ message: "Script error from a cross-origin script.", filename: "", reason: null, origin: ORIGIN })).toContain("跨域");
    expect(ignored({ message: "failed to load cross-origin script", filename: "", reason: null, origin: ORIGIN })).toContain("跨域");
  });

  it("`Script error.` 那句文案 + **带着整条自家栈的真 Error** ⇒ 记账（豁免不能只看文案）", () => {
    // 上一轮 Minor 4：构建产物哪天换到跨域源 / 内嵌 webview 里跑，每条真致命都会长成这个样子。
    // 按文案豁免 = 永久忽略 = 画面停死而心跳照涨、连一句 warn 都不重复留。
    const err = new Error("genuine from own bundle but message reads opaque");
    err.stack = `Error: genuine from own bundle but message reads opaque\n    ${FRAME_A}`;
    const call = fatalSignatureOf({ message: "Script error.", filename: "", reason: err, origin: ORIGIN });
    expect(call.kind).toBe("fatal");
    if (call.kind !== "fatal") return;
    expect(call.site).toContain("GemField.tsx:210:7");
    expect(call.site).not.toContain("opaque"); // 键是位置，与那句被抹平的文案无关
  });

  it("`cross-origin` 那句文案也一样：抠得到栈顶帧就记账，抠不到就还是豁免", () => {
    const err = new Error("boom");
    err.stack = `Error: boom\n    ${FRAME_A}`;
    expect(fatalSignatureOf({ message: "failed to load cross-origin script", filename: "", reason: err, origin: ORIGIN }).kind).toBe("fatal");
    expect(fatalSignatureOf({ message: "failed to load cross-origin script", filename: "", reason: null, origin: ORIGIN }).kind).toBe("ignored");
  });

  it("ResizeObserver 循环的浏览器通知不记账（`<Canvas>` 正在用 ResizeObserver 量容器，这条在这里真会到）", () => {
    expect(ignored({ message: "ResizeObserver loop completed with undelivered notifications.", filename: `${ORIGIN}/x`, reason: null, origin: ORIGIN }))
      .toContain("ResizeObserver");
    expect(ignored({ message: "ResizeObserver loop limit exceeded.", filename: `${ORIGIN}/x`, reason: null, origin: ORIGIN })).toContain("ResizeObserver");
  });

  it("那句通知偶尔带着**真 Error 值**（有栈）时仍然不记账 —— 它不是应用 `throw` 出来的", () => {
    const err = new Error("ResizeObserver loop completed with undelivered notifications.");
    err.stack = `Error: ResizeObserver loop completed with undelivered notifications.\n    ${FRAME_A}`;
    expect(
      ignored({ message: "ResizeObserver loop completed with undelivered notifications.", filename: `${ORIGIN}/x`, reason: err, origin: ORIGIN }),
    ).toContain("ResizeObserver");
  });

  it("既没有 message 也没有可归因的抛值（`throw undefined` / `reject()`）不记账", () => {
    expect(ignored({ message: "", filename: `${ORIGIN}/x`, reason: undefined, origin: ORIGIN })).toContain("没有");
    expect(ignored({ message: "", filename: `${ORIGIN}/x`, reason: 42, origin: ORIGIN })).toContain("没有");
  });

  it("有 message 但没有抛值时，只认**本站**脚本：别处的（chrome-extension://）不记账", () => {
    expect(site({ message: "Uncaught TypeError: x is not a function", filename: `${ORIGIN}/src/ui/Hud.tsx`, reason: undefined, origin: ORIGIN }))
      .toContain("Hud.tsx");
    expect(ignored({ message: "Uncaught TypeError: x", filename: "chrome-extension://abcdef/content.js", reason: undefined, origin: ORIGIN }))
      .toContain("本站");
    expect(ignored({ message: "Uncaught TypeError: x", filename: "", reason: undefined, origin: ORIGIN })).toContain("本站");
  });

  it("根相对路径的 filename 也算本站（同源的同一种写法）", () => {
    expect(site({ message: "Uncaught Error: y", filename: "/src/three/Effects.tsx", reason: undefined, origin: ORIGIN })).toContain("Effects.tsx");
  });

  it("栈里**没有 `Name: message` 头行**时取第一帧（两个不同抛点不许并成一个根因）", () => {
    // 手工设过 stack 的跨 realm Error / 非 V8 引擎的栈都没有头行。旧写法从第 1 行起找 `at `，
    // 于是两条都只剩下面那条共同的 fiber 帧 ⇒ 并成一个键，一次真三连崩盘被从 1 秒拖到 2.5 秒。
    const fiber = "at loop (http://localhost:5221/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js:17549:3)";
    const headless = (first: string): FatalSignal => ({
      message: "",
      filename: `${ORIGIN}/src/three/GemField.tsx`,
      reason: { name: "TypeError", message: "same message", stack: `    ${first}\n    ${fiber}` },
      origin: ORIGIN,
    });
    const a = site(headless("at pick (http://localhost:5221/src/three/Picker.tsx:88:5)"));
    const b = site(headless("at spread (http://localhost:5221/src/three/GemField.tsx:400:9)"));
    expect(a).not.toBe(b);
    expect(a).toContain("Picker.tsx:88:5"); // 取的是第一帧，不是第二条
  });

  it("拿不到栈的抛值按**归一化文案**归位：换下标/换计数算一个根因，文案真不同算两个", () => {
    const stackless = (message: string): FatalSignal => ({
      message: "",
      filename: `${ORIGIN}/src/three/Effects.tsx`,
      reason: { message }, // 有 message、没有 stack ⇒ 只能按文案归位
      origin: ORIGIN,
    });
    expect(site(stackless("Cannot read properties of undefined (reading '57')"))).toBe(
      site(stackless("Cannot read properties of undefined (reading '58')")),
    );
    expect(site(stackless("bad slot #3 at 0x7ffeca40"))).toBe(site(stackless("bad slot #12 at 0x7ffeca9f")));
    expect(site(stackless("槽位不够"))).not.toBe(site(stackless("格子为空")));
  });

  it("跨 realm 的 Error（过不了 `instanceof Error`）靠鸭子类型照样记账", () => {
    const duck = { name: "TypeError", message: "ducked", stack: "TypeError: ducked\n    at Somewhere (blob:other:1:1)" };
    expect(site({ message: "", filename: "", reason: duck, origin: ORIGIN })).toContain("at Somewhere (blob:other:1:1)");
  });

  it("`unhandledrejection` 的形状（只有 reason，没有 message / filename）：有可归因内容就记账", () => {
    const err = new Error("request aborted");
    err.stack = "AbortError: request aborted\n    at pick (http://localhost:5221/src/three/Picker.tsx:88:5)";
    expect(site({ message: "", filename: "", reason: err, origin: ORIGIN })).toContain("Picker.tsx:88:5");
    expect(ignored({ message: "", filename: "", reason: "   ", origin: ORIGIN })).toContain("没有");
  });

  it("字符串形状的抛值也记账（React 的 throw 不要求是 Error）", () => {
    expect(site({ message: "", filename: "", reason: "坏掉了", origin: ORIGIN })).toBe("string|坏掉了");
  });
});

/**
 * **必须排在文件最后**：`halted` 是模块级单向闩（那正是「定罪之后只有刷新能复位」的实现），
 * 而 vitest 在同一文件里共享模块实例 —— 与 `fxLogic.test.ts` 里「降级标志的一次性语义」那条同样的规矩。
 */
describe("停表闩的一次性语义", () => {
  it("没按过时是 false；第一次 mark 返回 true 并置位；之后每次都是 false 且不会翻回去", () => {
    expect(isFatalHalted()).toBe(false);
    expect(markFatalHalted()).toBe(true);
    expect(isFatalHalted()).toBe(true);
    expect(markFatalHalted()).toBe(false);
    expect(isFatalHalted()).toBe(true);
  });
});
