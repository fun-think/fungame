/** 极简的特效事件总线：store / 玩法逻辑发事件，场景里的 Vfx 组件消费。 */
export type VfxEvent =
  | {
      type: "match";
      kind: string;
      /** 被消除物品所在的托盘世界坐标（各自的槽位） */
      positions: [number, number, number][];
      color: string;
      combo: number;
    }
  | {
      type: "win";
      origin: [number, number, number];
    }
  | {
      type: "roomClear";
      origin: [number, number, number];
    };

type Listener = (event: VfxEvent) => void;

const listeners = new Set<Listener>();

export function subscribeVfx(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitVfx(event: VfxEvent): void {
  for (const listener of listeners) listener(event);
}
