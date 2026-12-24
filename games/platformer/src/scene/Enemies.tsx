import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { Model, MODELS } from "../game/assets";
import { playerState } from "../game/runtime";
import { useGameStore } from "../game/store";
import { BEES, CRABS, SKULLS, type PatrolDef } from "../game/levelData";

function playable(): boolean {
  return useGameStore.getState().phase === "playing";
}

function tryHit(x: number, z: number, baseY: number, radius: number) {
  if (!playable()) return;
  const p = playerState.position;
  const dx = p.x - x;
  const dz = p.z - z;
  const dy = p.y - baseY;
  if (dx * dx + dz * dz < radius * radius && dy > -0.4 && dy < 2.2) {
    playerState.api.damage(p.clone().set(x, baseY + 0.8, z));
  }
}

interface GroundEnemyProps {
  def: PatrolDef;
  path: string;
  clip: string;
  scale: number;
  radius: number;
}

function GroundEnemy({ def, path, clip, scale, radius }: GroundEnemyProps) {
  const root = useRef<THREE.Group>(null);
  const { animations } = useGLTF(path);
  const { actions } = useAnimations(animations, root);

  useEffect(() => {
    const action = actions[clip];
    action?.reset().fadeIn(0.2).play();
    return () => {
      action?.fadeOut(0.2);
    };
  }, [actions, clip]);

  useFrame((state) => {
    const group = root.current;
    if (!group) return;
    const t = state.clock.elapsedTime;
    const offset = Math.sin(t * def.speed) * def.range;
    const dir = Math.cos(t * def.speed);

    if (def.axis === "x") {
      group.position.x = def.pos[0] + offset;
      group.rotation.y = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      group.position.z = def.pos[2] + offset;
      group.rotation.y = dir >= 0 ? 0 : Math.PI;
    }

    const action = actions[clip];
    if (action) action.setEffectiveTimeScale(playable() ? 1 : 0.35);

    tryHit(group.position.x, group.position.z, def.pos[1], radius);
  });

  return (
    <group ref={root} position={def.pos}>
      <Model path={path} scale={scale} />
    </group>
  );
}

function Bee({ def }: { def: { pos: [number, number, number]; radius: number; speed: number } }) {
  const root = useRef<THREE.Group>(null);
  const { animations } = useGLTF(MODELS.bee);
  const { actions } = useAnimations(animations, root);

  useEffect(() => {
    const action = actions["Flying"];
    action?.reset().play();
    return () => {
      action?.fadeOut(0.2);
    };
  }, [actions]);

  useFrame((state) => {
    const group = root.current;
    if (!group) return;
    const t = state.clock.elapsedTime;
    const angle = t * def.speed;
    group.position.x = def.pos[0] + Math.cos(angle) * def.radius;
    group.position.z = def.pos[2] + Math.sin(angle) * def.radius;
    group.position.y = def.pos[1] + Math.sin(t * 2.2) * 0.5;
    group.rotation.y = -angle;
    tryHit(group.position.x, group.position.z, group.position.y - 0.3, 1.25);
  });

  return (
    <group ref={root} position={def.pos}>
      <Model path={MODELS.bee} scale={0.8} />
    </group>
  );
}

export function Enemies() {
  return (
    <>
      {CRABS.map((def, i) => (
        <GroundEnemy key={`crab-${i}`} def={def} path={MODELS.crab} clip="Walk" scale={0.85} radius={1.3} />
      ))}
      {SKULLS.map((def, i) => (
        <GroundEnemy key={`skull-${i}`} def={def} path={MODELS.skull} clip="Walk" scale={0.9} radius={1.05} />
      ))}
      {BEES.map((def, i) => (
        <Bee key={`bee-${i}`} def={def} />
      ))}
    </>
  );
}
