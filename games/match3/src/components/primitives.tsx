import { RoundedBox } from "@react-three/drei";
import type { Texture } from "three";

export type V3 = [number, number, number];

interface BoxProps {
  p: V3;
  s: V3;
  r?: number;
  color: string;
  roughness?: number;
  metalness?: number;
  rot?: V3;
  /** 不投射阴影（贴墙装饰等） */
  noShadow?: boolean;
}

/** 圆角方块（主力造型件） */
export function RB({ p, s, r = 0.04, color, roughness = 0.82, metalness = 0.02, rot, noShadow }: BoxProps) {
  const radius = Math.max(0.002, Math.min(r, Math.min(s[0], s[1], s[2]) / 2 - 0.002));
  return (
    <RoundedBox
      args={s}
      radius={radius}
      smoothness={3}
      position={p}
      rotation={rot}
      castShadow={!noShadow}
      receiveShadow={!noShadow}
    >
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </RoundedBox>
  );
}

/** 直角方块（细节件） */
export function BX({
  p,
  s,
  color,
  roughness = 0.82,
  metalness = 0.02,
  rot,
  noShadow,
}: BoxProps) {
  return (
    <mesh position={p} rotation={rot} castShadow={!noShadow} receiveShadow={!noShadow}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

export function CY({
  p,
  rt,
  rb,
  h,
  color,
  rot,
  seg = 20,
  roughness = 0.78,
  metalness = 0.02,
  noShadow,
}: {
  p: V3;
  rt: number;
  rb?: number;
  h: number;
  color: string;
  rot?: V3;
  seg?: number;
  roughness?: number;
  metalness?: number;
  noShadow?: boolean;
}) {
  return (
    <mesh position={p} rotation={rot} castShadow={!noShadow} receiveShadow={!noShadow}>
      <cylinderGeometry args={[rt, rb ?? rt, h, seg]} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

export function SP({
  p,
  r,
  s,
  color,
  rot,
  roughness = 0.62,
  metalness = 0.02,
  noShadow,
}: {
  p: V3;
  r: number;
  s?: V3;
  color: string;
  rot?: V3;
  roughness?: number;
  metalness?: number;
  noShadow?: boolean;
}) {
  return (
    <mesh position={p} rotation={rot} scale={s} castShadow={!noShadow} receiveShadow={!noShadow}>
      <sphereGeometry args={[r, 20, 16]} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

export function TO({
  p,
  r,
  t,
  color,
  rot,
  arc = Math.PI * 2,
  roughness = 0.7,
  metalness = 0.05,
  noShadow,
}: {
  p: V3;
  r: number;
  t: number;
  color: string;
  rot?: V3;
  arc?: number;
  roughness?: number;
  metalness?: number;
  noShadow?: boolean;
}) {
  return (
    <mesh position={p} rotation={rot} castShadow={!noShadow} receiveShadow={!noShadow}>
      <torusGeometry args={[r, t, 10, 26, arc]} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

/** 平面贴图（地毯 / 墙面装饰等） */
export function Plane({
  p,
  size,
  rot,
  color,
  map,
  roughness = 0.95,
  receiveShadow = true,
  noShadow = true,
}: {
  p: V3;
  size: [number, number];
  rot?: V3;
  color?: string;
  map?: Texture;
  roughness?: number;
  receiveShadow?: boolean;
  noShadow?: boolean;
}) {
  return (
    <mesh position={p} rotation={rot} receiveShadow={receiveShadow && !noShadow}>
      <planeGeometry args={size} />
      <meshStandardMaterial
        color={color ?? "#ffffff"}
        map={map}
        roughness={roughness}
        metalness={0}
      />
    </mesh>
  );
}
