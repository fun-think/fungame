import { type Board, EMPTY, LINE_NONE, clone, forEachColumn } from "./board";
import type { Rng } from "./rng";

export interface Spawn {
  cell: number;
  /** 虚拟起始格层高（可高于盘顶），渲染层从这里把新块放下来 */
  spawnY: number;
  type: number;
}

/** 从柱顶往下逐个填空位；离盘顶越远的空位给越高的虚拟起点，避免下落互相穿模。 */
export function refillFromTop(b: Board, rng: Rng): { board: Board; spawns: Spawn[] } {
  const out = clone(b);
  const spawns: Spawn[] = [];

  forEachColumn(b, (_x, _z, cellsTopDown) => {
    let k = 0;
    for (const cell of cellsTopDown) {
      if (b.types[cell] !== EMPTY) continue;
      const type = rng.int(b.typeCount);
      spawns.push({ cell, spawnY: b.h + k, type });
      out.types[cell] = type;
      out.shell[cell] = 0;
      out.special[cell] = LINE_NONE;
      k++;
    }
  });

  return { board: out, spawns };
}
