import type { ReactNode } from "react";
import type { Texture } from "three";
import { WORLD } from "../../game/layout";
import { artTexture, windowSkyTexture } from "./textures";
import { BX, RB } from "../primitives";

const FLOOR_DEPTH = WORLD.floorFrontZ - WORLD.backZ;
const FLOOR_CENTER_Z = (WORLD.floorFrontZ + WORLD.backZ) / 2;

/** 房间外壳：地板厚板 + 三面墙 + 踢脚线 */
export function RoomShell({
  wallColor,
  floorMap,
  children,
}: {
  wallColor: string;
  floorMap: Texture;
  children?: ReactNode;
}) {
  const trim = "#fbf4e6";
  return (
    <group>
      {/* 地板底座（娃娃屋式厚板） */}
      <RB
        p={[0, -0.14, FLOOR_CENTER_Z]}
        s={[WORLD.floorW + 0.36, 0.28, FLOOR_DEPTH + 0.36]}
        r={0.12}
        color="#a37a56"
        roughness={0.9}
      />
      {/* 地板贴图面 */}
      <mesh position={[0, 0.002, FLOOR_CENTER_Z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[WORLD.floorW, FLOOR_DEPTH]} />
        <meshStandardMaterial map={floorMap} roughness={0.82} metalness={0} />
      </mesh>

      {/* 后墙 */}
      <RB
        p={[0, WORLD.wallH / 2, WORLD.backZ - 0.11]}
        s={[WORLD.floorW + 0.36, WORLD.wallH, 0.22]}
        r={0.06}
        color={wallColor}
        roughness={0.95}
      />
      {/* 左墙 */}
      <RB
        p={[-WORLD.halfW - 0.11, WORLD.wallH / 2, FLOOR_CENTER_Z]}
        s={[0.22, WORLD.wallH, FLOOR_DEPTH + 0.22]}
        r={0.06}
        color={wallColor}
        roughness={0.95}
      />
      {/* 右墙 */}
      <RB
        p={[WORLD.halfW + 0.11, WORLD.wallH / 2, FLOOR_CENTER_Z]}
        s={[0.22, WORLD.wallH, FLOOR_DEPTH + 0.22]}
        r={0.06}
        color={wallColor}
        roughness={0.95}
      />

      {/* 踢脚线 */}
      <BX p={[0, 0.075, WORLD.backZ + 0.025]} s={[WORLD.floorW, 0.15, 0.05]} color={trim} noShadow />
      <BX p={[-WORLD.halfW + 0.025, 0.075, FLOOR_CENTER_Z]} s={[0.05, 0.15, FLOOR_DEPTH + 0.05]} color={trim} noShadow />
      <BX p={[WORLD.halfW - 0.025, 0.075, FLOOR_CENTER_Z]} s={[0.05, 0.15, FLOOR_DEPTH + 0.05]} color={trim} noShadow />

      {/* 墙顶收边 */}
      <BX p={[0, WORLD.wallH + 0.02, WORLD.backZ - 0.11]} s={[WORLD.floorW + 0.4, 0.08, 0.3]} color={trim} noShadow />
      <BX p={[-WORLD.halfW - 0.11, WORLD.wallH + 0.02, FLOOR_CENTER_Z]} s={[0.3, 0.08, FLOOR_DEPTH + 0.3]} color={trim} noShadow />
      <BX p={[WORLD.halfW + 0.11, WORLD.wallH + 0.02, FLOOR_CENTER_Z]} s={[0.3, 0.08, FLOOR_DEPTH + 0.3]} color={trim} noShadow />

      {children}
    </group>
  );
}

/** 后墙上的窗户（带天空贴图、窗棂与窗台） */
export function RoomWindow({
  x,
  y,
  w,
  h,
  variant,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  variant: "morning" | "noon" | "sunset";
}) {
  const frame = "#fbf4e6";
  const tex = windowSkyTexture(variant);
  const z = WORLD.backZ + 0.015;
  return (
    <group position={[x, y, z]}>
      {/* 外框 */}
      <RB p={[0, 0, 0.02]} s={[w + 0.22, h + 0.22, 0.08]} r={0.03} color={frame} noShadow />
      {/* 玻璃与风景 */}
      <mesh position={[0, 0, 0.068]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
      {/* 窗棂 */}
      <BX p={[0, 0, 0.082]} s={[0.045, h, 0.03]} color={frame} noShadow />
      <BX p={[0, 0, 0.082]} s={[w, 0.045, 0.03]} color={frame} noShadow />
      {/* 窗台板 */}
      <RB p={[0, -h / 2 - 0.14, 0.11]} s={[w + 0.36, 0.07, 0.22]} r={0.025} color={frame} noShadow />
    </group>
  );
}

/** 后墙装饰画 */
export function WallArt({
  x,
  y,
  w = 0.66,
  h = 0.82,
  variant,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  variant: "sun" | "hills" | "botanical";
}) {
  const tex = artTexture(variant);
  const z = WORLD.backZ + 0.015;
  return (
    <group position={[x, y, z]}>
      <RB p={[0, 0, 0.025]} s={[w + 0.1, h + 0.1, 0.05]} r={0.02} color="#b98a5e" noShadow />
      <mesh position={[0, 0, 0.052]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
    </group>
  );
}
