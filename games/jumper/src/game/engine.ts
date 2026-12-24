import {
  LANDING_INSET,
  MAX_JUMP_DISTANCE,
  MAX_PLATFORMS,
  MIN_JUMP_DISTANCE,
  PALETTES,
  PERFECT_RADIUS,
  SIDE_DIRECTIONS,
} from "./constants";
import type {
  Jump,
  Platform,
  PlatformShape,
  PlayerPos,
  Side,
  Vec2,
} from "./types";

export type Rng = () => number;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const lerp = (from: number, to: number, t: number) =>
  from + (to - from) * t;

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export function distance2(ax: number, az: number, bx: number, bz: number) {
  return Math.hypot(ax - bx, az - bz);
}

export function oppositeSide(side: Side): Side {
  return side === "left" ? "right" : "left";
}

/** 蓄力比例 -> 跳跃距离。 */
export function jumpDistance(power: number) {
  const p = clamp(power, 0, 1);
  return MIN_JUMP_DISTANCE + p * (MAX_JUMP_DISTANCE - MIN_JUMP_DISTANCE);
}

/** 落点是否在平台顶面内。 */
export function containsPoint(
  platform: Platform,
  x: number,
  z: number,
  inset = LANDING_INSET,
) {
  const dx = x - platform.x;
  const dz = z - platform.z;
  const limit = platform.radius * inset;
  if (platform.shape === "box" || platform.shape === "gift") {
    return Math.abs(dx) <= limit && Math.abs(dz) <= limit;
  }
  const radius = platform.shape === "octagon" ? limit * 0.9 : limit;
  return Math.hypot(dx, dz) <= radius;
}

export function scoreLanding(previousCombo: number, perfect: boolean) {
  if (!perfect) {
    return { combo: 0, points: 1 };
  }
  const combo = previousCombo + 1;
  return { combo, points: Math.min(combo * 2, 12) };
}

interface MakePlatformOptions {
  id: number;
  x: number;
  z: number;
  shape: PlatformShape;
  radius: number;
  paletteIndex: number;
  side: Side;
  ornament: number;
  height: number;
}

function makePlatform(options: MakePlatformOptions): Platform {
  const palette = PALETTES[options.paletteIndex % PALETTES.length];
  return {
    id: options.id,
    x: options.x,
    z: options.z,
    shape: options.shape,
    radius: options.radius,
    color: palette.color,
    topColor: palette.topColor,
    accent: palette.accent,
    height: options.height,
    side: options.side,
    ornament: options.ornament,
  };
}

function pickShape(rng: Rng): PlatformShape {
  const roll = rng();
  if (roll < 0.3) return "disc";
  if (roll < 0.5) return "box";
  if (roll < 0.64) return "octagon";
  if (roll < 0.79) return "gift";
  return "stack";
}

function shapeHeight(shape: PlatformShape, rng: Rng) {
  switch (shape) {
    case "disc":
      return 0.46 + rng() * 0.14;
    case "octagon":
      return 0.5 + rng() * 0.1;
    case "stack":
      return 0.48;
    case "gift":
      return 0.62;
    default:
      return 0.56;
  }
}

/**
 * 基于当前平台生成下一个目标。两个斜向都朝屏幕深处，
 * 因此平台会稳定地“向上”推进，镜头只需平滑跟随。
 */
export function spawnNextPlatform(
  platforms: Platform[],
  currentIndex: number,
  rng: Rng = Math.random,
  forcedSide?: Side,
): Platform {
  const current = platforms[currentIndex];
  if (!current) {
    throw new Error("spawnNextPlatform: currentIndex 越界");
  }

  const level = Math.min(currentIndex, 12);
  const side =
    forcedSide ??
    (rng() < 0.72 ? oppositeSide(current.side) : current.side);
  const direction = SIDE_DIRECTIONS[side];
  const distance = 3.5 + level * 0.06 + rng() * (1.25 + level * 0.07);
  const shape = pickShape(rng);

  let radius = 1.56 + rng() * 0.24 - Math.min(currentIndex * 0.012, 0.16);
  radius = clamp(radius, 1.3, 1.8);
  if (shape === "box" || shape === "gift") radius *= 0.92;
  if (shape === "stack") radius *= 0.96;

  const currentPalette = PALETTES.findIndex(
    (palette) => palette.color === current.color,
  );
  const paletteOffset =
    1 + Math.floor(rng() * Math.max(1, PALETTES.length - 1));
  const paletteIndex =
    (Math.max(0, currentPalette) + paletteOffset) % PALETTES.length;

  return makePlatform({
    id: Math.max(0, ...platforms.map((platform) => platform.id)) + 1,
    x: current.x + direction.x * distance,
    z: current.z + direction.z * distance,
    shape,
    radius,
    paletteIndex,
    side,
    ornament: rng() * Math.PI * 2,
    height: shapeHeight(shape, rng),
  });
}

export function createInitialPlatforms(rng: Rng = Math.random): Platform[] {
  const first = makePlatform({
    id: 1,
    x: 0,
    z: 0,
    shape: "disc",
    radius: 1.78,
    paletteIndex: 0,
    side: rng() < 0.5 ? "left" : "right",
    ornament: rng() * Math.PI * 2,
    height: 0.54,
  });
  const second = spawnNextPlatform([first], 0, rng, "right");
  return [first, second];
}

/** 依据当前蓄力规划一次跳跃；真正的落点结果在这里就确定。 */
export function planJump(
  platforms: Platform[],
  currentIndex: number,
  player: PlayerPos,
  power: number,
  now: number,
): Jump | null {
  const target = platforms[currentIndex + 1];
  if (!target) return null;

  const dx = target.x - player.x;
  const dz = target.z - player.z;
  const gap = Math.hypot(dx, dz);
  if (gap < 1e-5) return null;

  const dir: Vec2 = { x: dx / gap, z: dz / gap };
  const distance = jumpDistance(power);
  const to: Vec2 = {
    x: player.x + dir.x * distance,
    z: player.z + dir.z * distance,
  };
  const landed = containsPoint(target, to.x, to.z);
  const perfect =
    landed && distance2(to.x, to.z, target.x, target.z) <= PERFECT_RADIUS;

  return {
    from: { x: player.x, z: player.z },
    to,
    dir,
    power: clamp(power, 0, 1),
    distance,
    duration: 0.42 + distance * 0.043,
    height: 1.05 + clamp(power, 0, 1) * 1.55,
    landed,
    perfect,
    targetId: target.id,
    spin: landed ? (power > 0.3 ? 1 : 0) : 1,
    startedAt: now,
  };
}

export function prunePlatforms(platforms: Platform[], currentIndex: number) {
  if (platforms.length <= MAX_PLATFORMS) {
    return { platforms, currentIndex };
  }
  const cut = platforms.length - MAX_PLATFORMS;
  return {
    platforms: platforms.slice(cut),
    currentIndex: currentIndex - cut,
  };
}
