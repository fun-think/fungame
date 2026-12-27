import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { WEAPONS } from "../game/config";
import { world } from "../game/instance";

const CAPACITY = 8;

export function BladeField() {
  const mesh = useMemo(() => {
    const geo = new THREE.OctahedronGeometry(0.42, 0);
    geo.scale(0.28, 0.55, 1.5);
    const mat = new THREE.MeshBasicMaterial({
      color: "#3fd6ff",
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, CAPACITY);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;
    inst.count = 0;
    return inst;
  }, []);
  const ring = useRef<THREE.Mesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    const p = world.player;
    const level = world.weapons.blades;
    if (!level) {
      mesh.count = 0;
      if (ring.current) ring.current.visible = false;
      return;
    }
    const stats = WEAPONS.blades.levels[level - 1];
    const evolved = level >= 6;
    const t = state.clock.elapsedTime;
    const bm = mesh.material as THREE.MeshBasicMaterial;
    bm.color.set(evolved ? "#d6fdff" : "#3fd6ff");
    bm.opacity = evolved ? 0.86 : 0.62;
    let n = 0;
    for (let i = 0; i < stats.count; i++) {
      const a = world.bladeAngle + (i / stats.count) * Math.PI * 2;
      dummy.position.set(p.x + Math.cos(a) * stats.radius, 0.75, p.z + Math.sin(a) * stats.radius);
      dummy.rotation.set(0, a + Math.PI / 2, Math.sin(t * 8 + i) * 0.25);
      const pulse = (0.9 + Math.sin(t * 9 + i * 1.7) * 0.12) * (evolved ? 1.18 : 1);
      dummy.scale.set(pulse, pulse, pulse);
      dummy.updateMatrix();
      mesh.setMatrixAt(n++, dummy.matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;

    const r = ring.current;
    if (r) {
      r.visible = true;
      r.position.set(p.x, 0.06, p.z);
      const rm = r.material as THREE.MeshBasicMaterial;
      rm.color.set(evolved ? "#b8fbff" : "#3fe9ff");
      rm.opacity = evolved ? 0.42 : 0.28;
      const target = stats.radius * (evolved ? 1.04 : 1.02);
      const scale = r.scale.x + (target - r.scale.x) * 0.25;
      r.scale.set(scale, scale, scale);
    }
  });

  return (
    <group>
      <primitive object={mesh} />
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.985, 1.0, 96]} />
        <meshBasicMaterial
          color="#3fe9ff"
          transparent
          opacity={0.28}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
