import { GameProvider } from "./game/GameContext";
import { GameCanvas } from "./components/GameCanvas";
import { HUD } from "./components/HUD";
import { Menu } from "./components/Menu";
import { Countdown, EndOverlay, GoalOverlay, LoadingVeil, PauseOverlay } from "./components/Overlays";
import { useGameStore } from "./game/store";

function AppChrome() {
  const phase = useGameStore((s) => s.phase);
  return (
    <div className={`app phase-${phase}`}>
      <div className="canvas-layer">
        <GameCanvas />
      </div>
      <div className="vignette" />
      <div className="scanlines" />
      <HUD />
      <Countdown />
      <GoalOverlay />
      <PauseOverlay />
      <EndOverlay />
      <Menu />
      <LoadingVeil />
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <AppChrome />
    </GameProvider>
  );
}
