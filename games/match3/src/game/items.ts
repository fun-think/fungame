/** 可收纳物品的种类、名称、尺寸与主色（纯数据，不依赖 React / three）。 */
export type ItemKind =
  | "pillow"
  | "cushion"
  | "book"
  | "sock"
  | "clock"
  | "pot"
  | "mug"
  | "apple"
  | "bottle"
  | "plate"
  | "plant"
  | "vase"
  | "remote"
  | "car";

export interface ItemMeta {
  label: string;
  /** 世界单位：宽、高、深。原点在物品底部中心，正面朝 +Z。 */
  size: [number, number, number];
  /** 主色（用于消除特效、UI 提示） */
  tint: string;
}

export const ITEM_META: Record<ItemKind, ItemMeta> = {
  pillow: { label: "抱枕", size: [0.62, 0.24, 0.46], tint: "#f29ca3" },
  cushion: { label: "靠垫", size: [0.54, 0.22, 0.54], tint: "#e7b24c" },
  book: { label: "书本", size: [0.46, 0.14, 0.58], tint: "#3f8f8a" },
  sock: { label: "袜子", size: [0.3, 0.42, 0.46], tint: "#9a86dd" },
  clock: { label: "闹钟", size: [0.4, 0.52, 0.32], tint: "#f0a43a" },
  pot: { label: "汤锅", size: [0.68, 0.42, 0.62], tint: "#4a72d8" },
  mug: { label: "茶杯", size: [0.44, 0.34, 0.34], tint: "#35bfa0" },
  apple: { label: "苹果", size: [0.38, 0.42, 0.38], tint: "#e5484d" },
  bottle: { label: "牛奶瓶", size: [0.24, 0.62, 0.24], tint: "#f0b26a" },
  plate: { label: "餐盘", size: [0.54, 0.14, 0.54], tint: "#e07a5f" },
  plant: { label: "绿植", size: [0.46, 0.66, 0.46], tint: "#4f9d5d" },
  vase: { label: "花瓶", size: [0.34, 0.56, 0.34], tint: "#4f73dd" },
  remote: { label: "遥控器", size: [0.2, 0.1, 0.46], tint: "#5b6678" },
  car: { label: "玩具车", size: [0.38, 0.34, 0.52], tint: "#e05252" },
};

export function itemHeight(kind: ItemKind): number {
  return ITEM_META[kind].size[1];
}

export function itemLabel(kind: ItemKind): string {
  return ITEM_META[kind].label;
}
