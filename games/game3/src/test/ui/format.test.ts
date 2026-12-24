import { describe, it, expect } from "vitest";
import { clampPct, fmt, objectiveView } from "../../ui/format";
import { LEVELS, type Objective } from "../../game/levels";
import { emptyTally, type RunTally } from "../../game/objectives";

/** `objectiveView` 的 `nameOf` 注入点：测试里不 import `three/gems`（那会拉整个 three 进 node）。 */
const NAMES = ["方晶", "棱晶", "八面", "圆晶", "环晶", "锥晶"];
const nameOf = (t: number): string => NAMES[t] ?? `类型 ${t}`;

const tally = (over: Partial<RunTally> = {}): RunTally => ({ ...emptyTally(6), ...over });

describe("fmt 千分位", () => {
  it("brief 钉的那一条", () => {
    expect(fmt(12000)).toBe("12,000");
  });

  it("整数带位与不带位的边界", () => {
    expect(fmt(0)).toBe("0");
    expect(fmt(999)).toBe("999");
    expect(fmt(1000)).toBe("1,000");
    expect(fmt(6500)).toBe("6,500");
    expect(fmt(28000)).toBe("28,000");
  });

  it("负数与小数：分隔符固定 en-US，不跟宿主 locale 漂", () => {
    expect(fmt(-12000)).toBe("-12,000");
    // 千分位逗号 + 小数点句点：de-DE 会写成 "1.234.567,891"，这条就是钉住「不漂」
    expect(fmt(1234567.891)).toBe("1,234,567.891");
    expect(fmt(1234.5)).toBe("1,234.5");
  });

  it("非有限值不抛（分数域里不会出现，坏了也只是难看不是崩）", () => {
    expect(fmt(Number.NaN)).toBe("NaN");
  });
});

