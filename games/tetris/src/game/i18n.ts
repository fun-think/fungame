import { useSyncExternalStore } from "react";
import { createGameI18n } from "@fungame/game-sdk";

/** 游戏内文案（简体中文 / English），宿主通过 init / setLocale 指令切换语言 */
const zh = {
  "brand.title": "方块坠落",
  "brand.subtitle": "3D 固定视角方块堆叠",
  "hud.hold": "暂存",
  "hud.controls": "操作",
  "hud.score": "得分",
  "hud.lines": "消行",
  "hud.level": "等级",
  "hud.next": "下一个",
  "keys.move": "移动",
  "keys.rotate": "旋转",
  "keys.softDrop": "软降",
  "keys.hardDrop": "硬降",
  "keys.hold": "暂存",
  "keys.pause": "暂停",
  "touch.hold": "暂存",
  "touch.drop": "落下",
  "aria.hold": "暂存方块",
  "aria.rotateLeft": "逆时针旋转",
  "aria.rotateRight": "顺时针旋转",
  "aria.moveLeft": "向左移动",
  "aria.moveRight": "向右移动",
  "aria.softDrop": "软降",
  "aria.hardDrop": "直接落下",
  "aria.pause": "暂停游戏",
  "state.paused": "已暂停",
  "state.over": "游戏结束",
  "paused.hint": "按 P 或下方按钮继续",
  "over.result": "得分 {score} · 消除 {lines} 行",
  "action.resume": "继续游戏",
  "action.retry": "再来一局",
};

const en: typeof zh = {
  "brand.title": "Cubefall",
  "brand.subtitle": "3D block-stacking puzzle",
  "hud.hold": "HOLD",
  "hud.controls": "CONTROLS",
  "hud.score": "SCORE",
  "hud.lines": "LINES",
  "hud.level": "LEVEL",
  "hud.next": "NEXT",
  "keys.move": "Move",
  "keys.rotate": "Rotate",
  "keys.softDrop": "Soft drop",
  "keys.hardDrop": "Hard drop",
  "keys.hold": "Hold",
  "keys.pause": "Pause",
  "touch.hold": "HOLD",
  "touch.drop": "DROP",
  "aria.hold": "Hold piece",
  "aria.rotateLeft": "Rotate left",
  "aria.rotateRight": "Rotate right",
  "aria.moveLeft": "Move left",
  "aria.moveRight": "Move right",
  "aria.softDrop": "Soft drop",
  "aria.hardDrop": "Hard drop",
  "aria.pause": "Pause game",
  "state.paused": "Paused",
  "state.over": "Game Over",
  "paused.hint": "Press P or tap the button below to resume",
  "over.result": "Score {score} · {lines} lines cleared",
  "action.resume": "Resume",
  "action.retry": "Play Again",
};

export const i18n = createGameI18n({ zh, en });

export function useT() {
  const locale = useSyncExternalStore(i18n.subscribe, i18n.getLocale, i18n.getLocale);
  return { locale, t: i18n.t };
}
