import { useFrame } from "@react-three/fiber";
import { demoInput } from "../game/autopilot";
import type { GameEvent, GameRuntime } from "../game/runtime";
import { telemetry } from "../game/runtime";
import { useUI } from "../game/store";
import { consumeJump, readInput } from "../game/input";
import { audio } from "../game/audio";
import { demoMode } from "../game/demo";

function qualityLabel(quality: string): string {
  if (quality === "perfect") return "PERFECT";
  if (quality === "good") return "GOOD";
  return "SLOPPY";
}

export function GameLoop({ runtime }: { runtime: GameRuntime }) {
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 1 / 30);
    const ui = useUI.getState();
    const running = ui.phase === "riding" || ui.phase === "dying";

    if (running && !ui.paused) {
      runtime.step(delta, demoMode ? demoInput(runtime.player, runtime.course.racks) : readInput());
    } else {
      consumeJump();
    }

    const events: GameEvent[] = runtime.drainEvents();
    for (const event of events) {
      switch (event.type) {
        case "land": {
          ui.setCombo(event.combo, event.multiplier);
          ui.pushToast({
            title: qualityLabel(event.quality),
            detail:
              event.quality === "rough"
                ? `落点偏移 ${event.offset.toFixed(1)}m　速度损失`
                : `+${event.points}　空中 ${event.airTime.toFixed(2)}s　×${event.multiplier.toFixed(1)}`,
            kind: event.quality,
          });
          audio.land(event.quality);
          break;
        }
        case "jump":
          audio.jump();
          break;
        case "launch":
          audio.launch(event.boost);
          break;
        case "rail":
          audio.rail();
          break;
        case "fall":
          audio.fall();
          ui.setPhase("dying");
          break;
        case "finish":
          audio.finish();
          ui.finish(event.score, runtime.best);
          break;
        default:
          break;
      }
    }

    if (runtime.phase === "dead" && ui.phase === "dying") {
      ui.setCombo(0, 1);
      ui.die();
      audio.dead();
    }

    audio.update(telemetry.speed, telemetry.air, delta);
  }, -5);

  return null;
}
