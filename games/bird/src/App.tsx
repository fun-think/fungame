import { GameScene } from "./components/GameScene";
import { Hud } from "./components/Hud";

export default function App() {
  return (
    <div className="app">
      <GameScene />
      <Hud />
    </div>
  );
}
