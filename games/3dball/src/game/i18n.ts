import { useSyncExternalStore } from "react";
import { createGameI18n } from "@fungame/game-sdk";

/** 游戏内文案（简体中文 / English），宿主通过 init / setLocale 指令切换语言 */
const zh = {
  "brand.title": "滚球奇旅",
  "brand.subtitle": "3D 物理滚球闯关",
  "loading": "资源加载中...",
  "ready.hint": "W/A/S/D 或摇杆开始 · Space/A 跳跃 · Shift/RT 加速",
  "hud.coins": "金币",
  "hud.time": "用时",
  "over.title": "挑战失败",
  "over.subtitle": "小球跌入了平台间隙",
  "over.time": "用时",
  "over.coins": "金币",
  "over.restart": "重新开始",
  "touch.boost": "加速",
  "touch.jump": "跳跃",
  "touch.hint": "左侧摇杆滚动 · 右侧跳跃 / 加速",
};

const en: typeof zh = {
  "brand.title": "Roll & Roll",
  "brand.subtitle": "3D physics marble adventure",
  "loading": "Loading assets...",
  "ready.hint": "W/A/S/D or stick to start · Space/A jump · Shift/RT boost",
  "hud.coins": "Coins",
  "hud.time": "Time",
  "over.title": "Run Failed",
  "over.subtitle": "The ball fell between the platforms",
  "over.time": "Time",
  "over.coins": "Coins",
  "over.restart": "Restart",
  "touch.boost": "Boost",
  "touch.jump": "Jump",
  "touch.hint": "Left stick rolls · right side jumps / boosts",
};

export const i18n = createGameI18n({ zh, en });

export function useT() {
  const locale = useSyncExternalStore(i18n.subscribe, i18n.getLocale, i18n.getLocale);
  return { locale, t: i18n.t };
}
