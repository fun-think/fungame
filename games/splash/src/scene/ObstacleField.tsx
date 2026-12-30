/** 障碍物渲染：浮标 / 圆环 / 路障三种 GLB，按材质分片 InstancedMesh；按弯道滑道帧摆放（随弯道转向、坡度俯仰与压弯倾斜），浮标随波起伏、圆环旋转、路障微晃。 */
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { ObstacleKind } from "../game/constants";
import { engine } from "../game/engine";
import { MODELS, useModelParts, type ModelPart } from "./assets";
import { createFrame, frameAt, frameMatrix } from "./trackFrame";

const BUOY_SCALE = 1.24;

const MAX_COUNT: Record<ObstacleKind, number> = {
  buoy: 24,
  ring: 28,
  barricade: 24,
};

function KindView({ kind, parts }: { kind: ObstacleKind; parts: ModelPart[] }) {
  const meshes = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratch = useMemo(
    () => ({ f: createFrame(), frameMat: new THREE.Matrix4(), out: new THREE.Matrix4() }),
    [],
  );

  useLayoutEffect(() => {
    for (const m of meshes.current) if (m) m.frustumCulled = false;
  }, [parts.length]);

  useFrame(() => {
    const t = engine.time;
    const travel = engine.travel;
    const { f, frameMat, out } = scratch;
    let index = 0;
    for (const o of engine.obstacles) {
      if (o.kind !== kind || o.hit) continue;
      if (index >= MAX_COUNT[kind]) break;
      // 障碍在滑道上的里程固定：s = 玩家里程 − 相对 z（z 负值为前方）
      frameAt(travel - o.z, f);
      frameMatrix(f, frameMat);
      const phase = o.seed * 0.001;
      if (kind === "buoy") {
        dummy.position.set(o.x, 0.02 + Math.sin(t * 3.3 + phase) * 0.045, 0);
        dummy.rotation.set(Math.sin(t * 2.1 + phase) * 0.035, Math.sin(t * 1.2 + phase) * 0.22, Math.sin(t * 2.5 + phase) * 0.06);
        dummy.scale.setScalar(BUOY_SCALE);
      } else if (kind === "ring") {
        dummy.position.set(o.x, 0.025 + Math.sin(t * 3.8 + phase) * 0.025, 0);
        dummy.rotation.set(Math.sin(t * 2.2 + phase) * 0.08, t * 1.75 + phase, 0.05 * Math.sin(t * 2.8 + phase));
        dummy.scale.setScalar(1.0);
      } else {
        dummy.position.set(o.x, 0.012, 0);
        dummy.rotation.set(0, 0, Math.sin(t * 1.9 + phase) * 0.018);
        dummy.scale.setScalar(1.0);
      }
      dummy.updateMatrix();
      out.multiplyMatrices(frameMat, dummy.matrix);
      for (let p = 0; p < parts.length; p += 1) meshes.current[p]?.setMatrixAt(index, out);
      index += 1;
    }
    for (let p = 0; p < parts.length; p += 1) {
      const mesh = meshes.current[p];
      if (!mesh) continue;
      mesh.count = index;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      {parts.map((part, p) => (
        <instancedMesh
          key={p}
          ref={(el) => {
            meshes.current[p] = el;
          }}
          args={[part.geometry, part.material, MAX_COUNT[kind]]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      ))}
    </>
  );
}

export function ObstacleField() {
  const buoyParts = useModelParts(MODELS.buoy, { emissive: "#ffffff", emissiveIntensity: 0.1, roughnessMin: 0.32, metalnessMax: 0.12 });
  const ringParts = useModelParts(MODELS.ring, { emissive: "#ffffff", emissiveIntensity: 0.1, roughnessMin: 0.32, metalnessMax: 0.05 });
  const barricadeParts = useModelParts(MODELS.barricade, { emissive: "#ffffff", emissiveIntensity: 0.1, roughnessMin: 0.36, metalnessMax: 0.08 });

  return (
    <group>
      <KindView kind="buoy" parts={buoyParts} />
      <KindView kind="ring" parts={ringParts} />
      <KindView kind="barricade" parts={barricadeParts} />
    </group>
  );
}
