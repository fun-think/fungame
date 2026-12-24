export type CubeColor = 0 | 1 | 2;

export interface Cube {
  id: number;
  color: CubeColor;
}

export const CUBE_COLORS: readonly string[] = ["#ff6b6b", "#ffd166", "#4ecdc4"];

export const MIN_GROUP = 3;

export function randomColor(): CubeColor {
  return Math.floor(Math.random() * CUBE_COLORS.length) as CubeColor;
}

/**
 * 从物理接触关系中找出可消除的方块。
 * 接触构成连通块，只有同色方块才会互相连通，连通块大小达到 minSize 即整块消除。
 */
export function findClearIds(
  cubes: readonly Cube[],
  links: Iterable<readonly [number, number]>,
  minSize: number = MIN_GROUP,
): number[] {
  const colorOf = new Map(cubes.map((cube) => [cube.id, cube.color]));
  const neighbors = new Map<number, number[]>();

  const connect = (from: number, to: number) => {
    const list = neighbors.get(from);
    if (list) {
      list.push(to);
    } else {
      neighbors.set(from, [to]);
    }
  };

  for (const [a, b] of links) {
    if (a === b) continue;
    if (colorOf.get(a) === undefined || colorOf.get(a) !== colorOf.get(b)) continue;
    connect(a, b);
    connect(b, a);
  }

  const visited = new Set<number>();
  const result: number[] = [];

  for (const cube of cubes) {
    if (visited.has(cube.id)) continue;

    const stack: number[] = [cube.id];
    const group: number[] = [];
    visited.add(cube.id);

    while (stack.length > 0) {
      const id = stack.pop() as number;
      group.push(id);
      for (const next of neighbors.get(id) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        stack.push(next);
      }
    }

    if (group.length >= minSize) result.push(...group);
  }

  return result;
}
