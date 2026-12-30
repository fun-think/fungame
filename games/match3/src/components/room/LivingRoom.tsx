import { CY, RB, SP } from "../primitives";
import { RoomShell, RoomWindow, WallArt } from "./RoomShell";
import { livingRugTexture, woodFloorTexture } from "./textures";

/** 惬意客厅：沙发、茶几、边柜、落地灯与大窗户 */
export function LivingRoom() {
  return (
    <RoomShell wallColor="#efe0c6" floorMap={woodFloorTexture("deep")}>
      {/* 几何纹大地毯 */}
      <mesh position={[-0.2, 0.012, 0.7]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.6, 3.8]} />
        <meshStandardMaterial map={livingRugTexture()} roughness={0.95} />
      </mesh>

      {/* 沙发（坐垫顶面 y≈0.52） */}
      <group>
        <RB p={[-2.3, 0.16, -2.1]} s={[3.2, 0.32, 1.7]} r={0.08} color="#6d8fb3" roughness={0.95} />
        {[-3.12, -2.3, -1.48].map((x) => (
          <group key={x}>
            <RB p={[x, 0.4, -1.95]} s={[0.98, 0.24, 1.3]} r={0.08} color="#7fa0c2" roughness={0.95} />
            <RB p={[x, 0.82, -2.56]} s={[0.94, 0.62, 0.16]} r={0.08} color="#8fb0d0" roughness={0.95} />
          </group>
        ))}
        <RB p={[-2.3, 0.68, -2.78]} s={[3.2, 1.3, 0.34]} r={0.1} color="#6d8fb3" roughness={0.95} />
        <RB p={[-3.75, 0.4, -2.1]} s={[0.28, 0.8, 1.7]} r={0.08} color="#6d8fb3" roughness={0.95} />
        <RB p={[-0.85, 0.4, -2.1]} s={[0.28, 0.8, 1.7]} r={0.08} color="#6d8fb3" roughness={0.95} />
        {/* 沙发腿 */}
        {[
          [-3.7, -2.8],
          [-0.9, -2.8],
          [-3.7, -1.4],
          [-0.9, -1.4],
        ].map(([x, z], i) => (
          <CY key={i} p={[x, 0.04, z]} rt={0.05} rb={0.04} h={0.08} color="#8a6a4f" />
        ))}
      </group>

      {/* 边柜（台面顶面 y=0.8） */}
      <group>
        <RB p={[3.25, 0.36, -2.93]} s={[2.0, 0.72, 0.68]} r={0.05} color="#d9b38c" />
        <RB p={[3.25, 0.77, -2.93]} s={[2.08, 0.06, 0.76]} r={0.02} color="#c98f66" />
        <RB p={[2.75, 0.38, -2.585]} s={[0.86, 0.54, 0.04]} r={0.02} color="#e7c9a4" />
        <RB p={[3.75, 0.38, -2.585]} s={[0.86, 0.54, 0.04]} r={0.02} color="#e7c9a4" />
        <SP p={[3.12, 0.42, -2.555]} r={0.03} color="#b9825a" />
        <SP p={[3.38, 0.42, -2.555]} r={0.03} color="#b9825a" />
      </group>

      {/* 茶几（桌面顶面 y=0.44） */}
      <group>
        <RB p={[-0.4, 0.405, 0.5]} s={[2.2, 0.07, 1.2]} r={0.04} color="#c98f66" />
        {[
          [-1.42, -0.03],
          [0.62, -0.03],
          [-1.42, 1.03],
          [0.62, 1.03],
        ].map(([x, z], i) => (
          <RB key={i} p={[x, 0.185, z]} s={[0.07, 0.37, 0.07]} r={0.02} color="#b9825a" />
        ))}
        <RB p={[-0.4, 0.14, 0.5]} s={[1.9, 0.04, 0.95]} r={0.02} color="#b9825a" />
      </group>

      {/* 落地灯 */}
      <group>
        <CY p={[-4.25, 0.03, -0.5]} rt={0.22} rb={0.24} h={0.06} color="#5b6678" metalness={0.4} roughness={0.4} />
        <CY p={[-4.25, 1.0, -0.5]} rt={0.025} h={1.9} color="#d9a441" metalness={0.45} roughness={0.35} />
        <mesh position={[-4.25, 2.08, -0.5]}>
          <cylinderGeometry args={[0.16, 0.3, 0.36, 24, 1, true]} />
          <meshStandardMaterial color="#f6e2bd" roughness={0.9} side={2} emissive="#ffd9a0" emissiveIntensity={0.35} />
        </mesh>
        <mesh position={[-4.25, 2.02, -0.5]}>
          <sphereGeometry args={[0.07, 14, 10]} />
          <meshStandardMaterial color="#fff3c4" emissive="#ffe2a0" emissiveIntensity={1.1} />
        </mesh>
        <pointLight position={[-4.2, 2.0, -0.4]} intensity={7} distance={4} decay={2} color="#ffd9a0" />
      </group>

      {/* 角落装饰绿植 */}
      <group position={[4.22, 0, -1.35]}>
        <CY p={[0, 0.2, 0]} rt={0.22} rb={0.17} h={0.4} seg={22} color="#e8dcc8" />
        <CY p={[0, 0.405, 0]} rt={0.23} h={0.05} color="#d6c7ae" />
        <SP p={[0, 0.68, 0]} r={0.24} s={[0.95, 1.15, 0.95]} color="#5d9a6b" roughness={0.8} />
        <SP p={[-0.16, 0.96, 0.02]} r={0.18} s={[0.9, 1.2, 0.8]} color="#6fae7a" roughness={0.8} />
        <SP p={[0.16, 1.0, -0.02]} r={0.17} s={[0.85, 1.2, 0.8]} color="#4f8a5e" roughness={0.8} />
        <SP p={[0.02, 1.24, 0.03]} r={0.15} s={[0.8, 1.15, 0.75]} color="#79b884" roughness={0.8} />
      </group>

      <RoomWindow x={3.25} y={2.78} w={1.4} h={1.15} variant="sunset" />
      <WallArt x={-2.95} y={2.82} variant="hills" />
      <WallArt x={-1.75} y={2.66} w={0.52} h={0.64} variant="botanical" />
      <WallArt x={-0.5} y={2.78} variant="sun" />
    </RoomShell>
  );
}
