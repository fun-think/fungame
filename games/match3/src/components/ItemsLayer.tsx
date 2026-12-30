import { useMemo } from "react";
import { useGameStore } from "../game/store";
import { ItemView, type ItemMode } from "./ItemView";

/** 渲染场景中的所有物品：场景里未拾取的、收纳盒里的、以及正在消散的 */
export function ItemsLayer() {
  const level = useGameStore((state) => state.game.level);
  const remaining = useGameStore((state) => state.game.remaining);
  const tray = useGameStore((state) => state.game.tray);
  const recentlyCleared = useGameStore((state) => state.recentlyCleared);
  const hinted = useGameStore((state) => state.hinted);
  const blockedPulse = useGameStore((state) => state.blockedPulse);
  const pick = useGameStore((state) => state.pick);
  const finishPop = useGameStore((state) => state.finishPop);

  const remainingSet = useMemo(() => new Set(remaining), [remaining]);
  const trayIndexById = useMemo(() => {
    const map = new Map<string, number>();
    tray.forEach((id, index) => map.set(id, index));
    return map;
  }, [tray]);
  const hintedSet = useMemo(() => new Set(hinted), [hinted]);

  return (
    <group>
      {level.items.map((item) => {
        const trayIndex = trayIndexById.get(item.id);
        const cleared = recentlyCleared[item.id];
        let mode: ItemMode;
        let slot: number;
        if (trayIndex !== undefined) {
          mode = "tray";
          slot = trayIndex;
        } else if (cleared) {
          mode = "pop";
          slot = cleared.slot;
        } else if (remainingSet.has(item.id)) {
          mode = "board";
          slot = 0;
        } else {
          return null;
        }
        const accessible =
          mode === "board" && item.blockedBy.every((blocker) => !remainingSet.has(blocker));
        const pulseNonce = blockedPulse && blockedPulse.id === item.id ? blockedPulse.nonce : 0;
        return (
          <ItemView
            key={item.id}
            item={item}
            mode={mode}
            trayIndex={slot}
            accessible={accessible}
            hinted={mode === "board" && hintedSet.has(item.id)}
            pulseNonce={pulseNonce}
            onPick={pick}
            onPopDone={finishPop}
          />
        );
      })}
    </group>
  );
}
