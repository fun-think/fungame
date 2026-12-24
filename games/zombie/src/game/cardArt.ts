import { create } from "zustand";

interface CardArtStore {
  /** 卡片 id → 透明底模型缩略图（data URL） */
  art: Record<string, string>;
  setArt: (id: string, url: string) => void;
}

/**
 * 卡片缩略图是「场景里渲出来的」而卡片本身是 DOM，两边不在一棵树上，
 * 所以用一个小 store 传递；渲染失败时保持空对象，卡片退回纯文字。
 */
export const useCardArt = create<CardArtStore>((set) => ({
  art: {},
  setArt: (id, url) =>
    set((state) => (state.art[id] === url ? state : { art: { ...state.art, [id]: url } })),
}));
