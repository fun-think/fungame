/** 背景：ComfyUI 天空挂画 + 远山 + 白色尖桩栅栏 + 向日葵与洒水壶（GLB）+ 漂移的云朵。 */
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MODELS, TEX, TintedModel } from "./assets";
import { tiled } from "./materials";

function Fence() {
  const posts = useMemo(() => {
    const list: { x: number; z: number; ry: number; h: number }[] = [];
    for (let i = 0; i <= 36; i++) list.push({ x: -9 + i * 0.5, z: -5.4, ry: 0, h: 1.0 + (i % 3) * 0.04 });
    for (let i = 0; i < 10; i++) {
      list.push({ x: -8.6, z: -4.9 + i * 0.52, ry: Math.PI / 2, h: 0.98 });
      list.push({ x: 8.6, z: -4.9 + i * 0.52, ry: Math.PI / 2, h: 0.98 });
    }
    return list;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const d = new THREE.Object3D();
    posts.forEach((p, i) => {
      d.position.set(p.x, p.h / 2, p.z);
      d.rotation.set(0, p.ry, 0);
      d.scale.set(1, p.h, 1);
      d.updateMatrix();
      ref.current!.setMatrixAt(i, d.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [posts]);
  const railMats = useMemo(() => new THREE.MeshStandardMaterial({ color: "#f2e7d0", roughness: 0.85 }), []);
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, posts.length]} castShadow receiveShadow frustumCulled={false}>
        <boxGeometry args={[0.13, 1, 0.065]} />
        <meshStandardMaterial color="#f6eeda" roughness={0.8} />
      </instancedMesh>
      {[0.72, 0.36].map((y) => (
        <mesh key={y} position={[0, y, -5.47]} material={railMats} castShadow>
          <boxGeometry args={[18.3, 0.085, 0.05]} />
        </mesh>
      ))}
      {[0.72, 0.36].map((y) => (
        <group key={y}>
          <mesh position={[-8.68, y, -2.1]} rotation-y={Math.PI / 2} material={railMats} castShadow>
            <boxGeometry args={[5.7, 0.085, 0.05]} />
          </mesh>
          <mesh position={[8.68, y, -2.1]} rotation-y={Math.PI / 2} material={railMats} castShadow>
            <boxGeometry args={[5.7, 0.085, 0.05]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Clouds() {
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () => [
      { x: -10, y: 8.2, z: -17, s: 1.5 },
      { x: 8, y: 9.4, z: -20, s: 1.9 },
      { x: -1, y: 10.6, z: -22, s: 1.3 },
    ],
    [],
  );
  useFrame((state) => {
    if (!group.current) return;
    group.current.position.x = Math.sin(state.clock.elapsedTime * 0.05) * 1.6;
  });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {[
            [0, 0, 0, 2.6, 1.1, 0.9],
            [2.0, -0.25, 0.1, 1.8, 0.9, 0.8],
            [-2.0, -0.3, 0, 1.7, 0.85, 0.8],
            [0.6, 0.55, -0.1, 1.5, 0.8, 0.7],
          ].map(([x, y, z, sx, sy, sz], k) => (
            <mesh key={k} position={[x, y, z]} scale={[sx, sy, sz]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color="#fff8ec" roughness={1} emissive="#fff2dc" emissiveIntensity={0.22} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Backdrop() {
  const skyTex = useLoader(THREE.TextureLoader, TEX.sky);
  useEffect(() => {
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.needsUpdate = true;
  }, [skyTex]);
  const turfTex = useLoader(THREE.TextureLoader, TEX.turf);
  const hillTex = useMemo(() => {
    const t = tiled(turfTex, 7, 3);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [turfTex]);

  const hills = useMemo(
    () => [
      { x: -14, y: -2.6, z: -16, sx: 14, sy: 4.2, sz: 6, c: "#c4dca6" },
      { x: 12, y: -2.9, z: -18, sx: 16, sy: 4.8, sz: 6, c: "#b6d096" },
      { x: 0, y: -3.3, z: -24, sx: 22, sy: 6.2, sz: 7, c: "#d2e4b4" },
    ],
    [],
  );

  return (
    <group>
      {/* 天空挂画 */}
      <mesh position={[0, -14, -36]} renderOrder={-10}>
        <planeGeometry args={[96, 54]} />
        <meshBasicMaterial map={skyTex} toneMapped={false} depthWrite={false} fog={false} />
      </mesh>

      {/* 远山 */}
      {hills.map((h, i) => (
        <mesh key={i} position={[h.x, h.y, h.z]} scale={[h.sx, h.sy, h.sz]}>
          <sphereGeometry args={[1, 28, 16]} />
          <meshStandardMaterial map={hillTex} color={h.c} roughness={1} emissive={h.c} emissiveIntensity={0.04} />
        </mesh>
      ))}

      <Clouds />
      <Fence />

      {/* 向日葵（ComfyUI GLB） */}
      {[
        { x: -4.5, z: -4.1, s: 1.22, ry: 0.35 },
        { x: -3.55, z: -4.55, s: 1.04, ry: 0.2 },
        { x: 4.35, z: -4.1, s: 1.26, ry: -0.3 },
        { x: 3.35, z: -4.6, s: 1.02, ry: -0.15 },
        { x: -6.3, z: -1.4, s: 1.12, ry: 0.6 },
        { x: 6.4, z: -1.0, s: 1.16, ry: -0.6 },
      ].map((f, i) => (
        <TintedModel key={i} path={MODELS.sunflower} position={[f.x, 0, f.z]} rotation-y={f.ry} scale={f.s} emissive={0.08} />
      ))}

      {/* 洒水壶（ComfyUI GLB） */}
      <TintedModel path={MODELS.wateringCan} position={[4.45, 0.02, 2.35]} rotation-y={-0.55} scale={1.45} emissive={0.1} />
    </group>
  );
}
