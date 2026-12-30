import { ITEM_META, type ItemKind } from "./items";
import { TRAY_CAPACITY } from "./engine";

/** 房间与镜头共用的世界布局常量 */
export const WORLD = {
  /** 后墙内表面 z */
  backZ: -3.4,
  /** 左右墙内表面 x = ±halfW */
  halfW: 4.8,
  /** 墙高 */
  wallH: 3.7,
  /** 地板前缘 z */
  floorFrontZ: 5.2,
  floorW: 9.6,
} as const;

/** 收纳盒（托盘）在房间前方地板上的位置 */
export const TRAY_Z = 4.2;
export const TRAY_TOP_Y = 0.185;
export const TRAY_SLOT_SPACING = 0.78;
export const TRAY_WIDTH = 6.15;
export const TRAY_DEPTH = 1.06;
/** 托盘内物品最大边长（缩放后） */
export const TRAY_FIT = 0.56;

export function traySlotPosition(index: number): [number, number, number] {
  const offset = (TRAY_CAPACITY - 1) / 2;
  return [(index - offset) * TRAY_SLOT_SPACING, TRAY_TOP_Y, TRAY_Z];
}

export function trayScale(kind: ItemKind): number {
  const [w, h, d] = ITEM_META[kind].size;
  return TRAY_FIT / Math.max(w, h, d);
}
