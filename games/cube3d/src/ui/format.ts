/**
 * HUD 的纯格式化层（Task 16）。
 *
 * 这里只有「数字 / 目标 → 字符串」的算术，**不 import three、不 import React、不碰 store**：
 * 目标行是 HUD 唯一容易写错的地方（`Objective` 是五路判别联合，`switch` 少写一路就会静默少一行），
 * 所以把它抽成函数并在 `src/test/ui/format.test.ts` 里逐类钉住，而不是埋在 JSX 里靠眼睛验收。
 */
import type { Objective } from "../game/levels";
import { type RunTally, progressOf } from "../game/objectives";

/**
 * 千分位（spec §8 的分数显示）。
 *
 * 走 `toLocaleString("en-US")`：固定 en-US 而不是 `undefined`（=运行环境 locale），因为中文 locale 下
 * 分数仍要写成 `12,000` 这种游戏惯例，而且测试得是确定的。小数按 `Intl` 默认最多保留 3 位
 * （`fmt(1234.5678)` → `"1,234.568"`）—— 分数与目标计数都是整数，这条只会碰到理论值。
 */
export function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

/**
 * 百分比整数，夹在 [0, 100]，非有限值（NaN / ±Infinity）一律算 0。
 *
 * 三处共用：进度条 `width`、`aria-valuenow`、行尾的 `48%`。不做 NaN 兜底的话，一个坏比值会同时写出
 * `width: NaN%`（CSS 丢掉这条声明，进度条从此停在**上一次**的宽度上）和 `aria-valuenow="NaN"`。
 */
export function clampPct(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0;
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}

/** 一条目标行的渲染数据。`ratio` 的唯一权威是 `objectives.progressOf`（这里绝不另算一份）。 */
export interface ObjectiveView {
  /** 行首文字，如「消除任意方块」；含宝石名的那类由 `nameOf` 提供名字 */
  label: string;
  /** 已有量，夹在 [0, need]（超量完成不显示 37/30 这种） */
  have: number;
  need: number;
  /** 0..1，来自 `progressOf` */
  ratio: number;
  /** 要上色块的宝石类型 id；「任意 / 破壳 / 分数」三类是空数组（没有颜色可标） */
  types: readonly number[];
  /** 「已消/需求」，如 `12/30`、`3,600/12,000` */
  progress: string;
  /** 无障碍整句（进度条的 `aria-label`） */
  aria: string;
}

/** 夹紧后用于显示的「已有量」；负数（坏 tally）算 0。 */
function shown(have: number, need: number): number {
  if (!Number.isFinite(have) || have <= 0) return 0;
  return Math.min(need, Math.floor(have));
}

/**
 * 一条目标 → 显示数据。五类 `Objective` 全部覆盖：函数签名带返回类型且 `switch` 没有 `default`，
 * 联合里再加新成员时这里会以 TS2366（缺少结尾 return）**编译失败** —— 目标行不许静默少一类。
 *
 * @param nameOf 类型 id → 中文名（`GEM_KINDS[t].name`）。传进来而不是在这里 import `three/gems`，
 *               为的是本模块留在 node 里就能测（`gems.ts` 会拉整个 three）。
 */
export function objectiveView(
  obj: Objective,
  tally: RunTally,
  nameOf: (type: number) => string,
): ObjectiveView {
  const ratio = progressOf(obj, tally);
  const line = (have: number, need: number): string => `${fmt(have)}/${fmt(need)}`;
  switch (obj.kind) {
    case "clearAny": {
      const have = shown(tally.clearedAny, obj.n);
      return {
        label: "消除任意方块",
        have,
        need: obj.n,
        ratio,
        types: [],
        progress: line(have, obj.n),
        aria: `消除任意方块 ${line(have, obj.n)}`,
      };
    }
    case "clearType": {
      const name = nameOf(obj.type);
      const have = shown(tally.clearedByType[obj.type] ?? 0, obj.n);
      return {
        label: `消除${name}`,
        have,
        need: obj.n,
        ratio,
        types: [obj.type],
        progress: line(have, obj.n),
        aria: `消除${name} ${line(have, obj.n)}`,
      };
    }
    case "clearEach": {
      // 关卡数据不会给空 types，但空数组在这里算「最慢的一种 = 0」而不是 Infinity：
      // 显示成 0/n 与 progressOf（min() 空参数 → Infinity → 已达成）刻意分开，
      // 条子按 progressOf 走，数字不许变成 "Infinity/20"。
      const have = obj.types.length === 0 ? 0 : shown(Math.min(...obj.types.map((t) => tally.clearedByType[t] ?? 0)), obj.n);
      const names = obj.types.map(nameOf).join("、");
      return {
        label: "每种各消除",
        have,
        need: obj.n,
        ratio,
        types: [...obj.types],
        progress: line(have, obj.n),
        aria: `${names} 各 ${fmt(obj.n)}，最慢的一种 ${fmt(have)}`,
      };
    }
    case "shells": {
      const have = shown(tally.brokenShells, obj.n);
      return {
        label: "破除封锁壳",
        have,
        need: obj.n,
        ratio,
        types: [],
        progress: line(have, obj.n),
        aria: `破除封锁壳 ${line(have, obj.n)}`,
      };
    }
    case "score": {
      const have = shown(tally.score, obj.n);
      return {
        label: "累计分数",
        have,
        need: obj.n,
        ratio,
        types: [],
        progress: line(have, obj.n),
        aria: `累计分数 ${line(have, obj.n)}`,
      };
    }
  }
}
