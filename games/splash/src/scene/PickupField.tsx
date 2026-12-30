/** 收集物渲染：金色海星与幸运金鸭（GLB 实例化 + 旋转浮动），按弯道滑道帧摆放；叠加朝向相机的 HDR 加色辉光贴片。 */
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { engine } from "../game/engine";
import { MODELS, useModelParts, type ModelPart } from "./assets";
import { makeGlowTexture } from "./canvasTextures";
import { createFrame, frameAt, frameMatrix, framePoint } from "./trackFrame";

const MAX_STAR = 180;
const MAX_DUCK = 12;

function PickupKindView({
  kind,
  parts,
  max,
  glowColor,
  glowSize,
}: {
  kind: "starfish" | "duck";
  parts: ModelPart[];
  max: number;
  glowColor: [number, number, number];
  glowSize: number;
}) {
  const meshes = useRef<Array<THREE.InstancedMesh | null>>([]);
  const glowRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const glowTex = useMemo(makeGlowTexture, []);
  const scratch = useMemo(
    () => ({ f: createFrame(), frameMat: new THREE.Matrix4(), out: new THREE.Matrix4(), pos: new THREE.Vector3() }),
    [],
  );

  useLayoutEffect(() => {
    for (const m of meshes.current) if (m) m.frustumCulled = false;
    if (glowRef.current) glowRef.current.frustumCulled = false;
  }, [parts.length]);

  useFrame((state) => {
    const t = engine.time;
    const travel = engine.travel;
    const { f, frameMat, out, pos } = scratch;
    let index = 0;
    for (const p of engine.pickups) {
      if (p.kind !== kind || p.taken) continue;
      if (index >= max) break;
      frameAt(travel - p.z, f);
      frameMatrix(f, frameMat);
      const phase = p.seed * 0.001;
      const bob = Math.sin(t * 3.2 + phase) * (kind === "duck" ? 0.12 : 0.085);
      dummy.position.set(p.x, p.y + bob, 0);
      dummy.rotation.set(kind === "duck" ? 0.05 : Math.sin(t * 1.8 + phase) * 0.16, t * (kind === "duck" ? 1.4 : 2.6) + phase, kind === "duck" ? Math.sin(t * 2.2 + phase) * 0.08 : 0);
      dummy.scale.setScalar(kind === "duck" ? 1.34 : 1.08 + Math.sin(t * 4 + phase) * 0.035);
      dummy.updateMatrix();
      out.multiplyMatrices(frameMat, dummy.matrix);
      for (let k = 0; k < parts.length; k += 1) meshes.current[k]?.setMatrixAt(index, out);
      index += 1;
    }
    for (let k = 0; k < parts.length; k += 1) {
      const mesh = meshes.current[k];
      if (!mesh) continue;
      mesh.count = index;
      mesh.instanceMatrix.needsUpdate = true;
    }

    const glow = glowRef.current;
    if (glow) {
      let gi = 0;
      for (const p of engine.pickups) {
        if (p.kind !== kind || p.taken) continue;
        if (gi >= max) break;
        frameAt(travel - p.z, f);
        const phase = p.seed * 0.001;
        const pulse = 1 + Math.sin(t * 4.4 + phase) * 0.12;
        // 略偏向相机一侧（滑道本地「后」方向 = −切向 0.22 m）
        framePoint(f, p.x, p.y, pos);
        pos.x -= f.fx * 0.22;
        pos.y -= f.fy * 0.22;
        pos.z -= f.fz * 0.22;
        dummy.position.copy(pos);
        dummy.quaternion.copy(state.camera.quaternion);
        dummy.scale.setScalar((kind === "duck" ? glowSize * 1.35 : glowSize) * pulse);
        dummy.updateMatrix();
        glow.setMatrixAt(gi, dummy.matrix);
        gi += 1;
      }
      glow.count = gi;
      glow.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {parts.map((part, k) => (
        <instancedMesh
          key={k}
          ref={(el) => {
            meshes.current[k] = el;
          }}
          args={[part.geometry, part.material, max]}
          castShadow
          frustumCulled={false}
        />
      ))}
      <instancedMesh ref={glowRef} args={[undefined, undefined, max]} frustumCulled={false} renderOrder={4}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={glowTex}
          color={glowColor}
          transparent
          opacity={kind === "duck" ? 0.5 : 0.36}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
}

export function PickupField() {
  const starParts = useModelParts(MODELS.starfish, {
    emissive: "#ffb733",
    emissiveIntensity: 0.5,
    tint: "#ffe2a0",
    roughnessMin: 0.26,
    metalnessMax: 0.22,
  });
  const duckParts = useModelParts(MODELS.duck, {
    emissive: "#ffb52e",
    emissiveIntensity: 0.46,
    tint: "#ffd978",
    roughnessMin: 0.28,
    metalnessMax: 0.18,
  });
  return (
    <group>
      <PickupKindView kind="starfish" parts={starParts} max={MAX_STAR} glowColor={[1.3, 0.98, 0.36]} glowSize={0.8} />
      <PickupKindView kind="duck" parts={duckParts} max={MAX_DUCK} glowColor={[1.35, 0.97, 0.32]} glowSize={1.25} />
    </group>
  );
}
