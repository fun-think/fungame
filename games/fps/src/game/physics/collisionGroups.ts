import { interactionGroups } from "@react-three/rapier";

export const GROUP = {
  WORLD: 0,
  PLAYER: 1,
  ENEMY: 2,
  PROP: 3,
} as const;

export const COLLISION_GROUPS = {
  world: interactionGroups([GROUP.WORLD], [GROUP.PLAYER, GROUP.ENEMY, GROUP.PROP]),
  player: interactionGroups([GROUP.PLAYER], [GROUP.WORLD, GROUP.ENEMY, GROUP.PROP]),
  enemy: interactionGroups([GROUP.ENEMY], [GROUP.WORLD, GROUP.PLAYER, GROUP.PROP]),
  prop: interactionGroups([GROUP.PROP], [GROUP.WORLD, GROUP.PLAYER, GROUP.ENEMY, GROUP.PROP]),
} as const;
