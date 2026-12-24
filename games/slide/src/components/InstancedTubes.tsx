import { useLayoutEffect, useMemo, useRef } from "react";
import { CylinderGeometry, InstancedMesh, Material, Matrix4, Quaternion, Vector3 } from "three";
import type { TubeSpec } from "../render/rackGeometry";

const UP = new Vector3(0, 1, 0);

/** One instanced draw call for a whole truss assembly. */
export function InstancedTubes({
  tubes,
  material,
  radialSegments = 6,
}: {
  tubes: TubeSpec[];
  material: Material;
  radialSegments?: number;
}) {
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(
    () => new CylinderGeometry(1, 1, 1, radialSegments, 1, false),
    [radialSegments],
  );

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    const quat = new Quaternion();
    const mid = new Vector3();
    const dir = new Vector3();
    const scale = new Vector3();
    for (let i = 0; i < tubes.length; i += 1) {
      const tube = tubes[i];
      dir.subVectors(tube.b, tube.a);
      const length = dir.length() || 0.001;
      dir.multiplyScalar(1 / length);
      quat.setFromUnitVectors(UP, dir);
      mid.addVectors(tube.a, tube.b).multiplyScalar(0.5);
      scale.set(tube.r, length, tube.r);
      matrix.compose(mid, quat, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [tubes]);

  if (tubes.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, tubes.length]}
      frustumCulled={false}
    />
  );
}
