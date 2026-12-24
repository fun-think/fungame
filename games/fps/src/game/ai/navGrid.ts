import { staticNavBlockers } from "../world/arenaLayout";
import { buildNavGrid } from "./nav";

export const ARENA_NAV_GRID = buildNavGrid(
  { minX: -17.5, maxX: 17.5, minZ: -13.5, maxZ: 13.5 },
  1,
  staticNavBlockers(),
  0.46,
);
