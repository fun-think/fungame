import { Grid, RoundedBox } from "@react-three/drei";
import { GRID } from "../game/constants";

/** 围墙厚度 */
const WALL_T = 0.36;
/** 围墙高度 */
const WALL_H = 0.6;
/** 围墙中心到棋盘中心的距离 */
const WALL_OFFSET = GRID / 2 + WALL_T / 2;
/** 沿 x 方向围墙的长度(含两端转角) */
const WALL_LONG = GRID + WALL_T * 2;

/** 地板、网格与发光围墙 */
export function Board() {
  return (
    <group>
      {/* 底座 */}
      <RoundedBox
        args={[GRID + 1.6, 1, GRID + 1.6]}
        radius={0.22}
        smoothness={4}
        position={[0, -0.52, 0]}
        receiveShadow
      >
        <meshStandardMaterial color="#131b2e" roughness={0.85} metalness={0.1} />
      </RoundedBox>

      {/* 可活动区域的网格 */}
      <Grid
        position={[0, 0.02, 0]}
        args={[GRID, GRID]}
        cellSize={1}
        cellThickness={0.8}
        cellColor="#26365a"
        sectionSize={GRID}
        sectionThickness={1.4}
        sectionColor="#3ddc97"
        fadeDistance={70}
        fadeStrength={1}
      />

      {/* 四面围墙 */}
      {[
        { args: [WALL_LONG, WALL_H, WALL_T], position: [0, WALL_H / 2, -WALL_OFFSET] },
        { args: [WALL_LONG, WALL_H, WALL_T], position: [0, WALL_H / 2, WALL_OFFSET] },
        { args: [WALL_T, WALL_H, GRID], position: [-WALL_OFFSET, WALL_H / 2, 0] },
        { args: [WALL_T, WALL_H, GRID], position: [WALL_OFFSET, WALL_H / 2, 0] },
      ].map((wall, i) => (
        <RoundedBox
          key={i}
          args={wall.args as [number, number, number]}
          radius={0.08}
          smoothness={3}
          position={wall.position as [number, number, number]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#20304f"
            roughness={0.35}
            metalness={0.35}
            emissive="#0f3b2c"
            emissiveIntensity={0.55}
          />
        </RoundedBox>
      ))}
    </group>
  );
}
