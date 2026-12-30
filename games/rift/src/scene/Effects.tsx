/** 实时特效：曳光（对象池，按武器上色）、敌方弹丸 / 追踪导弹（发光球）、火花粒子（InstancedMesh 条状）、枪口闪光（点光源 + 发光球）。全部由引擎数组驱动。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { engine } from "../game/engine";
import { useGameStore } from "../game/store";
import { computeView } from "../game/view";

const TRACER_POOL = 24;
const PROJECTILE_POOL = 40;
const PARTICLE_MAX = 220;

export function Effects() {
  const camera = useThree((s) => s.camera);
  const tracerRefs = useRef<Array<THREE.Mesh | null>>([]);
  const projectileRefs = useRef<Array<THREE.Mesh | null>>([]);
  const particleMesh = useRef<THREE.InstancedMesh>(null);
  const flashMesh = useRef<THREE.Mesh>(null);
  const flashLight = useRef<THREE.PointLight>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const zAxis = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const mid = useMemo(() => new THREE.Vector3(), []);
  const camPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    // ---- 曳光 ----
    const tracers = engine.tracers;
    for (let i = 0; i < TRACER_POOL; i++) {
      const m = tracerRefs.current[i];
      if (!m) continue;
      const tr = tracers[i];
      if (!tr) {
        m.visible = false;
        continue;
      }
      dir.set(tr.x2 - tr.x1, tr.y2 - tr.y1, tr.z2 - tr.z1);
      const len = dir.length() || 0.001;
      dir.divideScalar(len);
      mid.set((tr.x1 + tr.x2) / 2, (tr.y1 + tr.y2) / 2, (tr.z1 + tr.z2) / 2);
      m.visible = true;
      m.position.copy(mid);
      m.quaternion.setFromUnitVectors(zAxis, dir);
      const fade = Math.max(0, 1 - tr.t / tr.life);
      const w = tr.enemy ? 0.04 : 0.024 + fade * 0.014;
      m.scale.set(w, w, len);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(tr.color);
      mat.opacity = Math.min(1, fade * 1.25);
    }

    // ---- 敌方弹丸 / 追踪导弹 ----
    const projs = engine.projectiles;
    for (let i = 0; i < PROJECTILE_POOL; i++) {
      const m = projectileRefs.current[i];
      if (!m) continue;
      const pr = projs[i];
      if (!pr) {
        m.visible = false;
        continue;
      }
      const s = pr.radius * (pr.homing ? 1.7 + 0.2 * Math.sin(engine.time * 22 + pr.id) : 1.6);
      m.visible = true;
      m.position.set(pr.x, pr.y, pr.z);
      m.scale.setScalar(s);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(pr.color);
      mat.opacity = pr.homing ? 0.95 : 0.85;
    }

    // ---- 火花粒子 ----
    const inst = particleMesh.current;
    if (inst) {
      const parts = engine.particles;
      const n = Math.min(parts.length, PARTICLE_MAX);
      for (let i = 0; i < n; i++) {
        const p = parts[i];
        const k = Math.max(0, p.life / p.maxLife);
        const spd = Math.hypot(p.vx, p.vy, p.vz) || 1;
        dir.set(p.vx / spd, p.vy / spd, p.vz / spd);
        dummy.quaternion.setFromUnitVectors(zAxis, dir);
        const s = p.size * (0.4 + 0.6 * k) * 0.55;
        // 飞过镜头的近距火花直接隐藏，避免糊屏
        const near = camera.position.distanceToSquared(camPos.set(p.x, p.y, p.z)) < 0.4;
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.set(s, s, near ? 0.0001 : s * 3.8);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        tmpColor.setHex(p.color).multiplyScalar(1.45);
        inst.setColorAt(i, tmpColor);
      }
      inst.count = n;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }

    // ---- 枪口闪光 ----
    const phase = useGameStore.getState().phase;
    const flashOn = engine.muzzleFlash < 0.055 && phase !== "menu" && engine.status !== "idle";
    if (flashLight.current) {
      flashLight.current.visible = flashOn;
      if (flashOn) {
        const view = computeView(engine, engine.colliders);
        const k = 1 - engine.muzzleFlash / 0.055;
        flashLight.current.position.set(view.muzzleX, view.muzzleY, view.muzzleZ);
        flashLight.current.intensity = 26 * k;
      }
    }
    if (flashMesh.current) {
      flashMesh.current.visible = flashOn;
      if (flashOn) {
        const view = computeView(engine, engine.colliders);
        const k = 1 - engine.muzzleFlash / 0.055;
        flashMesh.current.position.set(view.muzzleX, view.muzzleY, view.muzzleZ);
        flashMesh.current.scale.setScalar(0.028 + 0.05 * k);
      }
    }
  });

  return (
    <>
      <pointLight ref={flashLight} color="#8fefff" intensity={0} distance={12} decay={2} visible={false} />
      <mesh ref={flashMesh} visible={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial color="#bfefff" transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {Array.from({ length: TRACER_POOL }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            tracerRefs.current[i] = el;
          }}
          visible={false}
          frustumCulled={false}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial color="#8ff6ff" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      {Array.from({ length: PROJECTILE_POOL }).map((_, i) => (
        <mesh
          key={`p${i}`}
          ref={(el) => {
            projectileRefs.current[i] = el;
          }}
          visible={false}
          frustumCulled={false}
        >
          <sphereGeometry args={[1, 10, 10]} />
          <meshBasicMaterial color="#ffb454" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <instancedMesh ref={particleMesh} args={[undefined, undefined, PARTICLE_MAX]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.88} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  );
}
