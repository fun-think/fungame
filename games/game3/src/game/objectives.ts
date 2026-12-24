import type { ClearLayer } from "./resolve";
import type { Objective } from "./levels";
import { lineScore } from "./score";

export interface RunTally {
  clearedByType: number[];
  clearedAny: number;
  brokenShells: number;
  score: number;
}

export function emptyTally(typeCount: number): RunTally {
  return { clearedByType: new Array(typeCount).fill(0), clearedAny: 0, brokenShells: 0, score: 0 };
}

export function scoreOfLayers(layers: readonly ClearLayer[], coef: number): number {
  let sum = 0;
  for (const l of layers) for (const line of l.lines) sum += lineScore(line.length, l.chain, coef);
  return sum;
}

/** 把若干层的结果并进 tally（返回新对象，cleared 已由 resolve 去重，故不会重复计数）。 */
export function tallyFrom(layers: readonly ClearLayer[], tally: RunTally, coef: number): RunTally {
  const out: RunTally = {
    clearedByType: [...tally.clearedByType],
    clearedAny: tally.clearedAny,
    brokenShells: tally.brokenShells,
    score: tally.score,
  };
  for (const l of layers) {
    out.clearedAny += l.cleared.length;
    for (const t of l.clearedTypes) out.clearedByType[t] = (out.clearedByType[t] ?? 0) + 1;
    out.brokenShells += l.brokenShells.length;
  }
  out.score += scoreOfLayers(layers, coef);
  return out;
}

/** 单项进度，夹紧到 [0, 1]。n ≤ 0 视为已达成。 */
export function progressOf(obj: Objective, t: RunTally): number {
  const ratio = (have: number, need: number): number =>
    need <= 0 ? 1 : Math.min(1, Math.max(0, have / need));
  switch (obj.kind) {
    case "clearAny":
      return ratio(t.clearedAny, obj.n);
    case "clearType":
      return ratio(t.clearedByType[obj.type] ?? 0, obj.n);
    case "clearEach": {
      const worst = Math.min(...obj.types.map((ty) => t.clearedByType[ty] ?? 0));
      return ratio(worst, obj.n);
    }
    case "shells":
      return ratio(t.brokenShells, obj.n);
    case "score":
      return ratio(t.score, obj.n);
  }
}

export function targetsMet(objs: readonly Objective[], t: RunTally): boolean {
  return objs.every((o) => progressOf(o, t) >= 1);
}

export function starsOf(
  met: boolean,
  movesLeft: number,
  movesTotal: number,
  score: number,
  threeStar: number,
): 0 | 1 | 2 | 3 {
  if (!met) return 0;
  if (score >= threeStar) return 3;
  if (movesLeft >= Math.ceil(movesTotal * 0.25)) return 2;
  return 1;
}
