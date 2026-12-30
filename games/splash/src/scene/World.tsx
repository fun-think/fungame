/** 滑道外的热带水上乐园世界：沙洲、草地、棕榈树（GLB 实例化）与灯塔滑梯塔（GLB 实例化）。 */
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { engine } from "../game/engine";
import { MODELS, useModelParts } from "./assets";
import { createFrame, frameAt } from "./trackFrame";

const ISLAND_SPAN = 56;
const ISLAND_FAR_START = -ISLAND_SPAN + 10; // -46
const TOWER_SPAN = 190;
const TOWER_FAR_START = -TOWER_SPAN + 8; // -182

interface IslandDef {
  side: 1 | -1;
  x: number;
  sBase: number;
  sx: number;
  sy: number;
  sz: number;
  yaw: number;
}

// 旧版直线滑道里 sBase 就是旧世界 zBase；在新的里程表达里它只是回绕相位
const ISLANDS: IslandDef[] = [
  { side: 1, x: 13.2, sBase: 3, sx: 5.0, sy: 1.45, sz: 4.2, yaw: 0.3 },
  { side: -1, x: 14.2, sBase: 15, sx: 5.4, sy: 1.55, sz: 4.6, yaw: -0.4 },
  { side: 1, x: 15.0, sBase: 31, sx: 5.6, sy: 1.5, sz: 4.4, yaw: 1.2 },
  { side: -1, x: 12.8, sBase: 43, sx: 4.8, sy: 1.4, sz: 4.0, yaw: 0.8 },
];

interface PalmDef {
  island: number;
  dx: number;
  dz: number;
  yaw: number;
  scale: number;
  lean: number;
}

const PALMS: PalmDef[] = [
  { island: 0, dx: -1.1, dz: -0.8, yaw: 0.4, scale: 1.02, lean: 0.05 },
  { island: 0, dx: 1.5, dz: 0.9, yaw: 2.1, scale: 0.86, lean: -0.08 },
  { island: 1, dx: -1.6, dz: 0.4, yaw: 1.2, scale: 0.94, lean: 0.06 },
  { island: 1, dx: 1.2, dz: -1.0, yaw: 3.4, scale: 1.08, lean: -0.04 },
  { island: 2, dx: -1.4, dz: 1.0, yaw: 2.6, scale: 1.0, lean: -0.06 },
  { island: 2, dx: 1.7, dz: -0.6, yaw: 0.9, scale: 0.9, lean: 0.07 },
  { island: 3, dx: -1.2, dz: -0.9, yaw: 4.1, scale: 1.06, lean: 0.03 },
  { island: 3, dx: 1.3, dz: 0.8, yaw: 5.2, scale: 0.88, lean: -0.07 },
];

interface TowerDef {
  side: 1 | -1;
  x: number;
  sBase: number;
  scale: number;
  yaw: number;
}

const TOWERS: TowerDef[] = [
  { side: 1, x: 25, sBase: 14, scale: 0.88, yaw: -0.45 },
  { side: -1, x: 31, sBase: 68, scale: 1.0, yaw: 0.5 },
  { side: 1, x: 33, sBase: 112, scale: 1.04, yaw: -0.6 },
  { side: -1, x: 24, sBase: 162, scale: 0.8, yaw: 0.4 },
];

/** 物体在滑行里程 travel 时相对玩家的前方里程：旧 wrapZ 换算到 s 域，物体固定在世界里、玩家穿过它们，身后回绕到远处 */
function wrapS(sBase: number, span: number, travel: number, farStart: number): number {
  const w = (((sBase + travel) % span) + span) % span;
  return travel - farStart - w;
}

