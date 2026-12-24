import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { CFG } from "../game/constants";
import type { SceneRefs } from "./refs";

/**
 * 水管池：固定 CFG.pipeCount 组，World 回收复用时直接改这些 mesh 的
 * transform，因此零分配。柱体用单位圆柱（高 1）+ scale.y 实现任意高度，
 * 这样每根水管的间隙高度变化不需要重建几何体。
 */
export function Pipes({ refs }: { refs: SceneRefs }) {
  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({
        color: "#3fa93f",
        roughness: 0.46,
        metalness: 0.06,
      }),
      lip: new THREE.MeshStandardMaterial({
        color: "#2e8b34",
        roughness: 0.4,
        metalness: 0.08,
      }),
    }),
    [],
  );

  useEffect(
    () => () => {
      mats.body.dispose();
      mats.lip.dispose();
    },
    [mats],
  );

  return (
    <>
      {refs.pipes.map((slot, i) => (
        <group key={i} ref={(el) => { slot.group = el; }}>
          <mesh
            ref={(el) => { slot.bottomCol = el; }}
            material={mats.body}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[1, 1, 1, 28, 1]} />
          </mesh>
          <mesh
            ref={(el) => { slot.bottomLip = el; }}
            material={mats.lip}
            castShadow
            position={[0, 0, 0]}
          >
            <cylinderGeometry args={[CFG.lipR, CFG.lipR * 1.02, 0.5, 28, 1]} />
          </mesh>
          <mesh
            ref={(el) => { slot.topCol = el; }}
            material={mats.body}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[1, 1, 1, 28, 1]} />
          </mesh>
          <mesh
            ref={(el) => { slot.topLip = el; }}
            material={mats.lip}
            castShadow
          >
            <cylinderGeometry args={[CFG.lipR, CFG.lipR * 1.02, 0.5, 28, 1]} />
          </mesh>
        </group>
      ))}
    </>
  );
}
