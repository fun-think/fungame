import { World } from "./world";

/**
 * Single live world instance. ESM live bindings mean every importer sees the
 * newest world after `resetWorld()` — the render layer never has to re-wire.
 */
export let world: World = new World();

export function resetWorld(seed?: number): World {
  world = new World(seed);
  return world;
}
