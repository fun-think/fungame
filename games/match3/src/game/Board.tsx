import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { RigidBody, type RapierRigidBody } from "@react-three/rapier";
import { CUBE_COLORS, findClearIds, randomColor, type Cube } from "./match";
import { useGameStore } from "./store";

const BOARD_SIZE = 5;
const SPACING = 1.2;
const CUBE_SIZE = 1;
const CUBE_VISUAL_SIZE = CUBE_SIZE * 0.92;
const SPAWN_HEIGHT = 6;

let nextCubeId = 0;

interface CubeData extends Cube {
  position: [number, number, number];
}

function createInitialCubes(): CubeData[] {
  const cubes: CubeData[] = [];
  const offset = (BOARD_SIZE - 1) / 2;

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      cubes.push({
        id: nextCubeId++,
        color: randomColor(),
        position: [(col - offset) * SPACING, CUBE_SIZE / 2, (row - offset) * SPACING],
      });
    }
  }

  return cubes;
}

function cubeIdOf(rigidBody: RapierRigidBody | undefined): number | undefined {
  return (rigidBody?.userData as { cubeId?: number } | undefined)?.cubeId;
}

export function Board() {
  const [cubes, setCubes] = useState<CubeData[]>(createInitialCubes);
  const cubesRef = useRef(cubes);
  const linksRef = useRef(new Map<number, Set<number>>());
  const dirtyRef = useRef(false);
  const addClear = useGameStore((state) => state.addClear);

  useEffect(() => {
    cubesRef.current = cubes;
  }, [cubes]);

  const link = (a: number, b: number) => {
    if (a === b) return;
    let set = linksRef.current.get(a);
    if (!set) {
      set = new Set();
      linksRef.current.set(a, set);
    }
    set.add(b);
    dirtyRef.current = true;
  };

  const unlink = (a: number, b: number) => {
    linksRef.current.get(a)?.delete(b);
    dirtyRef.current = true;
  };

  useFrame(() => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;

    const links: [number, number][] = [];
    linksRef.current.forEach((set, from) => {
      set.forEach((to) => links.push([from, to]));
    });

    const clearIds = findClearIds(cubesRef.current, links);
    if (clearIds.length === 0) return;

    const removed = new Set(clearIds);
    const cleared = cubesRef.current.filter((cube) => removed.has(cube.id));
    const respawned: CubeData[] = cleared.map((cube, index) => ({
      id: nextCubeId++,
      color: randomColor(),
      position: [cube.position[0], SPAWN_HEIGHT + index * 0.15, cube.position[2]],
    }));

    linksRef.current.forEach((set) => {
      removed.forEach((id) => set.delete(id));
    });
    removed.forEach((id) => linksRef.current.delete(id));

    const remaining = cubesRef.current.filter((cube) => !removed.has(cube.id));
    cubesRef.current = remaining.concat(respawned);
    setCubes(cubesRef.current);
    addClear(clearIds.length);
  });

  return (
    <group>
      {cubes.map((cube) => (
        <RigidBody
          key={cube.id}
          position={cube.position}
          colliders="cuboid"
          density={0.3}
          friction={0.7}
          restitution={0.05}
          linearDamping={0.5}
          angularDamping={0.8}
          userData={{ cubeId: cube.id }}
          onCollisionEnter={({ other }) => {
            const otherId = cubeIdOf(other.rigidBody);
            if (otherId !== undefined) link(cube.id, otherId);
          }}
          onCollisionExit={({ other }) => {
            const otherId = cubeIdOf(other.rigidBody);
            if (otherId !== undefined) unlink(cube.id, otherId);
          }}
        >
          <RoundedBox
            args={[CUBE_VISUAL_SIZE, CUBE_VISUAL_SIZE, CUBE_VISUAL_SIZE]}
            radius={0.12}
            smoothness={4}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={CUBE_COLORS[cube.color]} roughness={0.35} metalness={0.15} />
          </RoundedBox>
        </RigidBody>
      ))}
    </group>
  );
}
