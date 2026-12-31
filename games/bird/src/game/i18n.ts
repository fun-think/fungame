import { useSyncExternalStore } from "react";
import { createGameI18n } from "@fungame/game-sdk";

/** 游戏内文案（简体中文 / English），宿主通过 init / setLocale 指令切换语言 */
const zh = {
  "brand.title": "弹弓小鸟",
  "brand.subtitle": "3D 物理弹射破坏",
  "level.0": "小木屋",
  "level.1": "石头城堡",
  "level.2": "双子高塔",
  "hud.level": "第 {level} 关 · {name}",
  "hud.score": "分数",
  "hud.birds": "小鸟",
  "hud.birdsOut": "已用尽",
  "hud.pigs": "野猪",
  "hud.audioOn": "音效",
  "hud.audioOff": "静音",
  "hud.restart": "重开",
  "hint.aim": "按住小鸟向后拖拽，松手发射",
  "cleared.badge": "关卡完成",
  "cleared.text": "剩余小鸟奖励已计入，当前分数",
  "cleared.next": "下一关",
  "cleared.results": "查看结果",
  "failed.badge": "挑战失败",
  "failed.title": "小鸟用完了",
  "failed.text": "还有 {count} 只野猪留在场上",
  "failed.textOne": "还有 {count} 只野猪留在场上",
  "failed.retry": "重试本关",
  "failed.restart": "从第一关开始",
  "finished.badge": "全部通关",
  "finished.title": "干得漂亮",
  "finished.text": "最终得分",
  "finished.again": "再玩一次",
};

const en: typeof zh = {
  "brand.title": "Slingshot Birds",
  "brand.subtitle": "3D physics destruction",
  "level.0": "Wooden Cabin",
  "level.1": "Stone Castle",
  "level.2": "Twin Towers",
  "hud.level": "Level {level} · {name}",
  "hud.score": "Score",
  "hud.birds": "Birds",
  "hud.birdsOut": "Out",
  "hud.pigs": "Pigs",
  "hud.audioOn": "Sound",
  "hud.audioOff": "Muted",
  "hud.restart": "Restart",
  "hint.aim": "Pull the bird back and release to launch",
  "cleared.badge": "Level Clear",
  "cleared.text": "Spare-bird bonus included — your score",
  "cleared.next": "Next Level",
  "cleared.results": "View Results",
  "failed.badge": "Level Failed",
  "failed.title": "Out of Birds",
  "failed.text": "{count} pigs still standing",
  "failed.textOne": "{count} pig still standing",
  "failed.retry": "Retry Level",
  "failed.restart": "Restart from Level 1",
  "finished.badge": "All Clear",
  "finished.title": "Well Done!",
  "finished.text": "Final score",
  "finished.again": "Play Again",
};

export const i18n = createGameI18n({ zh, en });

export function useT() {
  const locale = useSyncExternalStore(i18n.subscribe, i18n.getLocale, i18n.getLocale);
  return { locale, t: i18n.t };
}
