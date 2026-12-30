import { WORLD } from "../../game/layout";
import { BX, CY, RB, SP } from "../primitives";
import { RoomShell, RoomWindow, WallArt } from "./RoomShell";
import { bedroomRugTexture, woodFloorTexture } from "./textures";

function Chair({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RB p={[0, 0.44, 0]} s={[0.6, 0.09, 0.58]} r={0.05} color="#9fb8a4" />
      <RB p={[0, 0.82, -0.26]} s={[0.58, 0.56, 0.08]} r={0.05} color="#9fb8a4" />
      {[
        [-0.24, -0.23],
        [0.24, -0.23],
        [-0.24, 0.23],
        [0.24, 0.23],
      ].map(([x, z], i) => (
        <BX key={i} p={[x, 0.21, z]} s={[0.06, 0.42, 0.06]} color="#b9825a" />
      ))}
    </group>
  );
}

/** 温馨卧室：床、床头柜、书桌与飘窗 */
export function Bedroom() {
  return (
    <RoomShell wallColor="#f6e0cd" floorMap={woodFloorTexture("warm")}>
      {/* 条纹地毯 */}
      <mesh position={[-0.4, 0.012, 1.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 2.9]} />
        <meshStandardMaterial map={bedroomRugTexture()} roughness={0.95} />
      </mesh>

      {/* 床（床垫/毯子顶面 y≈0.66，与锚点一致） */}
      <group>
        <RB p={[-2.5, 0.16, -2.075]} s={[2.9, 0.32, 2.45]} r={0.07} color="#b9825a" />
        <RB p={[-2.5, 0.46, -2.08]} s={[2.78, 0.3, 2.32]} r={0.1} color="#fff6e8" roughness={0.95} />
        <RB p={[-2.5, 0.615, -1.5]} s={[2.82, 0.09, 1.26]} r={0.04} color="#e9a78f" roughness={0.95} />
        <RB p={[-2.5, 0.655, -2.1]} s={[2.82, 0.05, 0.18]} r={0.025} color="#f3c3ad" roughness={0.95} />
        {/* 床头板 */}
        <RB p={[-2.5, 0.62, -3.25]} s={[3.04, 1.24, 0.18]} r={0.08} color="#c98f66" />
        {/* 床尾装饰条 */}
        <RB p={[-2.5, 0.13, -0.87]} s={[2.94, 0.14, 0.08]} r={0.03} color="#a06f4c" />
      </group>

      {/* 床头柜（顶面 y=0.68） */}
      <group>
        <RB p={[-0.35, 0.3, -2.9]} s={[0.94, 0.6, 0.8]} r={0.05} color="#f2e2cc" />
        <RB p={[-0.35, 0.65, -2.9]} s={[1.02, 0.06, 0.86]} r={0.02} color="#c98f66" />
        <RB p={[-0.35, 0.42, -2.49]} s={[0.8, 0.32, 0.04]} r={0.02} color="#fbf0de" />
        <SP p={[-0.35, 0.42, -2.455]} r={0.035} color="#b9825a" />
      </group>

      {/* 书桌（桌面顶面 y=0.82） */}
      <group>
        <RB p={[2.6, 0.78, -2.8]} s={[2.5, 0.08, 1.0]} r={0.03} color="#c98f66" />
        {[
          [1.45, -3.22],
          [3.75, -3.22],
          [1.45, -2.38],
          [3.75, -2.38],
        ].map(([x, z], i) => (
          <BX key={i} p={[x, 0.37, z]} s={[0.08, 0.74, 0.08]} color="#b9825a" />
        ))}
        {/* 抽屉柜 */}
        <RB p={[3.3, 0.63, -2.8]} s={[0.8, 0.22, 0.88]} r={0.03} color="#e7c9a4" />
        <SP p={[3.3, 0.63, -2.345]} r={0.03} color="#b9825a" />
        {/* 桌面小摆件：笔筒 */}
        <CY p={[1.58, 0.89, -3.12]} rt={0.055} h={0.13} color="#9fb8a4" />
        <CY p={[1.55, 1.02, -3.12]} rt={0.012} h={0.14} rot={[0, 0, 0.2]} color="#e8734a" />
        <CY p={[1.62, 1.02, -3.12]} rt={0.012} h={0.13} rot={[0, 0, -0.18]} color="#5d8f8b" />
      </group>

      <Chair position={[1.1, 0, -1.68]} rotationY={0.42} />

      {/* 墙角装饰绿植 */}
      <group position={[4.15, 0, -0.75]}>
        <CY p={[0, 0.19, 0]} rt={0.2} rb={0.15} h={0.38} seg={22} color="#e8dcc8" />
        <CY p={[0, 0.385, 0]} rt={0.21} h={0.05} color="#d6c7ae" />
        <SP p={[0, 0.62, 0]} r={0.22} s={[0.95, 1.1, 0.95]} color="#5d9a6b" roughness={0.8} />
        <SP p={[-0.14, 0.86, 0.02]} r={0.17} s={[0.9, 1.15, 0.8]} color="#6fae7a" roughness={0.8} />
        <SP p={[0.15, 0.92, -0.02]} r={0.16} s={[0.85, 1.2, 0.8]} color="#4f8a5e" roughness={0.8} />
        <SP p={[0.02, 1.12, 0.03]} r={0.14} s={[0.8, 1.15, 0.75]} color="#79b884" roughness={0.8} />
      </group>

      {/* 窗户与装饰画 */}
      <RoomWindow x={2.6} y={2.78} w={1.5} h={1.15} variant="morning" />
      <WallArt x={-1.95} y={2.82} variant="sun" />
      <WallArt x={-0.86} y={2.68} w={0.52} h={0.64} variant="botanical" />

      {/* 左右墙上的小挂画 */}
      <group position={[-WORLD.halfW + 0.02, 2.8, -0.6]} rotation={[0, Math.PI / 2, 0]}>
        <RB p={[0, 0, 0.025]} s={[0.7, 0.86, 0.05]} r={0.02} color="#b98a5e" noShadow />
        <mesh position={[0, 0, 0.055]}>
          <planeGeometry args={[0.6, 0.76]} />
          <meshStandardMaterial color="#f3e2c4" roughness={0.9} />
        </mesh>
      </group>
    </RoomShell>
  );
}
