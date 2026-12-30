import { WORLD } from "../../game/layout";
import { BX, CY, RB, SP, TO } from "../primitives";
import { RoomShell, RoomWindow } from "./RoomShell";
import { backsplashTexture, checkerFloorTexture } from "./textures";

function DiningChair({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RB p={[0, 0.46, 0]} s={[0.56, 0.08, 0.54]} r={0.05} color="#d9a878" />
      <RB p={[0, 0.83, -0.24]} s={[0.54, 0.52, 0.07]} r={0.05} color="#d9a878" />
      <RB p={[0, 0.68, -0.24]} s={[0.36, 0.12, 0.06]} r={0.03} color="#c98f66" />
      {[
        [-0.22, -0.21],
        [0.22, -0.21],
        [-0.22, 0.21],
        [0.22, 0.21],
      ].map(([x, z], i) => (
        <BX key={i} p={[x, 0.22, z]} s={[0.055, 0.44, 0.055]} color="#b9825a" />
      ))}
    </group>
  );
}

/** 明亮厨房：靠墙操作台、冰箱、餐桌与吊灯 */
export function Kitchen() {
  return (
    <RoomShell wallColor="#dcebe3" floorMap={checkerFloorTexture()}>
      {/* 操作台前的小地垫 */}
      <RB p={[-1.7, 0.015, -1.9]} s={[2.8, 0.03, 0.72]} r={0.05} color="#e9c1a0" roughness={0.95} noShadow />

      {/* 靠墙操作台（台面顶面 y=0.92） */}
      <group>
        <RB p={[-1.7, 0.44, -2.875]} s={[5.0, 0.88, 0.82]} r={0.04} color="#9fbfb0" />
        <RB p={[-1.7, 0.88, -2.88]} s={[5.12, 0.08, 0.94]} r={0.03} color="#f5eee0" roughness={0.55} />
        {/* 柜门与把手 */}
        {[-3.7, -2.7, -1.7, -0.7, 0.3].map((x) => (
          <group key={x}>
            <RB p={[x, 0.42, -2.44]} s={[0.86, 0.66, 0.04]} r={0.02} color="#b7d2c5" />
            <SP p={[x + 0.28, 0.56, -2.41]} r={0.032} color="#d9a441" metalness={0.5} roughness={0.35} />
          </group>
        ))}
        {/* 踢脚凹槽 */}
        <BX p={[-1.7, 0.05, -2.44]} s={[4.9, 0.1, 0.02]} color="#7fa392" noShadow />
      </group>

      {/* 瓷砖背墙 */}
      <mesh position={[-1.7, 1.36, WORLD.backZ + 0.02]}>
        <planeGeometry args={[5.12, 0.88]} />
        <meshStandardMaterial map={backsplashTexture()} roughness={0.6} />
      </mesh>

      {/* 墙面置物架与小罐子 */}
      <group>
        <RB p={[-3.35, 2.28, -3.2]} s={[1.5, 0.06, 0.3]} r={0.02} color="#c98f66" />
        <BX p={[-3.9, 2.16, -3.29]} s={[0.06, 0.2, 0.12]} color="#b9825a" />
        <BX p={[-2.8, 2.16, -3.29]} s={[0.06, 0.2, 0.12]} color="#b9825a" />
        <CY p={[-3.75, 2.43, -3.2]} rt={0.085} h={0.24} color="#e07a5f" />
        <CY p={[-3.75, 2.56, -3.2]} rt={0.09} h={0.03} color="#c9644b" />
        <CY p={[-3.42, 2.4, -3.2]} rt={0.07} h={0.18} color="#e7b24c" />
        <CY p={[-3.42, 2.5, -3.2]} rt={0.075} h={0.025} color="#d39a33" />
        <CY p={[-3.1, 2.45, -3.2]} rt={0.08} h={0.28} color="#7fa392" />
        <CY p={[-3.1, 2.6, -3.2]} rt={0.085} h={0.03} color="#648a79" />
      </group>

      {/* 炊具挂杆 */}
      <group>
        <CY p={[0.25, 2.0, WORLD.backZ + 0.08]} rt={0.02} h={0.9} rot={[0, 0, Math.PI / 2]} color="#b0b8b5" metalness={0.5} roughness={0.35} />
        <TO p={[0.0, 1.78, WORLD.backZ + 0.09]} r={0.085} t={0.018} color="#8a9992" metalness={0.4} />
        <BX p={[0.0, 1.88, WORLD.backZ + 0.09]} s={[0.03, 0.3, 0.03]} color="#8a9992" />
        <TO p={[0.5, 1.82, WORLD.backZ + 0.09]} r={0.07} t={0.018} color="#8a9992" metalness={0.4} />
        <BX p={[0.5, 1.9, WORLD.backZ + 0.09]} s={[0.03, 0.24, 0.03]} color="#8a9992" />
      </group>

      {/* 冰箱 */}
      <group>
        <RB p={[1.7, 1.125, -2.87]} s={[1.15, 2.25, 0.86]} r={0.08} color="#e3ece7" roughness={0.42} metalness={0.12} />
        <BX p={[1.7, 1.55, -2.43]} s={[1.08, 0.028, 0.02]} color="#b8c7c0" />
        <CY p={[1.24, 1.88, -2.4]} rt={0.025} h={0.46} color="#8a9992" metalness={0.5} roughness={0.35} />
        <CY p={[1.24, 1.12, -2.4]} rt={0.025} h={0.38} color="#8a9992" metalness={0.5} roughness={0.35} />
        {/* 冰箱贴 */}
        <CY p={[1.9, 1.95, -2.425]} rt={0.045} h={0.02} rot={[Math.PI / 2, 0, 0]} color="#e8734a" />
        <CY p={[2.05, 1.78, -2.425]} rt={0.035} h={0.02} rot={[Math.PI / 2, 0, 0]} color="#e7b24c" />
      </group>

      {/* 餐桌（桌面顶面 y=0.82） */}
      <group>
        <RB p={[2.55, 0.78, -0.65]} s={[2.6, 0.08, 1.5]} r={0.04} color="#d9a878" />
        <RB p={[2.55, 0.826, -0.65]} s={[0.5, 0.012, 1.42]} r={0.005} color="#f3e2c4" noShadow />
        {[
          [1.4, -1.28],
          [3.7, -1.28],
          [1.4, 0.0],
          [3.7, 0.0],
        ].map(([x, z], i) => (
          <BX key={i} p={[x, 0.38, z]} s={[0.1, 0.74, 0.1]} color="#b9825a" />
        ))}
        {/* 桌面中央小摆件：小花瓶（装饰，不参与玩法） */}
        <CY p={[2.55, 0.96, -1.0]} rt={0.05} rb={0.08} h={0.2} color="#f2ead9" />
        <SP p={[2.55, 1.12, -1.0]} r={0.06} color="#f29ca3" roughness={0.7} />
        <CY p={[2.55, 1.07, -1.0]} rt={0.012} h={0.1} color="#5d9a6b" />
      </group>

      <DiningChair position={[0.78, 0, -0.65]} rotationY={Math.PI / 2} />
      <DiningChair position={[4.32, 0, -0.65]} rotationY={-Math.PI / 2} />

      {/* 吊灯 */}
      <group>
        <CY p={[2.55, 3.05, -0.65]} rt={0.012} h={1.0} color="#5b6678" noShadow />
        <CY p={[2.55, 2.47, -0.65]} rt={0.08} rb={0.32} h={0.28} seg={24} color="#e07a5f" noShadow />
        <mesh position={[2.55, 2.36, -0.65]}>
          <sphereGeometry args={[0.075, 16, 12]} />
          <meshStandardMaterial color="#fff3c4" emissive="#ffe2a0" emissiveIntensity={1.2} />
        </mesh>
        <pointLight position={[2.55, 2.3, -0.65]} intensity={9} distance={4.5} decay={2} color="#ffe2b0" />
      </group>

      <RoomWindow x={-1.3} y={2.85} w={1.3} h={1.1} variant="noon" />

      {/* 墙上的小圆钟（装饰） */}
      <group position={[-4.15, 2.85, WORLD.backZ + 0.03]}>
        <CY p={[0, 0, 0.02]} rt={0.22} h={0.04} rot={[Math.PI / 2, 0, 0]} color="#fbf4e6" />
        <TO p={[0, 0, 0.045]} r={0.22} t={0.025} color="#c98f66" />
        <BX p={[0.03, 0.06, 0.06]} s={[0.02, 0.12, 0.01]} rot={[0, 0, -0.6]} color="#5b4636" />
        <BX p={[-0.04, 0.03, 0.06]} s={[0.018, 0.09, 0.01]} rot={[0, 0, 0.7]} color="#5b4636" />
      </group>
    </RoomShell>
  );
}
