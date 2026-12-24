import { useFrame } from "@react-three/fiber";
import { useGame } from "../game/store";

/** 把蓄力进度从真实时间推进到 store 里，HUD 与角色共用同一份数据。 */
export function GameLoop() {
  useFrame(() => {
    const state = useGame.getState();
    if (state.phase === "charging") {
      state.updateCharge(performance.now());
    }
  });

  return null;
}
