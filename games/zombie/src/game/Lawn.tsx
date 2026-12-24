import { useMemo } from "react";
import * as THREE from "three";
import { COLS, ROWS, CELL, laneX, laneZ } from "./config";
import { createGroundMaterials } from "./ground";
import { useGameStore } from "./store";

const cells = Array.from({ length: ROWS }, (_, row) =>
  Array.from({ length: COLS }, (_, col) => ({ row, col }))
).flat();

export function Lawn() {
  const selected = useGameStore((state) => state.selected);
  const hovered = useGameStore((state) => state.hovered);
  const plants = useGameStore((state) => state.plants);
  const setHovered = useGameStore((state) => state.setHovered);
  const placePlant = useGameStore((state) => state.placePlant);

  // 贴图生成一次就够；45 个格子共用几套材质，而不是每格一个材质实例
  const materials = useMemo(() => createGroundMaterials(), []);

  // 远景草地：贴图只负责草叶细部，大范围的明暗交给顶点色，
  // 这样整片地面不会因为贴图平铺而显得一模一样
  const meadowGeometry = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(90, 60, 36, 24);
    const position = geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const y = position.getY(i);
      const noise =
        Math.sin(x * 0.19 + 1.7) * 0.5 +
        Math.cos(y * 0.23 - 0.6) * 0.3 +
        Math.sin((x + y) * 0.07) * 0.45;
      const shade = 0.88 + noise * 0.1;
      colors[i * 3] = shade * 0.97;
      colors[i * 3 + 1] = shade;
      colors[i * 3 + 2] = shade * 0.93;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geometry;
  }, []);

  const occupied = useMemo(
    () => new Set(plants.map((plant) => `${plant.row}-${plant.col}`)),
    [plants]
  );

  const hoverValid =
    !!hovered && !!selected && !occupied.has(`${hovered.row}-${hovered.col}`);

  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, -0.08, 0]}
        geometry={meadowGeometry}
        receiveShadow
      >
        <primitive object={materials.meadow} attach="material" />
      </mesh>

      <mesh rotation-x={-Math.PI / 2} position={[-13.6, -0.04, 0]} receiveShadow>
        <planeGeometry args={[5.4, 18]} />
        <primitive object={materials.dirt} attach="material" />
      </mesh>

      {cells.map(({ row, col }) => {
        const light = (row + col) % 2 === 0;
        const variants = light ? materials.lawnLight : materials.lawnDark;
        const material = variants[(row * 5 + col * 3) % variants.length];
        return (
          <mesh
            key={`${row}-${col}`}
            rotation-x={-Math.PI / 2}
            position={[laneX(col), 0.01, laneZ(row)]}
            receiveShadow
            onClick={() => placePlant(row, col)}
            onPointerOver={() => setHovered({ row, col })}
            onPointerOut={() => setHovered(null)}
          >
            <planeGeometry args={[CELL * 0.965, CELL * 0.965]} />
            <primitive object={material} attach="material" />
          </mesh>
        );
      })}

      {hovered && selected && (
        <mesh
          rotation-x={-Math.PI / 2}
          position={[laneX(hovered.col), 0.05, laneZ(hovered.row)]}
        >
          <planeGeometry args={[CELL * 0.94, CELL * 0.94]} />
          <meshBasicMaterial
            color={hoverValid ? "#d9ff8a" : "#ff7767"}
            transparent
            opacity={0.45}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
