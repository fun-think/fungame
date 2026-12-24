import { useGame } from "../game/store";
import { CameraRig, Lights } from "./CameraRig";
import { FloatingDust } from "./FloatingDust";
import { GameLoop } from "./GameLoop";
import { ImpactBurst } from "./ImpactBurst";
import { Platform } from "./Platform";
import { Player } from "./Player";

export function GameScene() {
  const platforms = useGame((state) => state.platforms);
  const currentIndex = useGame((state) => state.currentIndex);

  return (
    <>
      <fog attach="fog" args={["#F1E8DA", 26, 68]} />
      <Lights />
      <CameraRig />
      <GameLoop />
      <FloatingDust />
      {platforms.map((platform, index) => (
        <Platform
          key={platform.id}
          platform={platform}
          isNext={index === currentIndex + 1}
        />
      ))}
      <Player />
      <ImpactBurst />
    </>
  );
}
