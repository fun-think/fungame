import { containsPoint } from "./engine";
import type { Platform } from "./types";

/** 角色的碰撞体积近似为一个竖直胶囊；半径取躯干/头部的最大值略放大。 */
export const PLAYER_COLLISION_RADIUS = 0.52;
export const PLAYER_COLLISION_HEIGHT = 1.6;

export interface SideHit {
  nx: number;
  nz: number;
  penetration: number;
}

/** 角色是否落在平台顶面可站立范围内。 */
export function isOverPlatformTop(
  platform: Platform,
  x: number,
  z: number,
) {
  return containsPoint(platform, x, z, 0.95);
}

/** 角色身体是否处在平台侧面的高度范围内（平台主体，不含下方收窄的浮空底座）。 */
export function isWithinPlatformBody(y: number, platform: Platform) {
  return y < 0.02 && y + PLAYER_COLLISION_HEIGHT > -platform.height - 0.04;
}

/**
 * 计算水平方向的侧面穿透。返回推离法线和穿透深度；
 * 方形平台沿最近的侧面推出，圆形平台沿半径推出。
 */
export function sideHit(
  platform: Platform,
  x: number,
  z: number,
  radius = PLAYER_COLLISION_RADIUS,
  fallbackX = 1,
  fallbackZ = 0,
): SideHit | null {
  const dx = x - platform.x;
  const dz = z - platform.z;

  if (platform.shape === "box" || platform.shape === "gift") {
    const half = platform.radius + radius;
    if (Math.abs(dx) >= half || Math.abs(dz) >= half) return null;
    const penetrationX = half - Math.abs(dx);
    const penetrationZ = half - Math.abs(dz);
    if (penetrationX < penetrationZ) {
      return {
        nx: dx >= 0 ? 1 : -1,
        nz: 0,
        penetration: penetrationX,
      };
    }
    return {
      nx: 0,
      nz: dz >= 0 ? 1 : -1,
      penetration: penetrationZ,
    };
  }

  const limit = platform.radius + radius;
  const distance = Math.hypot(dx, dz);
  if (distance >= limit) return null;

  if (distance < 1e-5) {
    const length = Math.hypot(fallbackX, fallbackZ) || 1;
    return {
      nx: fallbackX / length,
      nz: fallbackZ / length,
      penetration: limit,
    };
  }

  return {
    nx: dx / distance,
    nz: dz / distance,
    penetration: limit - distance,
  };
}
