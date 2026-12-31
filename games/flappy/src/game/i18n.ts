import { useSyncExternalStore } from "react";
import { createGameI18n } from "@fungame/game-sdk";

/** 游戏内文案（简体中文 / English），宿主通过 init / setLocale 指令切换语言 */
const zh = {
  "brand.title": "扑翼飞行",
  "brand.subtitle": "低多边形 3D 飞跃挑战",
  "ready.lead": "穿过水管间隙，飞得越远越好",
  "ready.hintBefore": "点击 / 按",
  "ready.hintAfter": "起飞",
  "key.space": "空格",
  "ready.restart": "重开",
  "ready.pause": "暂停",
  "ready.mute": "静音",
  "paused.title": "已暂停",
  "paused.hintBefore": "点击或按",
  "paused.hintAfter": "继续",
  "over.title": "游戏结束",
  "over.newBest": "新纪录!",
  "over.score": "本局",
  "over.best": "最高",
  "over.retry": "再来一局",
  "hud.best": "最高 {best}",
  "controls.pause": "暂停",
  "controls.resume": "继续",
  "controls.mute": "静音",
  "controls.unmute": "取消静音",
  "medal.none": "未获得",
  "medal.bronze": "铜牌",
  "medal.silver": "银牌",
  "medal.gold": "金牌",
  "medal.platinum": "白金",
};

const en: typeof zh = {
  "brand.title": "Wingdash",
  "brand.subtitle": "Low-poly 3D arcade flyer",
  "ready.lead": "Thread the pipe gaps — fly as far as you can",
  "ready.hintBefore": "Tap / press",
  "ready.hintAfter": "to take off",
  "key.space": "Space",
  "ready.restart": "Restart",
  "ready.pause": "Pause",
  "ready.mute": "Mute",
  "paused.title": "Paused",
  "paused.hintBefore": "Tap or press",
  "paused.hintAfter": "to resume",
  "over.title": "Game Over",
  "over.newBest": "New Best!",
  "over.score": "Score",
  "over.best": "Best",
  "over.retry": "Play Again",
  "hud.best": "Best {best}",
  "controls.pause": "Pause",
  "controls.resume": "Resume",
  "controls.mute": "Mute",
  "controls.unmute": "Unmute",
  "medal.none": "No Medal",
  "medal.bronze": "Bronze",
  "medal.silver": "Silver",
  "medal.gold": "Gold",
  "medal.platinum": "Platinum",
};

export const i18n = createGameI18n({ zh, en });

export function useT() {
  const locale = useSyncExternalStore(i18n.subscribe, i18n.getLocale, i18n.getLocale);
  return { locale, t: i18n.t };
}
