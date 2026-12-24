import { bindGameBridge } from "@fungame/game-sdk";
import { useGameStore } from "./game/store";

/**
 * 接入趣游盒子宿主：宝石迷阵（Match3）
 * 该游戏为无尽消除玩法，没有内置终局；状态固定为 playing，
 * 由玩家在宿主顶部栏点击「结束本局并结算」上报当前分数。
 */
export const bridge = bindGameBridge("match3", useGameStore, {
  mapping: {
    state: () => "playing",
    score: (s) => s.score,
    extra: (s) => ({ cleared: s.cleared }),
  },
});
