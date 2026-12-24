import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Model, MODELS } from "../game/assets";
import { playerState } from "../game/runtime";
import { useGameStore } from "../game/store";
import { sfx } from "../game/audio";
import { COINS, GEMS, HEARTS, HIDDEN_COINS, KEY_POS, STAR_POS, THUNDER_POS, HEART_HALF_POS, type GemDef, type Vec3 } from "../game/levelData";

function near(pos: Vec3, radius: number): boolean {
  const p = playerState.position;
  const dx = p.x - pos[0];
  const dy = p.y - pos[1];
  const dz = p.z - pos[2];
  return dx * dx + dy * dy + dz * dz < radius * radius;
}

function playable(): boolean {
  return useGameStore.getState().phase === "playing";
}

function Coin({ pos }: { pos: Vec3 }) {
  const ref = useRef<THREE.Group>(null);
  const [taken, setTaken] = useState(false);

  useFrame((state, dt) => {
    const group = ref.current;
    if (!group || taken) return;
    const t = state.clock.elapsedTime;
    group.rotation.y += dt * 2.6;
    group.position.y = pos[1] + Math.sin(t * 2 + pos[0]) * 0.12;
    if (playable() && near(pos, 1.15)) {
      setTaken(true);
      useGameStore.getState().addCoin();
      sfx("coin");
    }
  });

  if (taken) return null;
  return (
    <group ref={ref} position={pos}>
      <Model path={MODELS.coin} scale={0.5} />
    </group>
  );
}

const GEM_MODEL = {
  blue: MODELS.gemBlue,
  green: MODELS.gemGreen,
  pink: MODELS.gemPink,
} as const;

function Gem({ def }: { def: GemDef }) {
  const ref = useRef<THREE.Group>(null);
  const [taken, setTaken] = useState(false);

  useFrame((state, dt) => {
    const group = ref.current;
    if (!group || taken) return;
    const t = state.clock.elapsedTime;
    group.rotation.y += dt * 1.8;
    group.position.y = def.pos[1] + Math.sin(t * 1.6 + def.pos[0]) * 0.16;
    if (playable() && near(def.pos, 1.35)) {
      setTaken(true);
      useGameStore.getState().addGem();
      sfx("gem");
    }
  });

  if (taken) return null;
  return (
    <group ref={ref} position={def.pos}>
      <Model path={GEM_MODEL[def.color]} scale={0.62} />
      <pointLight color={def.color === "blue" ? "#59b4ff" : def.color === "green" ? "#6ef2a3" : "#ff7ac6"} intensity={2.2} distance={5} />
    </group>
  );
}

function HeartPickup({ pos }: { pos: Vec3 }) {
  const ref = useRef<THREE.Group>(null);
  const [taken, setTaken] = useState(false);

  useFrame((state, dt) => {
    const group = ref.current;
    if (!group || taken) return;
    const t = state.clock.elapsedTime;
    group.rotation.y += dt * 1.5;
    group.position.y = pos[1] + Math.sin(t * 2.2 + pos[2]) * 0.12;
    if (playable() && near(pos, 1.2)) {
      setTaken(true);
      useGameStore.getState().addHeart();
      sfx("checkpoint");
    }
  });

  if (taken) return null;
  return (
    <group ref={ref} position={pos}>
      <Model path={MODELS.heart} scale={0.55} />
    </group>
  );
}

type SpecialKind = "key" | "star" | "thunder" | "half";

const SPECIAL: Record<SpecialKind, { path: string; scale: number; radius: number }> = {
  key: { path: MODELS.key, scale: 0.6, radius: 1.3 },
  star: { path: MODELS.star, scale: 0.62, radius: 1.25 },
  thunder: { path: MODELS.thunder, scale: 0.7, radius: 1.25 },
  half: { path: MODELS.heartHalf, scale: 0.6, radius: 1.15 },
};

function takeSpecial(kind: SpecialKind): void {
  const store = useGameStore.getState();
  if (kind === "key") {
    store.addKey();
    sfx("gem");
  } else if (kind === "star") {
    store.addCoin();
    store.addCoin();
    store.addCoin();
    sfx("gem");
  } else if (kind === "thunder") {
    store.grantThunder();
    sfx("bounce");
  } else {
    store.addHeart();
    sfx("checkpoint");
  }
}

function Special({ kind, pos }: { kind: SpecialKind; pos: Vec3 }) {
  const ref = useRef<THREE.Group>(null);
  const [taken, setTaken] = useState(false);
  const info = SPECIAL[kind];

  useFrame((state, dt) => {
    const group = ref.current;
    if (!group || taken) return;
    const t = state.clock.elapsedTime;
    group.rotation.y += dt * 1.7;
    group.position.y = pos[1] + Math.sin(t * 1.9 + pos[0]) * 0.15;
    if (playable() && near(pos, info.radius)) {
      setTaken(true);
      takeSpecial(kind);
    }
  });

  if (taken) return null;
  return (
    <group ref={ref} position={pos}>
      <Model path={info.path} scale={info.scale} />
    </group>
  );
}

export function Collectibles() {
  const leverPulled = useGameStore((s) => s.leverPulled);

  return (
    <>
      {COINS.map((pos, i) => (
        <Coin key={`coin-${i}`} pos={pos} />
      ))}
      {GEMS.map((gem, i) => (
        <Gem key={`gem-${i}`} def={gem} />
      ))}
      {HEARTS.map((pos, i) => (
        <HeartPickup key={`heart-${i}`} pos={pos} />
      ))}
      <Special kind="key" pos={KEY_POS} />
      <Special kind="star" pos={STAR_POS} />
      <Special kind="thunder" pos={THUNDER_POS} />
      <Special kind="half" pos={HEART_HALF_POS} />
      {leverPulled &&
        HIDDEN_COINS.map((pos, i) => <Coin key={`hidden-coin-${i}`} pos={pos} />)}
    </>
  );
}
