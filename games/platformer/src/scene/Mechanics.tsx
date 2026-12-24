import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { RigidBody, CuboidCollider, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { Model, MODELS, NUMBERS } from "../game/assets";
import { input, playerState } from "../game/runtime";
import { GEMS_NEEDED, useGameStore } from "../game/store";
import { sfx } from "../game/audio";
import { BOUNCERS, FLAG_POS, GATE, LEVER, MOVERS, NUMBERS_POS } from "../game/levelData";

function playable(): boolean {
  return useGameStore.getState().phase === "playing";
}

function Bouncer({ def }: { def: { pos: [number, number, number]; power: number } }) {
  const root = useRef<THREE.Group>(null);
  const { animations } = useGLTF(MODELS.bouncer);
  const { actions, mixer } = useAnimations(animations, root);
  const cooldown = useRef(0);

  useEffect(() => {
    actions["Bouncer_Idle"]?.reset().play();
    const onFinished = (e: { action: THREE.AnimationAction }) => {
      const idle = actions["Bouncer_Idle"];
      if (idle && e.action === actions["Bouncer_Bounce"]) {
        idle.reset().fadeIn(0.15).play();
      }
    };
    mixer.addEventListener("finished", onFinished);
    return () => {
      mixer.removeEventListener("finished", onFinished);
    };
  }, [actions, mixer]);

  useFrame((_, delta) => {
    cooldown.current = Math.max(0, cooldown.current - Math.min(delta, 0.05));
    if (!playable() || cooldown.current > 0) return;
    const p = playerState.position;
    const dx = p.x - def.pos[0];
    const dz = p.z - def.pos[2];
    const dy = p.y - def.pos[1];
    if (dx * dx + dz * dz < 1.2 && dy > 1.9 && dy < 3.9) {
      cooldown.current = 0.5;
      playerState.api.bounce(def.power);
      sfx("bounce");
      const bounce = actions["Bouncer_Bounce"];
      if (bounce) {
        actions["Bouncer_Idle"]?.fadeOut(0.08);
        bounce.reset().setLoop(THREE.LoopOnce, 1);
        bounce.clampWhenFinished = true;
        bounce.fadeIn(0.08).play();
      }
    }
  });

  return (
    <group position={def.pos}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.95, 0.95, 0.95]} position={[0, 0.95, 0]} friction={0.5} />
      </RigidBody>
      <group ref={root}>
        <Model path={MODELS.bouncer} scale={0.9} />
      </group>
    </group>
  );
}

function MovingPlatform({ def }: { def: (typeof MOVERS)[number] }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const time = useRef(0);
  const [sx, sy, sz] = def.size;

  useFrame((_, delta) => {
    if (playable()) time.current += Math.min(delta, 0.05);
    const k = (1 - Math.cos((time.current / def.period) * Math.PI * 2)) * 0.5;
    const x = def.from[0] + (def.to[0] - def.from[0]) * k;
    const y = def.from[1] + (def.to[1] - def.from[1]) * k;
    const z = def.from[2] + (def.to[2] - def.from[2]) * k;
    bodyRef.current?.setNextKinematicTranslation({ x, y, z });
  });

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={def.from}>
      <CuboidCollider args={[sx / 2, sy / 2, sz / 2]} friction={1} />
      <Model path={MODELS.grass} scale={[sx / 2.23, sy / 2, sz / 2.23]} />
    </RigidBody>
  );
}

