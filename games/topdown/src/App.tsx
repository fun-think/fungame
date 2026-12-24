import { useEffect } from "react";
import { GameCanvas, type GameAssets } from "./scene/GameCanvas";
import { Hud } from "./ui/Hud";
import { LevelUp } from "./ui/LevelUp";
import { GameOverScreen, PauseScreen, TitleScreen } from "./ui/Screens";
import { TouchControls } from "./ui/TouchControls";
import { useGame } from "./game/store";
import { installInput } from "./game/input";
import { initAudio, playSfx, setMuted } from "./game/audio";

export default function App({ assets }: { assets: GameAssets }) {
  const phase = useGame((s) => s.phase);
  const offers = useGame((s) => s.offers);
  const muted = useGame((s) => s.muted);

  useEffect(() => installInput(), []);

  useEffect(() => {
    setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const game = useGame.getState();
      if (e.code === "Escape") {
        if (game.phase === "playing") game.pause();
        else if (game.phase === "paused") game.resume();
        return;
      }
      if (game.phase === "levelup" && /^Digit[1-3]$/.test(e.code)) {
        game.choose(Number(e.code.slice(5)) - 1);
        return;
      }
      if (e.code === "Enter" || e.code === "NumpadEnter") {
        if (game.phase === "title" || game.phase === "gameover" || game.phase === "victory") {
          initAudio();
          playSfx("ui");
          game.startRun();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const unlock = () => initAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  return (
    <div className="app">
      <GameCanvas assets={assets} />
      <div className="vignette" aria-hidden />
      <div className="scanlines" aria-hidden />
      <Hud />
      <TouchControls />
      {phase === "title" && <TitleScreen />}
      {phase === "levelup" && <LevelUp offers={offers} />}
      {phase === "paused" && <PauseScreen />}
      {(phase === "gameover" || phase === "victory") && <GameOverScreen />}
    </div>
  );
}
