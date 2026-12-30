/** 主角星割机：GLB 模型 + 挤压拉伸 / 转向 / 冲刺前倾 + 脚底光环 + 回旋月刃。 */
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getEngine } from "../game/session";
import { MODELS, MODEL_YAW, mergeScene } from "./assets";
import { makeSawBladeGeometry } from "./geometry";
import { COLORS } from "./layout";

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  let d = (target - cur + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  d -= Math.PI;
  return cur + d * (1 - Math.exp(-lambda * dt));
}

export function Hero() {
  const gltf = useGLTF(MODELS.hero);
  const model = useMemo(() => mergeScene(gltf.scene), [gltf]);
  useEffect(
    () => () => {
      model.geometry.dispose();
      model.material.dispose();
    },
    [model],
  );

  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.75, 0.75), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }),
    [],
  );
  const ringGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.74, 0.9, 40);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const yaw = useRef(0);

  useFrame((state, delta) => {
    const e = getEngine();
    const g = group.current;
    const m = body.current;
    if (!g || !m) return;
    const t = state.clock.elapsedTime;

    if (!e) {
      // menu idle pose behind the key art
      g.position.set(0, 0, 0);
      yaw.current = dampAngle(yaw.current, 0.5 + Math.sin(t * 0.25) * 0.4, 3, delta);
      g.rotation.y = yaw.current;
      m.position.y = Math.sin(t * 2.1) * 0.05 + 0.04;
      m.rotation.x = 0;
      m.rotation.z = 0;
      m.scale.set(1.16, 1.16, 1.16);
      model.material.emissive.setRGB(0, 0.05, 0.02);
      model.material.emissiveIntensity = 0.35;
      if (ring.current) {
        ring.current.visible = true;
        ring.current.scale.setScalar(1 + Math.sin(t * 2.4) * 0.06);
      }
      ringMat.opacity = 0.5 + Math.sin(t * 2.4) * 0.15;
      return;
    }

    const p = e.player;
    g.position.set(p.x, 0, p.z);
    yaw.current = dampAngle(yaw.current, p.facing + MODEL_YAW.hero, 14, delta);
    g.rotation.y = yaw.current;

    const speed = Math.hypot(p.vx, p.vz);
    const moving = Math.min(1, speed / 6.2);
    const dash = p.dashT > 0 ? 1 : 0;
    const dead = e.mode === "dead";

    // hop / engine hum / dash stretch
    const hop = Math.abs(Math.sin(t * 10.5)) * 0.09 * moving + Math.sin(t * 2.2) * 0.025;
    const sq = dash ? 1.16 : 1 + Math.sin(t * 9) * 0.027 * moving;
    const base = 1.16;
    m.position.y = dead ? 0.06 : hop + dash * 0.1;
    m.rotation.x = dash ? 0.24 : dead ? -0.9 : moving * 0.06;
    m.rotation.z = dead ? 1.1 : Math.sin(t * 8.3) * 0.035 * moving;
    m.scale.set(base * (dash ? 0.9 : 1), base * (dash ? 0.92 : 1), base * sq);

    // hurt / dash / ultimate emissive feedback
    if (p.hurtFlash > 0) {
      const k = Math.min(1, p.hurtFlash / 0.35);
      model.material.emissive.setRGB(0.85 * k, 0.06 * k, 0.08 * k);
      model.material.emissiveIntensity = 0.55;
    } else if (e.ultFlash > 0) {
      const k = Math.min(1, e.ultFlash / 0.7);
      model.material.emissive.setRGB(0.3 * k, 0.75 * k, 0.18 * k);
      model.material.emissiveIntensity = 0.65;
    } else if (dash) {
      model.material.emissive.setRGB(0.06, 0.42, 0.5);
      model.material.emissiveIntensity = 0.6;
    } else {
      model.material.emissive.setRGB(0.02, 0.08, 0.04);
      model.material.emissiveIntensity = 0.3;
    }

    if (ring.current) {
      const ult = Math.min(1, e.ultFlash / 0.7);
      ring.current.visible = !dead;
      ring.current.scale.setScalar((1 + Math.sin(t * 4.2) * 0.05 + ult * 0.9));
      ringMat.opacity = 0.56 + Math.sin(t * 4.2) * 0.12 + ult * 0.3;
      if (ult > 0.05) ringMat.color.setRGB(0.95 + ult * 1.1, 1.75 + ult * 0.5, 0.75 + ult * 0.2);
      else ringMat.color.setRGB(0.95, 1.75, 0.75);
    }
  });

  return (
    <group ref={group}>
      <mesh ref={body} geometry={model.geometry} material={model.material} castShadow receiveShadow />
      <mesh ref={ring} geometry={ringGeo} material={ringMat} position={[0, 0.04, 0]} renderOrder={2} />
      <pointLight color={COLORS.heroLight} intensity={12} distance={8} decay={2} position={[0, 2.4, 0.6]} />
    </group>
  );
}

