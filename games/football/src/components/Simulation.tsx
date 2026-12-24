import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { useGame } from "../game/GameContext";
import { audio } from "../game/audio";
import { input } from "../game/input";
import { useGameStore } from "../game/store";

/** Drives the match simulation and bridges it to React/Zustand at a low rate. */
export function Simulation() {
  const { world, start, togglePause, toggleMute } = useGame();
  const syncTimer = useRef(0);
  const lastPhase = useRef(world.phase);

  useFrame((_, delta) => {
    if (input.pausePressed) togglePause();
    if (input.mutePressed) toggleMute();
    if (input.startPressed) {
      const phase = useGameStore.getState().phase;
      if (phase === "menu") start();
      else if (phase === "ended") start();
      else if (phase === "paused") togglePause();
    }

    world.update(delta);

    for (const event of world.drainAudio()) {
      switch (event.kind) {
        case "kick":
          audio.kick(event.power ?? 0.6);
          break;
        case "pass":
          audio.pass();
          break;
        case "tackle":
          audio.tackle();
          break;
        case "wall":
          audio.wall();
          break;
        case "post":
          audio.post();
          break;
        case "save":
          audio.save();
          break;
        case "goal":
          audio.goal();
          break;
        case "whistle":
          if (world.phase === "ended") audio.finalWhistle();
          else audio.whistle(Boolean(event.power));
          break;
        default:
          break;
      }
    }

    if (world.phase !== lastPhase.current) {
      lastPhase.current = world.phase;
      if (world.phase === "ended") {
        audio.finalWhistle();
      }
    }

    syncTimer.current += delta;
    if (syncTimer.current >= 0.075) {
      syncTimer.current = 0;
      useGameStore.getState().setSnapshot(world.snapshot());
      if (useGameStore.getState().phase !== world.phase) {
        useGameStore.getState().setPhase(world.phase);
      }
    }

    input.consumeFrame();
  }, 0);

  return null;
}
