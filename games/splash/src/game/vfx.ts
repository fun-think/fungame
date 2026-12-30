/** 渲染特效事件队列（玩法事件 → 3D 特效）：由会话层写入，Effects.tsx 每帧消费。 */

export interface VfxColor {
  r: number;
  g: number;
  b: number;
}

export const VFX_COLORS = {
  water: { r: 0.62, g: 0.95, b: 1.0 },
  white: { r: 1.0, g: 1.0, b: 1.0 },
  gold: { r: 1.0, g: 0.8, b: 0.25 },
  coral: { r: 1.0, g: 0.42, b: 0.3 },
  mint: { r: 0.45, g: 1.0, b: 0.82 },
  pink: { r: 1.0, g: 0.45, b: 0.72 },
  cyan: { r: 0.35, g: 0.9, b: 1.0 },
} as const;

export type VfxEvent =
  | { type: "splash"; x: number; y: number; z: number; count: number; power: number; color?: VfxColor }
  | { type: "sparkle"; x: number; y: number; z: number; count: number; power: number; color?: VfxColor }
  | { type: "confetti"; x: number; y: number; z: number; count: number; power: number }
  | { type: "ring"; x: number; y: number; z: number; color: VfxColor; radius: number; grow: number; life: number; vertical?: boolean }
  | { type: "wake"; x: number; y: number; z: number; power: number };

export const vfxQueue: VfxEvent[] = [];

export function pushVfx(event: VfxEvent): void {
  if (vfxQueue.length >= 96) vfxQueue.shift();
  vfxQueue.push(event);
}
