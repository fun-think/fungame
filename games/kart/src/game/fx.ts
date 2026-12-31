/** 3D 特效队列：session 在消费事件时写入，Effects 组件每帧取出并生成爆炸 / 音爆 / 破箱光效。 */

export type FxKind = "explosion" | "horn" | "box" | "hit" | "star" | "pad";

export interface FxEvent {
  kind: FxKind;
  dist: number;
  x: number;
  radius?: number;
  color?: string;
}

export const fxQueue: FxEvent[] = [];

export function pushFx(e: FxEvent): void {
  if (fxQueue.length > 24) fxQueue.shift();
  fxQueue.push(e);
}

export function clearFx(): void {
  fxQueue.length = 0;
}
