import { useEffect } from "react";
import { live } from "../game/live";
import { resetCoins } from "../game/pickups";
import { resetProgress } from "../game/race";
import { useGame } from "../game/store";

export default function RaceDirector() {
  const phase = useGame((state) => state.phase);

  useEffect(() => {
    if (phase !== "countdown") return;

    resetProgress();
    resetCoins();
    live.coins = 0;
    live.nitro = 0.35;
    live.nitroActive = false;
    let value = 3;
    useGame.getState().setCountdown(value);

    const timer = window.setInterval(() => {
      value -= 1;
      if (value > 0) {
        useGame.getState().setCountdown(value);
      } else {
        window.clearInterval(timer);
        useGame.getState().beginRacing();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase]);

  return null;
}
