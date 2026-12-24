import { useMemo } from "react";
import { useGameStore } from "../game/store.ts";

export default function Hud() {
  const status = useGameStore((state) => state.status);
  const coins = useGameStore((state) => state.coins);
  const score = useGameStore((state) => state.score);
  const best = useGameStore((state) => state.best);
  const distance = useGameStore((state) => state.distance);

  const touch = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
    [],
  );

  return (
    <div className={status === "menu" ? "hud hud--hidden" : "hud"}>
      <div className="hud__coins">
        <span className="coin-dot" />
        {coins}
      </div>

      <div className="hud__score">
        <div className="hud__score-value">{score.toLocaleString()}</div>
        <div className="hud__score-sub">
          {distance} 米 · 最佳 {best.toLocaleString()}
        </div>
      </div>

      <div className="hud__hint">
        {touch ? "左右滑动变道 · 上滑跳跃 · 下滑翻滚" : "← → 变道 · 空格/↑ 跳跃 · ↓ 翻滚"}
      </div>
    </div>
  );
}