/** 回旋月刃：InstancedMesh 5 枚锯齿盘 + 轨道流光环，位置逐帧读取引擎。 */
export function OrbitBlades() {
  const geo = useMemo(() => makeSawBladeGeometry(), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#bfe6ff",
        emissive: new THREE.Color(0.06, 0.4, 0.72),
        emissiveIntensity: 0.62,
        metalness: 0.8,
        roughness: 0.3,
      }),
    [],
  );
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, 5);
    m.frustumCulled = false;
    m.castShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
  }, [geo, mat]);
  const trailMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.05, 1.3), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }),
    [],
  );
  const trailGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.965, 1.0, 80);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const trail = useRef<THREE.Mesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const hubGeo = useMemo(() => new THREE.CylinderGeometry(0.205, 0.205, 0.14, 14), []);
  const hubMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1a2547", roughness: 0.38, metalness: 0.45, emissive: new THREE.Color(0.05, 0.2, 0.35), emissiveIntensity: 0.6 }), []);
  const hubMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(hubGeo, hubMat, 5);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
  }, [hubGeo, hubMat]);

  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
      trailMat.dispose();
      trailGeo.dispose();
      mesh.dispose();
      hubGeo.dispose();
      hubMat.dispose();
      hubMesh.dispose();
    },
    [geo, mat, trailMat, trailGeo, mesh, hubGeo, hubMat, hubMesh],
  );

  useFrame((state) => {
    const e = getEngine();
    const t = state.clock.elapsedTime;
    if (!e || e.mode === "dead") {
      for (let i = 0; i < 5; i++) {
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        hubMesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.count = 1;
      hubMesh.count = 1;
      mesh.instanceMatrix.needsUpdate = true;
      hubMesh.instanceMatrix.needsUpdate = true;
      if (trail.current) trail.current.visible = false;
      return;
    }
    const p = e.player;
    const info = e.getOrbitInfo();
    for (let i = 0; i < 5; i++) {
      if (i >= info.count) {
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        hubMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const a = info.angle + (i / info.count) * Math.PI * 2;
      const r = info.radius;
      const bx = p.x + Math.cos(a) * r;
      const bz = p.z + Math.sin(a) * r;
      const by = 0.66 + Math.sin(t * 7 + i * 1.7) * 0.06;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, -(t * 13 + i * 0.9), Math.sin(t * 5 + i) * 0.12);
      dummy.scale.setScalar(0.82 * info.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(bx, by + 0.075, bz);
      dummy.rotation.set(0, t * 3 + i, 0);
      dummy.updateMatrix();
      hubMesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = Math.max(1, info.count);
    hubMesh.count = Math.max(1, info.count);
    mesh.instanceMatrix.needsUpdate = true;
    hubMesh.instanceMatrix.needsUpdate = true;
    if (trail.current) {
      trail.current.visible = info.count > 0;
      trail.current.position.set(p.x, 0.045, p.z);
      trail.current.scale.setScalar(info.radius);
      trailMat.opacity = 0.11 + info.level * 0.018 + Math.sin(t * 6) * 0.03;
    }
  });

  return (
    <>
      <primitive object={mesh} />
      <primitive object={hubMesh} />
      <mesh ref={trail} geometry={trailGeo} material={trailMat} renderOrder={1} />
    </>
  );
}
