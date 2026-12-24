import type { NavRect } from "../world/arenaLayout";

export interface NavBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface NavGrid {
  bounds: NavBounds;
  cellSize: number;
  cols: number;
  rows: number;
  walkable: Uint8Array;
}

export interface NavPoint {
  x: number;
  z: number;
}

export function buildNavGrid(
  bounds: NavBounds,
  cellSize: number,
  blockers: NavRect[],
  agentRadius: number,
): NavGrid {
  const cols = Math.max(1, Math.floor((bounds.maxX - bounds.minX) / cellSize));
  const rows = Math.max(1, Math.floor((bounds.maxZ - bounds.minZ) / cellSize));
  const walkable = new Uint8Array(cols * rows).fill(1);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = bounds.minX + (col + 0.5) * cellSize;
      const z = bounds.minZ + (row + 0.5) * cellSize;
      for (const block of blockers) {
        if (
          x >= block.minX - agentRadius &&
          x <= block.maxX + agentRadius &&
          z >= block.minZ - agentRadius &&
          z <= block.maxZ + agentRadius
        ) {
          walkable[row * cols + col] = 0;
          break;
        }
      }
    }
  }
  return { bounds, cellSize, cols, rows, walkable };
}

function isWalkable(grid: NavGrid, col: number, row: number): boolean {
  return (
    col >= 0 &&
    row >= 0 &&
    col < grid.cols &&
    row < grid.rows &&
    grid.walkable[row * grid.cols + col] === 1
  );
}

function toCell(grid: NavGrid, point: NavPoint): { col: number; row: number } {
  return {
    col: Math.floor((point.x - grid.bounds.minX) / grid.cellSize),
    row: Math.floor((point.z - grid.bounds.minZ) / grid.cellSize),
  };
}

function nearestWalkable(grid: NavGrid, point: NavPoint): { col: number; row: number } | null {
  const start = toCell(grid, point);
  if (isWalkable(grid, start.col, start.row)) return start;
  for (let radius = 1; radius <= 8; radius++) {
    let best: { col: number; row: number } | null = null;
    let bestDistance = Infinity;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) !== radius && Math.abs(dz) !== radius) continue;
        const col = start.col + dx;
        const row = start.row + dz;
        if (!isWalkable(grid, col, row)) continue;
        const cx = grid.bounds.minX + (col + 0.5) * grid.cellSize;
        const cz = grid.bounds.minZ + (row + 0.5) * grid.cellSize;
        const distance = (cx - point.x) ** 2 + (cz - point.z) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { col, row };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

export function cellCenter(grid: NavGrid, col: number, row: number): NavPoint {
  return {
    x: grid.bounds.minX + (col + 0.5) * grid.cellSize,
    z: grid.bounds.minZ + (row + 0.5) * grid.cellSize,
  };
}

export function findPath(grid: NavGrid, start: NavPoint, goal: NavPoint): NavPoint[] {
  const from = nearestWalkable(grid, start);
  const to = nearestWalkable(grid, goal);
  if (!from || !to) return [];
  const startIndex = from.row * grid.cols + from.col;
  const goalIndex = to.row * grid.cols + to.col;
  if (startIndex === goalIndex) return [cellCenter(grid, to.col, to.row)];

  const count = grid.cols * grid.rows;
  const gScore = new Float32Array(count).fill(Infinity);
  const fScore = new Float32Array(count).fill(Infinity);
  const cameFrom = new Int32Array(count).fill(-1);
  const closed = new Uint8Array(count);
  const open: number[] = [startIndex];
  gScore[startIndex] = 0;
  const heuristic = (index: number): number => {
    const col = index % grid.cols;
    const row = Math.floor(index / grid.cols);
    const dx = Math.abs(col - to.col);
    const dz = Math.abs(row - to.row);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  fScore[startIndex] = heuristic(startIndex);

  while (open.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i;
    }
    const current = open.splice(bestPos, 1)[0];
    if (current === goalIndex) {
      const path: NavPoint[] = [];
      let cursor = current;
      while (cursor !== -1) {
        const col = cursor % grid.cols;
        const row = Math.floor(cursor / grid.cols);
        path.push(cellCenter(grid, col, row));
        cursor = cameFrom[cursor];
      }
      path.reverse();
      if (path.length > 0) path.shift();
      return path;
    }
    if (closed[current]) continue;
    closed[current] = 1;
    const col = current % grid.cols;
    const row = Math.floor(current / grid.cols);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nextCol = col + dx;
        const nextRow = row + dz;
        if (!isWalkable(grid, nextCol, nextRow)) continue;
        if (dx !== 0 && dz !== 0) {
          if (!isWalkable(grid, col + dx, row) || !isWalkable(grid, col, row + dz)) continue;
        }
        const next = nextRow * grid.cols + nextCol;
        if (closed[next]) continue;
        const step = dx !== 0 && dz !== 0 ? Math.SQRT2 : 1;
        const tentative = gScore[current] + step;
        if (tentative >= gScore[next]) continue;
        cameFrom[next] = current;
        gScore[next] = tentative;
        fScore[next] = tentative + heuristic(next);
        if (!open.includes(next)) open.push(next);
      }
    }
  }
  return [];
}
