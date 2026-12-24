import { bindGameBridge } from "@fungame/game-sdk";
import type { PlayState } from "@fungame/shared-types";
import { useGame } from "./game/store";

function mapState(phase: string): PlayState {
  if (phase === "menu") return "menu";
  if (phase === "over") return "over";
  return "playing";
}

/** 接入趣游盒子宿主：8 球台球（对弈类，不计分） */
export const bridge = bindGameBridge("snooker", useGame, {
  mapping: {
    state: (s) => mapState(s.phase),
    score: () => 0,
    extra: (s) => ({ wins: s.wins[0], wins2: s.wins[1], winner: s.winner ?? -1 }),
  },
  onCommand(command) {
    const store = useGame.getState();
    if (command.type === "restart") {
      store.startGame(store.mode, store.difficulty);
    }
  },
});