describe("clampPct 进度百分比", () => {
  it("夹在 [0, 100] 并取整", () => {
    expect(clampPct(0)).toBe(0);
    expect(clampPct(0.5)).toBe(50);
    expect(clampPct(0.4876)).toBe(49);
    expect(clampPct(1)).toBe(100);
    expect(clampPct(3)).toBe(100); // 超量完成不许画出 300% 的条
    expect(clampPct(-0.3)).toBe(0); // 坏 tally 不许倒着长
  });

  it("非有限值算 0（否则 width: NaN% 会被 CSS 丢掉，条子从此停在旧宽度上）", () => {
    expect(clampPct(Number.NaN)).toBe(0);
    expect(clampPct(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampPct(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it("≥99.5% 舍入到 100（显示与达成是两回事：判据在 progressOf，不在百分比文本上）", () => {
    expect(clampPct(0.9949)).toBe(99);
    expect(clampPct(0.995)).toBe(100);
  });
});

describe("objectiveView 五类目标全覆盖", () => {
  it("clearAny", () => {
    const v = objectiveView({ kind: "clearAny", n: 25 }, tally({ clearedAny: 12 }), nameOf);
    expect(v.label).toBe("消除任意方块");
    expect(v.progress).toBe("12/25");
    expect(v.have).toBe(12);
    expect(v.need).toBe(25);
    expect(v.types).toEqual([]); // 「任意」没有颜色可标
    expect(v.ratio).toBeCloseTo(12 / 25, 10);
    expect(v.aria).toBe("消除任意方块 12/25");
  });

  it("clearAny 超量完成：数字夹紧到需求，进度照旧是达成", () => {
    const v = objectiveView({ kind: "clearAny", n: 25 }, tally({ clearedAny: 40 }), nameOf);
    expect(v.progress).toBe("25/25");
    expect(v.have).toBe(25);
    expect(v.ratio).toBe(1);
  });

  it("clearType 带上宝石中文名与类型 id（HUD 用它取色块）", () => {
    const t = tally({ clearedByType: [7, 0, 0, 0, 0, 0] });
    const v = objectiveView({ kind: "clearType", type: 0, n: 30 }, t, nameOf);
    expect(v.label).toBe("消除方晶");
    expect(v.types).toEqual([0]);
    expect(v.progress).toBe("7/30");
    expect(v.aria).toBe("消除方晶 7/30");
    // 第 2 关的目标类型是 0（方晶），这里顺手确认 nameOf 与 tally 的下标口径一致
    const none = objectiveView({ kind: "clearType", type: 5, n: 30 }, tally(), nameOf);
    expect(none.progress).toBe("0/30");
    expect(none.ratio).toBe(0);
  });

  it("clearEach 看最慢的一种，色块把每一种都列出来", () => {
    const obj: Objective = { kind: "clearEach", types: [0, 1, 2], n: 20 };
    const v = objectiveView(obj, tally({ clearedByType: [12, 8, 20] }), nameOf);
    expect(v.label).toBe("每种各消除");
    expect(v.have).toBe(8); // min(12, 8, 20)
    expect(v.progress).toBe("8/20");
    expect(v.types).toEqual([0, 1, 2]);
    expect(v.ratio).toBeCloseTo(0.4, 10);
    expect(v.aria).toBe("方晶、棱晶、八面 各 20，最慢的一种 8");
  });

  it("clearEach 的空 types 是坏关卡数据：数字不许变成 Infinity/20", () => {
    const v = objectiveView({ kind: "clearEach", types: [], n: 20 }, tally(), nameOf);
    expect(v.have).toBe(0);
    expect(v.progress).toBe("0/20");
    // ratio 仍归 progressOf 说了算（min() 空参数 → Infinity → 判「已达成」）：显示与判据分开，
    // 这条断言的意义是「哪天有人想当然把两者合并，这里立刻红」。
    expect(v.ratio).toBe(1);
  });

  it("shells", () => {
    const v = objectiveView({ kind: "shells", n: 6 }, tally({ brokenShells: 3 }), nameOf);
    expect(v.label).toBe("破除封锁壳");
    expect(v.progress).toBe("3/6");
    expect(v.types).toEqual([]);
    expect(v.ratio).toBeCloseTo(0.5, 10);
  });

  it("score 走 fmt（分数是五类里唯一会上千分位的）", () => {
    const v = objectiveView({ kind: "score", n: 12000 }, tally({ score: 3600 }), nameOf);
    expect(v.label).toBe("累计分数");
    expect(v.progress).toBe("3,600/12,000");
    expect(v.ratio).toBeCloseTo(0.3, 10);
    // tally.score 理论上带小数（lineScore 是整数乘 coefficient，1.1/1.35 之类会出 .5）→ 显示取整
    expect(objectiveView({ kind: "score", n: 12000 }, tally({ score: 3600.5 }), nameOf).progress).toBe("3,600/12,000");
  });

  it("坏 tally（负数 / NaN）不但不崩，也不写出 NaN 或负数", () => {
    expect(objectiveView({ kind: "clearAny", n: 25 }, tally({ clearedAny: -7 }), nameOf).progress).toBe("0/25");
    expect(objectiveView({ kind: "clearAny", n: 25 }, tally({ clearedAny: Number.NaN }), nameOf).progress).toBe("0/25");
    expect(objectiveView({ kind: "shells", n: 6 }, tally({ brokenShells: Number.NaN }), nameOf).have).toBe(0);
  });

  it("nameOf 越界给可读兜底，不写 undefined", () => {
    const v = objectiveView({ kind: "clearType", type: 99, n: 10 }, tally(), nameOf);
    expect(v.label).toBe("消除类型 99");
  });
});

describe("关卡表与目标行对得上", () => {
  const KINDS: readonly Objective["kind"][] = ["clearAny", "clearType", "clearEach", "shells", "score"];

  it("六关的目标把五类目标全覆盖（少一类就说明 HUD 少了一种画法，或在表里被删了）", () => {
    const used = new Set<Objective["kind"]>();
    for (const level of LEVELS) for (const obj of level.targets) used.add(obj.kind);
    for (const kind of KINDS) expect(used.has(kind)).toBe(true);
  });

  it("每一关每一条目标都能渲染成一行有内容的文字", () => {
    for (const level of LEVELS) {
      const t = tally();
      for (const obj of level.targets) {
        const v = objectiveView(obj, t, nameOf);
        expect(v.label.length).toBeGreaterThan(0);
        expect(v.label).not.toContain("undefined");
        expect(v.aria).not.toContain("undefined");
        // 「已消/需求」：两组千分位数字，中间一个斜杠
        expect(v.progress).toMatch(/^\d[\d,]*\/\d[\d,]*$/);
        expect(v.ratio).toBeGreaterThanOrEqual(0);
        expect(v.ratio).toBeLessThanOrEqual(1);
        for (const ty of v.types) expect(ty).toBeLessThan(level.typeCount);
      }
    }
  });

  it("目标类型 id 落在关卡的 typeCount 内（否则 HUD 的色块会取到 undefined 的颜色）", () => {
    for (const level of LEVELS) {
      for (const obj of level.targets) {
        const types = obj.kind === "clearType" ? [obj.type] : obj.kind === "clearEach" ? obj.types : [];
        for (const ty of types) expect(ty).toBeLessThan(level.typeCount);
      }
    }
  });
});
