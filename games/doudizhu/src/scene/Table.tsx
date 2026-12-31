/** 3D 牌桌：桃花心木桌沿、黄铜嵌线、墨绿绒面与金线双鱼徽记，加上茶馆背景墙与地板。 */
import { useTexture } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { asset } from "../asset.ts";
import { FELT_COLOR, TABLE_D, TABLE_W } from "./layout.ts";

/** 圆角桌板：圆角矩形挤出后旋转平放，几何体底面在 y=0、顶面在 y=height */
function roundedSlabGeometry(width: number, depth: number, height: number, radius: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw, hd);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.absarc(hw - r, -hd + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hw, hd - r);
  s.absarc(hw - r, hd - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hw + r, hd);
  s.absarc(-hw + r, hd - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hw, -hd + r);
  s.absarc(-hw + r, -hd + r, r, Math.PI, Math.PI * 1.5, false);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const FELT_TOP = 0.07;
const INLAY_TOP = 0.028;

export default function Table() {
  const emblem = useTexture(asset("art/emblem_felt.webp"));
  const backdrop = useTexture(asset("art/backdrop.jpg"));

  useMemo(() => {
    emblem.colorSpace = THREE.SRGBColorSpace;
    emblem.anisotropy = 8;
    backdrop.colorSpace = THREE.SRGBColorSpace;
    backdrop.anisotropy = 8;
  }, [emblem, backdrop]);

  const geo = useMemo(() => {
    const woodH = 0.72;
    const inlayH = 0.1;
    const feltH = 0.15;
    return {
      wood: roundedSlabGeometry(TABLE_W + 1.25, TABLE_D + 1.25, woodH, 0.95),
      inlay: roundedSlabGeometry(TABLE_W + 0.36, TABLE_D + 0.36, inlayH, 0.74),
      felt: roundedSlabGeometry(TABLE_W, TABLE_D, feltH, 0.62),
      woodY: INLAY_TOP - inlayH - woodH + 0.02,
      inlayY: INLAY_TOP - inlayH,
      feltY: FELT_TOP - feltH,
    };
  }, []);

  return (
    <group>
      {/* 背景墙：ComfyUI 绘制的欢乐茶馆 */}
      <mesh position={[0, 5.4, -9.6]}>
        <planeGeometry args={[36, 17]} />
        <meshBasicMaterial map={backdrop} toneMapped={false} fog={false} />
      </mesh>

      {/* 地板 */}
      <mesh position={[0, -1.86, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[90, 70]} />
        <meshStandardMaterial color="#1a0b08" roughness={0.94} metalness={0.02} />
      </mesh>
      {/* 桌下圆毯 */}
      <mesh position={[0, -1.83, -0.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[6.2, 10.4, 96]} />
        <meshStandardMaterial color="#4d1410" roughness={0.96} metalness={0} />
      </mesh>

      {/* 桌柱与底座 */}
      <mesh position={[0, -1.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[3.3, 4.1, 1.3, 48]} />
        <meshStandardMaterial color="#3e1a0e" roughness={0.6} metalness={0.1} />
      </mesh>
      <mesh position={[0, -1.74, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[4.9, 5.3, 0.3, 64]} />
        <meshStandardMaterial color="#2f1209" roughness={0.55} metalness={0.15} />
      </mesh>

      {/* 桃花心木桌身 */}
      <mesh
        geometry={geo.wood}
        position={[0, geo.woodY, 0]}
        castShadow
        receiveShadow
        material={WOOD_MAT}
      />
      {/* 黄铜嵌边 */}
      <mesh
        geometry={geo.inlay}
        position={[0, geo.inlayY, 0]}
        castShadow
        receiveShadow
        material={GOLD_MAT}
      />
      {/* 墨绿绒面 */}
      <mesh
        geometry={geo.felt}
        position={[0, geo.feltY, 0]}
        receiveShadow
        material={FELT_MAT}
      />

      {/* 绒面上的金线徽记 */}
      <mesh position={[0, FELT_TOP + 0.004, -0.06]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.4, 5.4]} />
        <meshStandardMaterial
          map={emblem}
          transparent
          opacity={0.9}
          roughness={0.84}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>

      {/* 桌沿黄铜铆钉 */}
      {[
        [-TABLE_W / 2 - 0.38, -TABLE_D / 2 - 0.38],
        [TABLE_W / 2 + 0.38, -TABLE_D / 2 - 0.38],
        [-TABLE_W / 2 - 0.38, TABLE_D / 2 + 0.38],
        [TABLE_W / 2 + 0.38, TABLE_D / 2 + 0.38],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.0, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.15, 0.15, 0.05, 20]} />
          <meshStandardMaterial color="#f0c060" roughness={0.22} metalness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

const WOOD_MAT = new THREE.MeshStandardMaterial({ color: "#5a2a16", roughness: 0.5, metalness: 0.14 });
const GOLD_MAT = new THREE.MeshStandardMaterial({ color: "#c9963a", roughness: 0.3, metalness: 0.85 });
const FELT_MAT = new THREE.MeshStandardMaterial({ color: FELT_COLOR, roughness: 0.95, metalness: 0 });
