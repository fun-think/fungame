/** 玉案棋盘：紫檀底座、青玉走道（外圈连线区）、织锦内场、金框、逐格玉墩与正面金匾。 */
import { RoundedBox, useTexture } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CELL, cellToWorldX, cellToWorldZ } from "../game/constants";
import { plaqueTexture } from "./canvasTextures";
import { boardExtents } from "./layout";
import { GOLD, tiledTexture } from "./materials";
import { TEX_PATHS } from "./assets";

const MAX_CELLS = 12 * 8;

export function Board({ cols, rows }: { cols: number; rows: number }) {
  const [rosewoodRaw, jadeRaw, brocadeRaw] = useTexture([TEX_PATHS.rosewood, TEX_PATHS.jadeMarble, TEX_PATHS.brocade]);

  const ext = useMemo(() => boardExtents(cols, rows), [cols, rows]);

  const tex = useMemo(() => {
    return {
      rosewood: tiledTexture(rosewoodRaw, Math.max(2, ext.baseW / 3.4), Math.max(2, ext.baseD / 3.4)),
      rosewoodDark: tiledTexture(rosewoodRaw, 2, 2),
      walkway: tiledTexture(jadeRaw, ext.padW / 3.4, ext.padD / 3.4),
      brocade: tiledTexture(brocadeRaw, cols / 2.3, rows / 2.3),
      plinth: tiledTexture(jadeRaw, 1, 1, 4),
      plaque: plaqueTexture(),
    };
  }, [rosewoodRaw, jadeRaw, brocadeRaw, ext, cols, rows]);

  const topGeo = useMemo(() => new RoundedBoxGeometry(0.84, 0.075, 0.84, 3, 0.032), []);
  const plateGeo = useMemo(() => new THREE.BoxGeometry(0.88, 0.026, 0.88), []);
  const topRef = useRef<THREE.InstancedMesh>(null);
  const plateRef = useRef<THREE.InstancedMesh>(null);

  const plinths = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: cellToWorldX(c, cols), z: cellToWorldZ(r, rows) });
    return out;
  }, [cols, rows]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const apply = (mesh: THREE.InstancedMesh | null, y: number) => {
      if (!mesh) return;
      for (let i = 0; i < plinths.length && i < MAX_CELLS; i++) {
        dummy.position.set(plinths[i].x, y, plinths[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.count = Math.min(plinths.length, MAX_CELLS);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    apply(plateRef.current, 0.022);
    apply(topRef.current, 0.0725);
  }, [plinths]);

  const { padW, padD, fieldW, fieldD, baseW, baseD } = ext;

  return (
    <group>
      {/* 主体：紫檀底座 + 下层须弥座 */}
      <RoundedBox args={[baseW, 0.42, baseD]} radius={0.16} smoothness={4} position={[0, -0.21, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={tex.rosewood} color="#e6c4b0" roughness={0.46} metalness={0.14} />
      </RoundedBox>
      <RoundedBox args={[baseW - 1.5, 0.44, baseD - 1.5]} radius={0.2} smoothness={3} position={[0, -0.62, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={tex.rosewoodDark} color="#7a5145" roughness={0.56} metalness={0.1} />
      </RoundedBox>

      {/* 青玉走道（外圈）：连线允许经过的区域 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, 0]} receiveShadow>
        <planeGeometry args={[padW, padD]} />
        <meshStandardMaterial map={tex.walkway} color="#d2eadd" roughness={0.36} metalness={0.06} emissive="#123227" emissiveIntensity={0.18} />
      </mesh>

      {/* 织锦内场 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[fieldW, fieldD]} />
        <meshStandardMaterial map={tex.brocade} color="#a5cbc8" roughness={0.6} metalness={0.06} />
      </mesh>

      {/* 内场金框 */}
      <group>
        {[1, -1].map((s) => (
          <mesh key={`h${s}`} position={[0, 0.03, s * (fieldD / 2 + 0.04)]} castShadow receiveShadow>
            <boxGeometry args={[fieldW + 0.16, 0.05, 0.08]} />
            <meshStandardMaterial {...GOLD} />
          </mesh>
        ))}
        {[1, -1].map((s) => (
          <mesh key={`v${s}`} position={[s * (fieldW / 2 + 0.04), 0.03, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.08, 0.05, fieldD + 0.16]} />
            <meshStandardMaterial {...GOLD} />
          </mesh>
        ))}
        {/* 外圈四角金钉 */}
        {[
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ].map(([sx, sz]) => (
          <mesh key={`c${sx}${sz}`} position={[sx * (padW / 2 - 0.02), 0.035, sz * (padD / 2 - 0.02)]} castShadow>
            <sphereGeometry args={[0.1, 16, 12]} />
            <meshStandardMaterial {...GOLD} />
          </mesh>
        ))}
        {/* 外圈灯笼形小柱 */}
        {[
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ].map(([sx, sz]) => (
          <group key={`p${sx}${sz}`} position={[sx * (padW / 2 - 0.02), 0.02, sz * (padD / 2 - 0.02)]}>
            <mesh position={[0, 0.1, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.095, 0.16, 8]} />
              <meshStandardMaterial color="#276b63" roughness={0.35} metalness={0.2} emissive="#123b36" emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[0, 0.21, 0]} castShadow>
              <sphereGeometry args={[0.06, 12, 10]} />
              <meshStandardMaterial {...GOLD} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 正面金匾 */}
      <mesh position={[0, -0.235, baseD / 2 + 0.014]}>
        <planeGeometry args={[2.6, 0.37]} />
        <meshBasicMaterial map={tex.plaque} toneMapped={false} />
      </mesh>

      {/* 逐格玉墩：深色托盘 + 青玉台面 */}
      <instancedMesh ref={plateRef} args={[plateGeo, undefined, MAX_CELLS]} frustumCulled={false} receiveShadow>
        <meshStandardMaterial color="#3e241d" roughness={0.42} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={topRef} args={[topGeo, undefined, MAX_CELLS]} frustumCulled={false} castShadow receiveShadow>
        <meshStandardMaterial map={tex.plinth} color="#e9f6ea" roughness={0.28} metalness={0.05} emissive="#1f4233" emissiveIntensity={0.16} />
      </instancedMesh>
    </group>
  );
}

/** 供场景别处复用的单格尺寸。 */
export { CELL };
