import { create } from "zustand";
import { audio } from "./audio";
import {
  BASE_INTERVAL,
  GRID,
  MIN_INTERVAL,
  SPEEDUP,
  START_LENGTH,
  type Cell,
} from "./constants";

export type Status = "ready" | "running" | "paused" | "over";

/** 当前步子内的插值进度(0~1),放在 React 状态之外:每帧写一次,由场景里的 useFrame 直接读取,避免整棵树逐帧重渲染。 */
export const clock = { progress: 1 };

const BEST_KEY = "snake3d.best";

function loadBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(best: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // 隐私模式下 localStorage 可能不可用,忽略即可
  }
}

/** 初始蛇身:蛇头在中心,身体沿 -x 方向延伸,朝向 +x */
function startCells(): Cell[] {
  const center = (GRID - 1) / 2;
  const cells: Cell[] = [];
  for (let i = 0; i < START_LENGTH; i++) cells.push({ x: center - i, z: center });
  return cells;
}

/** 在未被蛇身占据的格子里随机放一个食物 */
function spawnFood(cells: Cell[]): Cell {
  const taken = new Set(cells.map((c) => c.z * GRID + c.x));
  const free: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) if (!taken.has(i)) free.push(i);
  const pick = free[Math.floor(Math.random() * free.length)] ?? 0;
  return { x: pick % GRID, z: Math.floor(pick / GRID) };
}

const FORWARD: Cell = { x: 1, z: 0 };

type Playable = {
  status: Status;
  cells: Cell[];
  prevCells: Cell[];
  dir: Cell;
  pendingDir: Cell;
  food: Cell;
  score: number;
  interval: number;
};

function playable(): Playable {
  const cells = startCells();
  return {
    status: "running",
    cells,
    prevCells: cells,
    dir: FORWARD,
    pendingDir: FORWARD,
    food: spawnFood(cells),
    score: 0,
    interval: BASE_INTERVAL,
  };
}

type GameStore = Playable & {
  best: number;
  start: () => void;
  togglePause: () => void;
  turn: (d: Cell) => void;
  step: () => void;
};

export const useGame = create<GameStore>()((set, get) => ({
  ...playable(),
  status: "ready",
  best: loadBest(),

  start: () => {
    audio.unlock();
    audio.sfx("start");
    clock.progress = 1;
    set(playable());
  },

  togglePause: () => {
    const { status } = get();
    if (status !== "running" && status !== "paused") return;
    audio.sfx("pause");
    set({ status: status === "running" ? "paused" : "running" });
  },

  turn: (d) => {
    const { status, dir, pendingDir } = get();
    if (status !== "running") return;
    // 只跟已经生效的方向比较,避免同一拍内连按两键导致 180 度掉头自杀
    if (d.x + dir.x === 0 && d.z + dir.z === 0) return;
    if (d.x === pendingDir.x && d.z === pendingDir.z) return;
    audio.sfx("turn");
    set({ pendingDir: d });
  },

  step: () => {
    const s = get();
    if (s.status !== "running") return;

    const dir = s.pendingDir;
    const head = s.cells[0];
    const next: Cell = { x: head.x + dir.x, z: head.z + dir.z };

    // 撞墙
    if (next.x < 0 || next.z < 0 || next.x >= GRID || next.z >= GRID) {
      audio.sfx("die");
      set({ status: "over" });
      return;
    }

    const ate = next.x === s.food.x && next.z === s.food.z;
    // 不吃食物时尾巴会腾出来,所以尾部一格不算碰撞
    const limit = ate ? s.cells.length : s.cells.length - 1;
    for (let i = 0; i < limit; i++) {
      const c = s.cells[i];
      if (c.x === next.x && c.z === next.z) {
        audio.sfx("die");
        set({ status: "over" });
        return;
      }
    }

    const cells = [next, ...s.cells];
    if (!ate) cells.pop();
    else audio.sfx("eat");

    const score = ate ? s.score + 1 : s.score;
    const best = Math.max(s.best, score);
    if (best !== s.best) saveBest(best);

    set({
      cells,
      prevCells: s.cells,
      dir,
      score,
      best,
      interval: Math.max(MIN_INTERVAL, BASE_INTERVAL - score * SPEEDUP),
      food: ate ? spawnFood(cells) : s.food,
    });
    clock.progress = 0;
  },
}));
