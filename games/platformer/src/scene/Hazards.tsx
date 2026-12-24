import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { Model, MODELS } from "../game/assets";
import { playerState } from "../game/runtime";
import { useGameStore } from "../game/store";
import { BOMBS, CANNONS, SAWS, SPIKES, SPIKE_TRAPS, SPIKY_BALLS, type PatrolDef, type Vec3 } from "../game/levelData";

function playable(): boolean {
  return useGameStore.getState().phase === "playing";
}

function Saw({ def }: { def: PatrolDef }) {
  const group = useRef<THREE.Group>(null);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const offset = Math.sin(state.clock.elapsedTime * def.speed) * def.range;
    if (def.axis === "x") g.position.x = def.pos[0] + offset;
    else g.position.z = def.pos[2] + offset;
    g.rotation.z += dt * 7;
    if (playable()) {
      const p = playerState.position;
      if (p.distanceTo(g.position) < 1.55) playerState.api.damage(g.position);
    }
  });

  return (
    <group ref={group} position={def.pos}>
      <Model path={MODELS.saw} scale={0.9} />
    </group>
  );
}

function Spikes({ pos }: { pos: [number, number, number] }) {
  useFrame(() => {
    if (!playable()) return;
    const p = playerState.position;
    const dx = p.x - pos[0];
    const dz = p.z - pos[2];
    if (dx * dx + dz * dz < 1.1 && p.y - pos[1] < 2.4) {
      playerState.api.damage(new THREE.Vector3(pos[0], pos[1] + 0.4, pos[2]));
    }
  });

  return (
    <group position={pos}>
      <Model path={MODELS.spikes} scale={0.68} />
    </group>
  );
}

function SpikeTrap({ pos }: { pos: [number, number, number] }) {
  const root = useRef<THREE.Group>(null);
  const { animations } = useGLTF(MODELS.spikeTrap);
  const { actions } = useAnimations(animations, root);

  useEffect(() => {
    const action = actions["SpikeTrap_Activate"];
    if (action) {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.timeScale = 0.7;
      action.play();
    }
    return () => {
      action?.fadeOut(0.2);
    };
  }, [actions]);

  useFrame(() => {
    if (!playable()) return;
    const p = playerState.position;
    const dx = p.x - pos[0];
    const dz = p.z - pos[2];
    if (dx * dx + dz * dz < 1.25 && p.y - pos[1] < 1.9) {
      playerState.api.damage(new THREE.Vector3(pos[0], pos[1] + 0.4, pos[2]));
    }
  });

  return (
    <group position={pos}>
      <group ref={root}>
        <Model path={MODELS.spikeTrap} scale={1} />
      </group>
    </group>
  );
}

function Cannon({ def }: { def: { pos: [number, number, number]; dir: [number, number, number] } }) {
  const ballRef = useRef<THREE.Group>(null);
  const state = useRef({
    active: false,
    cooldown: 1.4,
    life: 0,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
  });

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = state.current;
    const ball = ballRef.current;
    s.cooldown -= dt;

    if (!playable()) {
      if (ball) ball.visible = false;
      return;
    }

    if (!s.active && s.cooldown <= 0) {
      s.active = true;
      s.life = 0;
      s.pos.set(def.pos[0] - 1.6, def.pos[1] + 0.9, def.pos[2]);
      s.vel.set(def.dir[0], def.dir[1], def.dir[2]).normalize().multiplyScalar(12);
      s.cooldown = 2.6;
    }

    if (ball) ball.visible = s.active;
    if (!s.active || !ball) return;

    s.life += dt;
    s.vel.y -= 10 * dt;
    s.pos.addScaledVector(s.vel, dt);
    ball.position.copy(s.pos);

    if (playerState.position.distanceTo(s.pos) < 1.05) {
      playerState.api.damage(s.pos);
      s.active = false;
      return;
    }
    if (s.life > 2.2 || s.pos.y < -6) s.active = false;
  });

  return (
    <group>
      <group position={def.pos} rotation={[0, Math.PI, 0]}>
        <Model path={MODELS.cannon} scale={0.8} />
      </group>
      <group ref={ballRef} visible={false}>
        <Model path={MODELS.cannonball} scale={1.3} />
      </group>
    </group>
  );
}

function Bomb({ pos }: { pos: Vec3 }) {
  const group = useRef<THREE.Group>(null);
  const hitAt = useRef(0);

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.position.y = pos[1] + Math.sin(t * 1.7 + pos[0]) * 0.4;
    g.rotation.y += 0.012;
    if (!playable() || performance.now() - hitAt.current < 900) return;
    if (playerState.position.distanceTo(g.position) < 1.25) {
      hitAt.current = performance.now();
      playerState.api.damage(g.position);
    }
  });

  return (
    <group ref={group} position={pos}>
      <Model path={MODELS.bomb} scale={1.15} />
    </group>
  );
}

function SpikyBall({ def }: { def: PatrolDef }) {
  const group = useRef<THREE.Group>(null);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const offset = Math.sin(state.clock.elapsedTime * def.speed) * def.range;
    if (def.axis === "x") g.position.x = def.pos[0] + offset;
    else g.position.z = def.pos[2] + offset;
    g.rotation.z -= dt * 4;
    if (playable() && playerState.position.distanceTo(g.position) < 1.15) {
      playerState.api.damage(g.position);
    }
  });

  return (
    <group ref={group} position={def.pos}>
      <Model path={MODELS.spikyBall} scale={1.15} />
    </group>
  );
}

export function Hazards() {
  return (
    <>
      {SAWS.map((def, i) => (
        <Saw key={`saw-${i}`} def={def} />
      ))}
      {SPIKES.map((pos, i) => (
        <Spikes key={`spikes-${i}`} pos={pos} />
      ))}
      {SPIKE_TRAPS.map((pos, i) => (
        <SpikeTrap key={`trap-${i}`} pos={pos} />
      ))}
      {CANNONS.map((def, i) => (
        <Cannon key={`cannon-${i}`} def={def} />
      ))}
      {BOMBS.map((pos, i) => (
        <Bomb key={`bomb-${i}`} pos={pos} />
      ))}
      {SPIKY_BALLS.map((def, i) => (
        <SpikyBall key={`spiky-${i}`} def={def} />
      ))}
    </>
  );
}
