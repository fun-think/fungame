import { STAGE_SCALE } from "./constants";

export type BlockKind = "wood" | "stone" | "glass";

export interface BlockDef {
  kind: BlockKind;
  x: number;
  y: number;
  w: number;
  h: number;
  angle?: number;
}

export interface PigDef {
  x: number;
  y: number;
  r: number;
}

export interface LevelDef {
  nameKey: string;
  birds: number;
  center: number;
  blocks: BlockDef[];
  pigs: PigDef[];
}

const BASE_LEVELS: LevelDef[] = [
  {
    nameKey: "level.0",
    birds: 4,
    center: 7.7,
    blocks: [
      { kind: "wood", x: 6.2, y: 1.3, w: 0.55, h: 2.6 },
      { kind: "wood", x: 9.2, y: 1.3, w: 0.55, h: 2.6 },
      { kind: "wood", x: 7.7, y: 2.875, w: 3.55, h: 0.55 },
      { kind: "wood", x: 6.8, y: 3.95, w: 0.55, h: 1.6 },
      { kind: "wood", x: 8.6, y: 3.95, w: 0.55, h: 1.6 },
      { kind: "wood", x: 7.7, y: 5.025, w: 2.35, h: 0.55 },
    ],
    pigs: [
      { x: 7.7, y: 0.75, r: 0.75 },
      { x: 7.7, y: 6.0, r: 0.7 },
    ],
  },
  {
    nameKey: "level.1",
    birds: 4,
    center: 7.0,
    blocks: [
      { kind: "stone", x: 3.6, y: 1.5, w: 0.8, h: 3.0 },
      { kind: "stone", x: 8.6, y: 1.5, w: 0.8, h: 3.0 },
      { kind: "wood", x: 6.1, y: 3.3, w: 5.8, h: 0.6 },
      { kind: "glass", x: 4.9, y: 4.4, w: 0.5, h: 1.6 },
      { kind: "glass", x: 7.3, y: 4.4, w: 0.5, h: 1.6 },
      { kind: "wood", x: 6.1, y: 5.475, w: 2.9, h: 0.55 },
      { kind: "stone", x: 11.2, y: 0.75, w: 1.2, h: 1.5 },
      { kind: "stone", x: 12.6, y: 0.75, w: 0.6, h: 1.5 },
      { kind: "glass", x: 11.9, y: 1.85, w: 2.4, h: 0.5 },
    ],
    pigs: [
      { x: 6.1, y: 0.75, r: 0.75 },
      { x: 6.1, y: 4.35, r: 0.75 },
      { x: 6.1, y: 6.45, r: 0.7 },
    ],
  },
  {
    nameKey: "level.2",
    birds: 5,
    center: 9.0,
    blocks: [
      { kind: "stone", x: 3.6, y: 1.5, w: 0.75, h: 3.0 },
      { kind: "stone", x: 6.4, y: 1.5, w: 0.75, h: 3.0 },
      { kind: "wood", x: 5.0, y: 3.275, w: 4.1, h: 0.55 },
      { kind: "glass", x: 4.0, y: 4.35, w: 0.5, h: 1.6 },
      { kind: "glass", x: 6.0, y: 4.35, w: 0.5, h: 1.6 },
      { kind: "wood", x: 5.0, y: 5.425, w: 2.6, h: 0.55 },
      { kind: "wood", x: 11.6, y: 1.5, w: 0.55, h: 3.0 },
      { kind: "wood", x: 14.4, y: 1.5, w: 0.55, h: 3.0 },
      { kind: "stone", x: 13.0, y: 3.275, w: 3.6, h: 0.55 },
      { kind: "stone", x: 12.2, y: 4.35, w: 0.6, h: 1.6 },
      { kind: "stone", x: 13.8, y: 4.35, w: 0.6, h: 1.6 },
      { kind: "wood", x: 13.0, y: 5.425, w: 2.4, h: 0.55 },
    ],
    pigs: [
      { x: 5.0, y: 0.75, r: 0.75 },
      { x: 5.0, y: 6.4, r: 0.7 },
      { x: 13.0, y: 0.75, r: 0.75 },
      { x: 13.0, y: 6.4, r: 0.7 },
    ],
  },
];

function stageLevel(level: LevelDef): LevelDef {
  const mapX = (x: number) => level.center + (x - level.center) * STAGE_SCALE;
  return {
    ...level,
    blocks: level.blocks.map((block) => ({
      ...block,
      x: mapX(block.x),
      y: block.y * STAGE_SCALE,
      w: block.w * STAGE_SCALE,
      h: block.h * STAGE_SCALE,
    })),
    pigs: level.pigs.map((pig) => ({
      ...pig,
      x: mapX(pig.x),
      y: pig.y * STAGE_SCALE,
      r: pig.r * STAGE_SCALE,
    })),
  };
}

export const LEVELS: LevelDef[] = BASE_LEVELS.map(stageLevel);
