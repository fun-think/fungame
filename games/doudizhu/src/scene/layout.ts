/** 3D 牌桌布局常量（世界坐标：x 向右，z 朝向玩家，y 向上；牌桌台面 y = 0）。 */
import type { Seat } from "../game/engine.ts";

export const CARD_W = 1.0;
export const CARD_H = 1.4;

export const TABLE_W = 13.2;
export const TABLE_D = 9.4;
export const FELT_COLOR = "#0b4f34";

/** 玩家手牌：紧密叠放成一条直线，仅露出左上角点数与花色 */
export const HUMAN_Z = 3.98;
export const HUMAN_MAX_W = 8.1;
/** 相邻手牌的间距（牌宽为 1.0，0.26 恰好只露出角标点数与花色，其余牌面被右侧邻牌压住） */
export const HAND_SPACING = 0.26;

/** 左右两家暗牌：沿 z 轴叠放 */
export const OPP_X = 5.98;
export const OPP_Z = 0.2;
export const OPP_MAX_LEN = 3.9;

/** 出牌区中心与最大宽度 */
export const PLAY_ANCHOR: Record<Seat, [number, number]> = {
  0: [0, 1.42],
  1: [3.05, -0.72],
  2: [-3.05, -0.72],
};
export const PLAY_MAX_W: Record<Seat, number> = { 0: 5.9, 1: 4.5, 2: 4.5 };
export const PLAY_SCALE = 0.84;
/** 出牌动画起点（对应座位的手牌位置） */
export const PLAY_FROM: Record<Seat, [number, number, number]> = {
  0: [0, 0.4, HUMAN_Z],
  1: [OPP_X, 0.35, OPP_Z],
  2: [-OPP_X, 0.35, OPP_Z],
};
/** 牌型标签位置 */
export const COMBO_TAG_POS: Record<Seat, [number, number]> = {
  0: [0, 2.36],
  1: [3.05, -1.78],
  2: [-3.05, -1.78],
};

/** 底牌 */
export const BOTTOM_Z = -3.36;
export const BOTTOM_SPACING = 0.98;
export const BOTTOM_LABEL_Z = -4.34;

/** 座位头像与名称牌 */
export const AVATAR_POS: Record<1 | 2, [number, number, number]> = {
  1: [5.15, 0.04, -3.2],
  2: [-5.15, 0.04, -3.2],
};
export const AVATAR_YAW: Record<1 | 2, number> = { 1: -0.92, 2: 0.92 };
export const AVATAR_SCALE = 0.9;
export const NAMEPLATE_POS: Record<1 | 2, [number, number, number]> = {
  1: [5.15, 2.62, -2.94],
  2: [-5.15, 2.62, -2.94],
};
export const NAMEPLATE_SIZE = { w: 2.5, h: 0.86 };

/** 发牌起点（牌桌中央上方） */
export const DEAL_FROM: [number, number, number] = [0, 0.45, -0.15];

/** 选中手牌整张向桌面内侧（屏幕上方）平移的距离；保持平铺与原本左右叠放顺序，不改变遮挡关系 */
export const SELECT_LIFT = 0.22;
/** 悬停轻微上移量（同为沿屏幕上方平移，避免抬升高度压住右侧邻牌） */
export const HOVER_LIFT = 0.05;

/** 相机参数（CameraRig 与 HUD 定位共用） */
export const CAMERA_FOV = 32;
export const CAMERA_ELEV = (55 * Math.PI) / 180;
export const CAMERA_TARGET: [number, number, number] = [0, 0.22, -0.12];
export const CAMERA_HALF_W = 7.45;
export const CAMERA_HALF_H = 4.95;

/**
 * 玩家手牌最高边缘（含选中上移）在屏幕上的纵向位置，单位为视口高度的百分比（0 = 顶部，100 = 底部）。
 * 用于把叫牌 / 出牌操作区精准摆在手牌正上方。
 */
export function handTopScreenPct(aspect: number): number {
  const tanV = Math.tan((CAMERA_FOV * Math.PI) / 360);
  const d = Math.max(CAMERA_HALF_W / (tanV * Math.max(0.1, aspect)), CAMERA_HALF_H / tanV);
  const camY = CAMERA_TARGET[1] + Math.sin(CAMERA_ELEV) * d;
  const camZ = CAMERA_TARGET[2] + Math.cos(CAMERA_ELEV) * d;
  const pY = 0.09;
  const pZ = HUMAN_Z - SELECT_LIFT - CARD_H / 2;
  const dy = pY - camY;
  const dz = pZ - camZ;
  const up = dy * Math.cos(CAMERA_ELEV) - dz * Math.sin(CAMERA_ELEV);
  const depth = -dy * Math.sin(CAMERA_ELEV) - dz * Math.cos(CAMERA_ELEV);
  const ndc = up / depth / tanV;
  const clamped = Math.max(-1, Math.min(1, ndc));
  return ((1 - clamped) / 2) * 100;
}
