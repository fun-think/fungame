import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGame } from "./game/store";

function mapState(phase: string): PlayState {
  if (phase === "menu") return "menu";
  if (phase === "finished") return "over";
  return "playing";
}

/** 接入趣游盒子宿主：极速环道 3D 赛车（计分：完赛用时秒数，越低越好） */
export const bridge = bindGameBridge("racing", useGame, {
  mapping: {
    state: (s) => mapState(s.phase),
    score: (s) => (s.raceTime != null ? Math.round(s.raceTime * 100) / 100 : 0),
    extra: (s) => ({ place: s.place, bestLap: s.bestLap ?? 0 }),
  },
  onCommand(command) {
    if (command.type === "restart") useGame.getState().startRace();
  },
});