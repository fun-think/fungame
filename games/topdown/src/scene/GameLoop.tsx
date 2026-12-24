import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGame } from "../game/store";
import { world } from "../game/instance";
import { sampleInput } from "../game/input";
import { playSfx, type SfxName } from "../game/audio";
import type { WorldEventType } from "../game/world";

const SFX: Partial<Record<WorldEventType, SfxName>> = {
  shoot: "shoot",
  hit: "hit",
  kill: "kill",
  hurt: "hurt",
  gem: "gem",
  heal: "heal",
  level: "level",
  nova: "nova",
  chain: "chain",
  dash: "dash",
  boss: "boss",
  death: "death",
  victory: "victory",
};

export function GameLoop() {
  const phase = useGame((s) => s.phase);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const acc = useRef(0);

  useFrame((_, dtRaw) => {
    if (phaseRef.current !== "playing") return;
    const state = useGame.getState();

    if (world.offers.length === 0 && !world.over) {
      const dt = Math.min(dtRaw, 0.05);
      const input = sampleInput();
      world.input.x = input.x;
      world.input.z = input.z;
      world.input.dash = input.dash;
      world.step(dt);

      for (let i = 0; i < world.events.length; i++) {
        const ev = world.events[i];
        const sfx = SFX[ev.type];
        if (sfx) playSfx(sfx);
        if (ev.type === "boss") state.alertBoss();
        if (ev.type === "dash" && ev.x !== undefined && ev.z !== undefined) {
          world.emitBurst(ev.x, ev.z, 12, "#3fe9ff", 5, 0.14);
        }
      }
      world.events.length = 0;
    }

    acc.current += dtRaw;
    if (acc.current > 0.08) {
      acc.current = 0;
      state.syncHud(world.hud());
    }

    if (world.over) {
      state.finish();
      return;
    }
    if (world.offers.length > 0) {
      state.openLevelUp([...world.offers]);
    }
  });

  return null;
}