function GoalFlag() {
  const gems = useGameStore((s) => s.gems);
  const unlocked = gems >= GEMS_NEEDED;
  const ring = useRef<THREE.Mesh>(null);
  const locked = useRef(0);

  useFrame((_, delta) => {
    if (ring.current) ring.current.rotation.z += delta * (unlocked ? 1.8 : 0.25);
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    const p = playerState.position;
    const dx = p.x - FLAG_POS[0];
    const dy = p.y - FLAG_POS[1];
    const dz = p.z - FLAG_POS[2];
    if (dx * dx + dy * dy + dz * dz < 10) {
      if (unlocked) {
        store.win();
        sfx("win");
      } else if (performance.now() - locked.current > 2500) {
        locked.current = performance.now();
        store.say(`旗门需要 ${GEMS_NEEDED} 颗宝石`);
      }
    }
  });

  return (
    <group position={FLAG_POS}>
      <Model path={MODELS.flag} scale={1.5} />
      <mesh ref={ring} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.1, 0.12, 10, 40]} />
        <meshStandardMaterial
          color={unlocked ? "#ffd75e" : "#7d8a96"}
          emissive={unlocked ? "#ffae1f" : "#101418"}
          emissiveIntensity={unlocked ? 1.4 : 0.2}
          roughness={0.35}
          metalness={0.3}
        />
      </mesh>
      {!unlocked && (
        <group position={[0, 4.2, 0]}>
          <Model path={MODELS.exclaim} scale={0.7} />
        </group>
      )}
    </group>
  );
}

function Gate() {
  const hasKey = useGameStore((s) => s.hasKey);
  const hintAt = useRef(0);

  useFrame(() => {
    if (hasKey) return;
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    const p = playerState.position;
    const dx = p.x - GATE[0];
    const dz = p.z - GATE[2];
    if (dx * dx + dz * dz < 16 && performance.now() - hintAt.current > 2500) {
      hintAt.current = performance.now();
      store.say("终点之门紧锁，需要古老钥匙");
    }
  });

  if (hasKey) return null;
  return (
    <group position={GATE} rotation={[0, Math.PI / 2, 0]}>
      <Model path={MODELS.door} scale={0.6} />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.39, 1.95, 1.29]} />
      </RigidBody>
    </group>
  );
}

function Lever() {
  const pulled = useGameStore((s) => s.leverPulled);
  const root = useRef<THREE.Group>(null);
  const { animations } = useGLTF(MODELS.lever);
  const { actions } = useAnimations(animations, root);

  useEffect(() => {
    if (pulled) return;
    const off = actions["Lever_Off"];
    off?.reset().play();
    return () => {
      off?.stop();
    };
  }, [actions, pulled]);

  useEffect(() => {
    if (!pulled) return;
    const on = actions["Lever_On"];
    if (!on) return;
    actions["Lever_Off"]?.stop();
    on.reset().setLoop(THREE.LoopOnce, 1);
    on.clampWhenFinished = true;
    on.play();
  }, [actions, pulled]);

  useFrame(() => {
    if (pulled) return;
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    if (performance.now() - input.interactAt > 160) return;
    const p = playerState.position;
    const dx = p.x - LEVER[0];
    const dz = p.z - LEVER[2];
    if (dx * dx + dz * dz < 6 && Math.abs(p.y - LEVER[1]) < 3) {
      input.interactAt = -1;
      store.pullLever();
      sfx("checkpoint");
    }
  });

  return (
    <group position={LEVER}>
      <group ref={root}>
        <Model path={MODELS.lever} scale={0.85} />
      </group>
      {!pulled && (
        <group position={[0, 3.2, 0]}>
          <Model path={MODELS.exclaim} scale={0.55} />
        </group>
      )}
    </group>
  );
}

function CoinCounter() {
  const coins = useGameStore((s) => s.coins);
  const digits = [Math.floor(coins / 10) % 10, coins % 10];

  return (
    <group position={NUMBERS_POS} rotation={[0, -Math.PI / 2, 0]}>
      {digits.map((digit, slot) => (
        <group key={slot} position={[slot === 0 ? -0.42 : 0.42, 0, 0]}>
          {NUMBERS.map((path, d) => (
            <Model key={d} path={path} scale={0.95} visible={d === digit} />
          ))}
        </group>
      ))}
    </group>
  );
}

export function Mechanics() {
  return (
    <>
      {BOUNCERS.map((def, i) => (
        <Bouncer key={`bouncer-${i}`} def={def} />
      ))}
      {MOVERS.map((def, i) => (
        <MovingPlatform key={`mover-${i}`} def={def} />
      ))}
      <Gate />
      <Lever />
      <CoinCounter />
      <GoalFlag />
    </>
  );
}