export function World() {
  const palmParts = useModelParts(MODELS.palm, { emissive: "#ffffff", emissiveIntensity: 0.14, roughnessMin: 0.5, metalnessMax: 0.0 });
  const towerParts = useModelParts(MODELS.tower, { emissive: "#ffffff", emissiveIntensity: 0.1, roughnessMin: 0.42, metalnessMax: 0.08 });

  const islandRef = useRef<THREE.InstancedMesh>(null);
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const palmRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const towerRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratch = useMemo(() => ({ f: createFrame() }), []);

  useLayoutEffect(() => {
    if (islandRef.current) islandRef.current.frustumCulled = false;
    if (grassRef.current) grassRef.current.frustumCulled = false;
    for (const m of palmRefs.current) if (m) m.frustumCulled = false;
    for (const m of towerRefs.current) if (m) m.frustumCulled = false;
  }, [palmParts.length, towerParts.length]);

  useFrame(() => {
    const travel = engine.travel;
    const t = engine.time;
    const f = scratch.f;

    // 沙洲 + 草地顶盖（水平右向量偏移保持竖直，不随弯道压弯倾斜）
    const islandS: number[] = [];
    const isl = islandRef.current;
    const grass = grassRef.current;
    for (let i = 0; i < ISLANDS.length; i += 1) {
      const d = ISLANDS[i];
      const s = wrapS(d.sBase, ISLAND_SPAN, travel, ISLAND_FAR_START);
      islandS.push(s);
      frameAt(s, f);
      const lat = d.x * d.side;
      const x = f.x + f.hx * lat;
      const z = f.z + f.hz * lat;
      if (isl) {
        dummy.position.set(x, f.y - 3.1, z);
        dummy.rotation.set(0, f.yaw + d.yaw, 0);
        dummy.scale.set(d.sx, d.sy, d.sz);
        dummy.updateMatrix();
        isl.setMatrixAt(i, dummy.matrix);
      }
      if (grass) {
        dummy.position.set(x, f.y - 2.72, z + 0.08);
        dummy.rotation.set(0, f.yaw + d.yaw + 0.2, 0);
        dummy.scale.set(d.sx * 0.86, d.sy * 0.95, d.sz * 0.84);
        dummy.updateMatrix();
        grass.setMatrixAt(i, dummy.matrix);
      }
    }
    if (isl) isl.instanceMatrix.needsUpdate = true;
    if (grass) grass.instanceMatrix.needsUpdate = true;

    // 棕榈树：挂在所属沙洲上，沿弯道切向做 dx / ds 偏移
    for (let p = 0; p < palmParts.length; p += 1) {
      const mesh = palmRefs.current[p];
      if (!mesh) continue;
      for (let i = 0; i < PALMS.length; i += 1) {
        const d = PALMS[i];
        const islDef = ISLANDS[d.island];
        const s = islandS[d.island] - d.dz;
        frameAt(s, f);
        const lat = islDef.x * islDef.side + d.dx;
        const px = f.x + f.hx * lat;
        const pz = f.z + f.hz * lat;
        dummy.position.set(px, f.y - 1.55, pz);
        dummy.rotation.set(0, f.yaw + d.yaw + Math.sin(t * 0.8 + i) * 0.04, d.lean + Math.sin(t * 1.1 + i * 1.7) * 0.015);
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    // 灯塔滑梯塔
    for (let p = 0; p < towerParts.length; p += 1) {
      const mesh = towerRefs.current[p];
      if (!mesh) continue;
      for (let i = 0; i < TOWERS.length; i += 1) {
        const d = TOWERS[i];
        const s = wrapS(d.sBase, TOWER_SPAN, travel, TOWER_FAR_START);
        frameAt(s, f);
        const lat = d.x * d.side;
        dummy.position.set(f.x + f.hx * lat, f.y - 5.2, f.z + f.hz * lat);
        dummy.rotation.set(0, f.yaw + d.yaw, 0);
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* 沙洲 + 草地顶盖 */}
      <instancedMesh ref={islandRef} args={[undefined, undefined, ISLANDS.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 22, 12]} />
        <meshStandardMaterial color="#f4dfae" roughness={0.94} metalness={0} />
      </instancedMesh>
      <instancedMesh ref={grassRef} args={[undefined, undefined, ISLANDS.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 22, 12]} />
        <meshStandardMaterial color="#67cf6d" roughness={0.88} metalness={0} />
      </instancedMesh>
      {/* 棕榈树（GLB 分片实例化） */}
      {palmParts.map((part, p) => (
        <instancedMesh
          key={`palm-${p}`}
          ref={(el) => {
            palmRefs.current[p] = el;
          }}
          args={[part.geometry, part.material, PALMS.length]}
          castShadow
          frustumCulled={false}
        />
      ))}
      {/* 灯塔滑梯塔（GLB 分片实例化） */}
      {towerParts.map((part, p) => (
        <instancedMesh
          key={`tower-${p}`}
          ref={(el) => {
            towerRefs.current[p] = el;
          }}
          args={[part.geometry, part.material, TOWERS.length]}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
