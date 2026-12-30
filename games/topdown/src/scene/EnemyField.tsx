/** 敌群实例化渲染（咕噜团 / 刺刺虫 / 石墩墩 / 幽幽眼）+ 独立首领吞星大王。 */
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Enemy } from "../game/engine";
import { getEngine } from "../game/session";
import { MODELS, MODEL_YAW, mergeScene, type MergedModel } from "./assets";
import { LOW_QUALITY } from "./layout";

const KINDS = ["gloop", "spikebug", "gloomstone", "spitter"] as const;
type BasicKind = (typeof KINDS)[number];
const CAPS: Record<BasicKind, number> = { gloop: 110, spikebug: 80, gloomstone: 32, spitter: 28 };

const C_WHITE = new THREE.Color(1, 1, 1);
const C_ELITE = new THREE.Color(1.15, 0.93, 0.52);
const C_STUN = new THREE.Color(0.55, 1.15, 1.3);
const C_FLASH = new THREE.Color(1.55, 1.42, 1.25);
const C_BURN = new THREE.Color(1.35, 0.82, 0.42);
const tmpColor = new THREE.Color();

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function EnemyField() {
  const gloop = useGLTF(MODELS.gloop);
  const spikebug = useGLTF(MODELS.spikebug);
  const gloomstone = useGLTF(MODELS.gloomstone);
  const spitter = useGLTF(MODELS.spitter);

  const merged = useMemo<Record<BasicKind, MergedModel>>(
    () => ({
      gloop: mergeScene(gloop.scene),
      spikebug: mergeScene(spikebug.scene),
      gloomstone: mergeScene(gloomstone.scene),
      spitter: mergeScene(spitter.scene),
    }),
    [gloop, spikebug, gloomstone, spitter],
  );

  const meshes = useMemo(() => {
    const dummy = new THREE.Object3D();
    dummy.position.set(0, -80, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    const out = {} as Record<BasicKind, THREE.InstancedMesh>;
    for (const kind of KINDS) {
      const m = new THREE.InstancedMesh(merged[kind].geometry, merged[kind].material, CAPS[kind]);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < CAPS[kind]; i++) {
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, C_WHITE);
      }
      if (m.instanceColor) {
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.needsUpdate = true;
      }
      m.instanceMatrix.needsUpdate = true;
      m.castShadow = !LOW_QUALITY;
      m.frustumCulled = false;
      out[kind] = m;
    }
    return out;
  }, [merged]);

  useEffect(
    () => () => {
      for (const kind of KINDS) {
        meshes[kind].dispose();
      }
    },
    [meshes],
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const zeroMatrix = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, -80, 0);
    o.scale.setScalar(0.0001);
    o.updateMatrix();
    return o.matrix.clone();
  }, []);

  useFrame((state) => {
    const e = getEngine();
    const t = state.clock.elapsedTime;
    const counts: Record<BasicKind, number> = { gloop: 0, spikebug: 0, gloomstone: 0, spitter: 0 };
    if (e) {
      for (const en of e.enemies) {
        if (en.kind === "boss") continue;
        const kind = en.kind as BasicKind;
        const idx = counts[kind];
        if (idx >= CAPS[kind]) continue;
        counts[kind] = idx + 1;
        const mesh = meshes[kind];
        const id = en.id;
        const age = en.age;
        const grow = Math.min(1, age / 0.28);
        const pop = easeOutBack(grow);
        const appear = age < 0.28 ? 0.35 + 0.65 * pop : 1;
        const hover = kind === "spitter" ? 0.42 + Math.sin(t * 2.6 + id * 0.9) * 0.14 : 0;
        let hop = 0;
        let sx = 1;
        let sy = 1;
        let sz = 1;
        if (kind === "gloop") {
          const cyc = Math.sin(age * 6.2 + id * 0.8);
          sy = 1 + cyc * 0.07;
          sx = 1 - cyc * 0.05;
          sz = sx;
          hop = Math.max(0, cyc) * 0.07;
        } else if (kind === "spikebug") {
          const cyc = Math.sin(age * 13 + id * 1.1);
          sy = 1 + cyc * 0.06;
          sx = 1 - cyc * 0.04;
          sz = sx;
          hop = Math.max(0, cyc) * 0.13;
        } else if (kind === "gloomstone") {
          const cyc = Math.sin(age * 3.4 + id);
          sy = 1 + cyc * 0.035;
          sx = 1 - cyc * 0.025;
          sz = sx;
          hop = Math.abs(cyc) * 0.05;
        } else {
          sy = 1 + Math.sin(age * 3 + id) * 0.05;
          sx = 1 + Math.sin(age * 3 + id + 0.6) * 0.05;
          sz = sx;
        }
        const flashK = en.flash > 0 ? Math.min(1, en.flash / 0.09) : 0;
        if (flashK > 0) {
          sx *= 1 + flashK * 0.16;
          sz *= 1 + flashK * 0.16;
          sy *= 1 - flashK * 0.12;
        }
        const stun = en.stun > 0;
        const tilt = stun ? Math.sin(t * 26 + id) * 0.24 : 0;
        const baseScale = en.scale * appear * (kind === "gloop" ? 0.82 : kind === "spikebug" ? 0.86 : kind === "gloomstone" ? 0.92 : 0.9);
        dummy.position.set(en.x, hover + hop, en.z);
        dummy.rotation.set(stun ? 0.08 : Math.sin(age * 2 + id) * 0.04, en.yaw + MODEL_YAW[kind], tilt);
        dummy.scale.set(baseScale * sx, baseScale * sy, baseScale * sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);

        if (flashK > 0) tmpColor.copy(C_FLASH);
        else if (stun) tmpColor.copy(C_STUN);
        else if (en.elite) tmpColor.copy(C_ELITE);
        else tmpColor.copy(C_WHITE);
        if (en.burnT > 0 && flashK <= 0 && !stun) {
          const b = 0.6 + Math.sin(t * 18 + id) * 0.25;
          tmpColor.lerp(C_BURN, 0.55 * b);
        }
        mesh.setColorAt(idx, tmpColor);
      }
    }
    for (const kind of KINDS) {
      const mesh = meshes[kind];
      const used = counts[kind];
      for (let i = used; i < CAPS[kind]; i++) mesh.setMatrixAt(i, zeroMatrix);
      // only draw live instances so hidden pools do not cost vertices
      mesh.count = Math.max(1, used);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      {KINDS.map((kind) => (
        <primitive key={kind} object={meshes[kind]} />
      ))}
      <BossView />
    </>
  );
}

function BossView() {
  const gltf = useGLTF(MODELS.boss);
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
  const aura = useRef<THREE.Mesh>(null);
  const auraMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.32, 1.1), transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }),
    [],
  );
  const auraGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.8, 1.0, 64);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const light = useRef<THREE.PointLight>(null);
  const yaw = useRef(0);

  useEffect(
    () => () => {
      auraMat.dispose();
      auraGeo.dispose();
    },
    [auraMat, auraGeo],
  );

  useFrame((state, delta) => {
    const g = group.current;
    const m = body.current;
    if (!g || !m) return;
    const e = getEngine();
    let boss: Enemy | null = null;
    if (e) for (const en of e.enemies) if (!en.dead && en.kind === "boss") boss = en;
    if (!boss) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const t = state.clock.elapsedTime;
    const age = boss.age;
    const grow = Math.min(1, age / 0.55);
    const pop = age < 0.55 ? Math.max(0.01, easeOutBack(grow)) : 1;
    g.position.set(boss.x, 0, boss.z);
    let d = (boss.yaw + MODEL_YAW.boss - yaw.current + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    d -= Math.PI;
    yaw.current += d * (1 - Math.exp(-7 * delta));
    g.rotation.y = yaw.current;
    const enraged = boss.enraged;
    const flashK = boss.flash > 0 ? Math.min(1, boss.flash / 0.09) : 0;
    const stomp = Math.abs(Math.sin(age * (enraged ? 6.2 : 4.2)));
    const base = (enraged ? 1.05 : 0.98) * pop * boss.scale;
    m.scale.set(base * (1 + flashK * 0.07), base * (1 - stomp * 0.045) * (1 - flashK * 0.06), base * (1 + flashK * 0.07));
    m.position.y = stomp * 0.16 - 0.02;
    m.rotation.z = Math.sin(age * 2.6) * 0.045 + (boss.stun > 0 ? Math.sin(t * 22) * 0.12 : 0);
    m.rotation.x = boss.stun > 0 ? 0.12 : Math.sin(age * 1.7) * 0.035;

    if (flashK > 0) {
      model.material.emissive.setRGB(0.62 * flashK, 0.14 * flashK, 0.32 * flashK);
      model.material.emissiveIntensity = 0.5;
    } else if (boss.stun > 0) {
      model.material.emissive.setRGB(0.18, 0.5, 0.62);
      model.material.emissiveIntensity = 0.5;
    } else if (enraged) {
      const p = 0.55 + Math.sin(t * 9) * 0.35;
      model.material.emissive.setRGB(0.5 * p, 0.04, 0.24 * p);
      model.material.emissiveIntensity = 0.55;
    } else {
      const p = 0.35 + Math.sin(t * 3) * 0.15;
      model.material.emissive.setRGB(0.35 * p, 0.05, 0.3 * p);
      model.material.emissiveIntensity = 0.5;
    }
    if (aura.current) {
      aura.current.position.set(0, 0.05, 0);
      const rr = 1.6 + Math.sin(t * 3.2) * 0.1 + (enraged ? 0.35 : 0);
      aura.current.scale.setScalar(rr);
      aura.current.rotation.y = t * 0.6;
      auraMat.opacity = 0.32 + Math.sin(t * 5) * 0.1 + (enraged ? 0.18 : 0);
      auraMat.color.setRGB(enraged ? 1.9 : 1.45, enraged ? 0.28 : 0.36, enraged ? 0.75 : 1.15);
    }
    if (light.current) light.current.intensity = (enraged ? 22 : 14) + Math.sin(t * 6) * 4;
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={body} geometry={model.geometry} material={model.material} castShadow />
      <mesh ref={aura} geometry={auraGeo} material={auraMat} renderOrder={1} />
      <pointLight ref={light} color="#ff4fd8" intensity={14} distance={11} decay={2} position={[0, 2.6, 0]} />
    </group>
  );
}
