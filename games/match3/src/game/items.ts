/** 可收纳物品的种类、尺寸与主色（纯数据，不依赖 React / three）。 */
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
  /** 世界单位：宽、高、深。原点在物品底部中心，正面朝 +Z。 */
  size: [number, number, number];
  /** 主色（用于消除特效、UI 提示） */
  tint: string;
}

/** 物品显示名在 i18n 中按 `item.<kind>` 取值。 */
export const ITEM_META: Record<ItemKind, ItemMeta> = {
  pillow: { size: [0.62, 0.24, 0.46], tint: "#f29ca3" },
  cushion: { size: [0.54, 0.22, 0.54], tint: "#e7b24c" },
  book: { size: [0.46, 0.14, 0.58], tint: "#3f8f8a" },
  sock: { size: [0.3, 0.42, 0.46], tint: "#9a86dd" },
  clock: { size: [0.4, 0.52, 0.32], tint: "#f0a43a" },
  pot: { size: [0.68, 0.42, 0.62], tint: "#4a72d8" },
  mug: { size: [0.44, 0.34, 0.34], tint: "#35bfa0" },
  apple: { size: [0.38, 0.42, 0.38], tint: "#e5484d" },
  bottle: { size: [0.24, 0.62, 0.24], tint: "#f0b26a" },
  plate: { size: [0.54, 0.14, 0.54], tint: "#e07a5f" },
  plant: { size: [0.46, 0.66, 0.46], tint: "#4f9d5d" },
  vase: { size: [0.34, 0.56, 0.34], tint: "#4f73dd" },
  remote: { size: [0.2, 0.1, 0.46], tint: "#5b6678" },
  car: { size: [0.38, 0.34, 0.52], tint: "#e05252" },
};

export function itemHeight(kind: ItemKind): number {
  return ITEM_META[kind].size[1];
}
