import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGame } from "../game/store";
import { world } from "../game/instance";
import { sampleInput } from "../game/input";
import { playSfx, type SfxName } from "../game/audio";
import type { WorldEventType } from "../game/world";
import type { UpgradeOffer } from "../game/upgrades";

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
  combo: "combo",
  frenzy: "frenzy",
  chest: "chest",
  evolve: "evolve",
  enrage: "enrage",
  vacuum: "vacuum",
};

export function GameLoop() {
  const phase = useGame((s) => s.phase);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const acc = useRef(0);
  const lastOffers = useRef<UpgradeOffer[] | null>(null);

  useFrame((_, dtRaw) => {
    if (phaseRef.current !== "playing") return;
    const state = useGame.getState();

    // 装配升级不再冻结战斗：世界照常推进，倒计时与自动选择由 world.step 处理
    if (!world.over) {
      const dt = Math.min(dtRaw, 0.05);
      const input = sampleInput();
      world.input.x = input.x;
      world.input.z = input.z;
      world.input.dash = input.dash;
      world.step(dt);
    }

    for (let i = 0; i < world.events.length; i++) {
      const ev = world.events[i];
      const sfx = SFX[ev.type];
      // 断连（combo 事件 value=0）不播放里程碑音效
      if (sfx && !(ev.type === "combo" && !ev.value)) playSfx(sfx);
      if (ev.type === "boss") state.alertBoss();
      if (ev.type === "dash" && ev.x !== undefined && ev.z !== undefined) {
        world.emitBurst(ev.x, ev.z, 12, "#3fe9ff", 5, 0.14);
      }
      if (ev.type === "chest" && ev.x !== undefined && ev.z !== undefined) {
        world.emitBurst(ev.x, ev.z, 14, "#ffd257", 8, 0.16);
      }
      if (ev.type === "evolve" && ev.x !== undefined && ev.z !== undefined) {
        world.emitBurst(ev.x, ev.z, 30, "#ffffff", 10, 0.2);
      }
    }
    world.events.length = 0;

    acc.current += dtRaw;
    if (acc.current > 0.08) {
      acc.current = 0;
      state.syncHud(world.hud());
    }

    if (world.over) {
      state.finish();
      if (lastOffers.current !== world.offers) lastOffers.current = world.offers;
      return;
    }

    // 卡片重掷 / 关闭（或倒计时自动装配）时同步到底部坞
    if (lastOffers.current !== world.offers) {
      lastOffers.current = world.offers;
      if (world.offers.length > 0 || state.offers.length > 0) {
        state.syncOffers(world.offers.length > 0 ? [...world.offers] : [], world.offerRound);
      }
    }
  });

  return null;
}
