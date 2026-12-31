import { useSyncExternalStore } from "react";
import { createGameI18n } from "@fungame/game-sdk";

/** 游戏内文案（简体中文 / English），宿主通过 init / setLocale 指令切换语言 */
const zh = {
  "brand.title": "方块贪吃蛇",
  "brand.subtitle": "3D 经典街机",
  "hud.score": "得分",
  "hud.best": "最高 {best}",
  "state.over": "游戏结束",
  "state.paused": "已暂停",
  "state.readyDesc": "方向键 / WASD 控制蛇的移动，吃到果实变长，撞墙或撞到自己就结束。",
  "state.overDesc": "本局得分 {score}{record}",
  "state.newRecord": " · 新纪录",
  "action.retry": "再来一局",
  "action.resume": "继续",
  "action.start": "开始游戏",
  "hint.controls": "方向键 / WASD 移动 · 空格 开始或暂停 · P 暂停 · 鼠标拖拽旋转视角",
  "touch.hint": "左侧摇杆控制蛇的转向",
};

const en: typeof zh = {
  "brand.title": "Snake 3D",
  "brand.subtitle": "Classic arcade reborn",
  "hud.score": "Score",
  "hud.best": "Best {best}",
  "state.over": "Game Over",
  "state.paused": "Paused",
  "state.readyDesc": "Use the arrow keys / WASD to steer, eat fruit to grow — hitting a wall or yourself ends the run.",
  "state.overDesc": "Final score {score}{record}",
  "state.newRecord": " · New record",
  "action.retry": "Play Again",
  "action.resume": "Resume",
  "action.start": "Start Game",
  "hint.controls": "Arrows / WASD to move · Space start or pause · P pause · drag mouse to orbit",
  "touch.hint": "Use the left stick to steer the snake",
};

export const i18n = createGameI18n({ zh, en });

export function useT() {
  const locale = useSyncExternalStore(i18n.subscribe, i18n.getLocale, i18n.getLocale);
  return { locale, t: i18n.t };
}
