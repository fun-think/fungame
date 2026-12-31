import { useSyncExternalStore } from "react";
import { createGameI18n } from "@fungame/game-sdk";

/** 游戏内文案（简体中文 / English），宿主通过 init / setLocale 指令切换语言 */
const zh = {
  "brand.title": "水果切切乐",
  "brand.subtitle": "3D 切水果连击挑战",
  "hud.score": "得分",
  "hud.best": "最高分",
  "hud.combo": "连击 x{combo}",
  "menu.tipSlice": "滑动鼠标或手指切开水果，连续切割可获得连击加分",
  "menu.tipBomb": "每一个炸弹都会结束游戏，别忘了躲开它",
  "menu.start": "开始游戏",
  "over.bomb": "炸弹爆炸了",
  "over.miss": "水果溜走了",
  "over.best": "最高分 {best}",
  "over.retry": "再来一局",
};

const en: typeof zh = {
  "brand.title": "Fruit Slice",
  "brand.subtitle": "3D slicing arcade",
  "hud.score": "SCORE",
  "hud.best": "BEST",
  "hud.combo": "Combo x{combo}",
  "menu.tipSlice": "Swipe with your mouse or finger to slice fruit — fast cuts build combo bonuses",
  "menu.tipBomb": "Every bomb ends the run — make sure to dodge them",
  "menu.start": "Start Game",
  "over.bomb": "Bomb Exploded",
  "over.miss": "Fruit Got Away",
  "over.best": "Best {best}",
  "over.retry": "Play Again",
};

export const i18n = createGameI18n({ zh, en });

export function useT() {
  const locale = useSyncExternalStore(i18n.subscribe, i18n.getLocale, i18n.getLocale);
  return { locale, t: i18n.t };
}
