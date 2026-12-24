import { useMemo } from "react";
import { Vector3 } from "three";
import { WORLD } from "../game/constants";
import type { Course } from "../game/course";
import { buildMountainGeometry } from "../render/mountains";

/** The alpine range the tower dives towards. One mesh, one draw call. */
export function Mountains({ course }: { course: Course }) {
  const center = useMemo(() => {
    const v = new Vector3();
    let n = 0;
    for (const rack of course.racks) {
      v.add(rack.entry);
      v.add(rack.exit);
      n += 2;
    }
    v.multiplyScalar(1 / Math.max(1, n));
    v.y = 0;
    return v;
  }, [course]);

  const geometry = useMemo(
    () =>
      buildMountainGeometry({
        centerX: center.x,
        centerZ: center.z,
        baseY: WORLD.groundLevel,
        relief: WORLD.relief,
        size: 32000,
        segments: 470,
      }),
    [center.x, center.z],
  );

  return (
    <mesh geometry={geometry} frustumCulled={false} receiveShadow={false}>
      <meshStandardMaterial
        vertexColors
        fog={false}
        roughness={0.95}
        metalness={0}
        envMapIntensity={0.75}
      />
    </mesh>
  );
}
