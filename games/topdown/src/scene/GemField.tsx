import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { world } from "../game/instance";
import type { ModelAsset } from "./assets";
import { createInstances, flushInstances } from "./instancing";

const CAPACITY = 640;

/** Flat "repair" cross — reads instantly from the top-down camera. */
function plusGeometry(): THREE.BufferGeometry {
  const a = new THREE.BoxGeometry(0.76, 0.12, 0.24);
  const b = new THREE.BoxGeometry(0.24, 0.12, 0.76);
  const merged = mergeGeometries([a, b], false) ?? a;
  a.dispose();
  b.dispose();
  return merged;
}

export function GemField({ asset }: { asset: ModelAsset }) {
  const meshes = useMemo(() => createInstances(asset, CAPACITY), [asset]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const healMesh = useMemo(() => {
    const geo = plusGeometry();
    const mat = new THREE.MeshBasicMaterial({
      color: "#7dffb0",
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, 64);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;
    inst.count = 0;
    return inst;
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    let n = 0;
    let h = 0;
    for (let i = 0; i < world.gems.length; i++) {
      const g = world.gems[i];
      if (!g.alive) continue;
      const fade = g.life < 3 ? Math.max(0.05, g.life / 3) : 1;
      // 新模型高约 0.92，抬高一点让它悬浮在地面之上
      const bob = 0.42 + Math.sin(t * 3 + g.phase) * 0.07;
      if (g.kind === "heal") {
        if (h >= 64) continue;
        dummy.position.set(g.x, 0.34 + bob, g.z);
        dummy.rotation.set(0, t * 2.6 + g.phase, 0);
        const s = (0.9 + Math.sin(t * 5 + g.phase) * 0.08) * fade;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        healMesh.setMatrixAt(h++, dummy.matrix);
        continue;
      }
      if (n >= CAPACITY) continue;
      const s = (0.66 + Math.sin(t * 4 + g.phase) * 0.05) * fade;
      dummy.position.set(g.x, bob, g.z);
      dummy.rotation.set(0, t * 2.2 + g.phase, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      for (let m = 0; m < meshes.length; m++) meshes[m].setMatrixAt(n, dummy.matrix);
      n++;
    }
    flushInstances(meshes, n, false);
    healMesh.count = h;
    healMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
      <primitive object={healMesh} />
    </group>
  );
}
