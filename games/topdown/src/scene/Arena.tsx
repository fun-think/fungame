/** 星野竞技场：ComfyUI 地表贴图 + 符文割草环 + 石环 + 发光水晶 / 灯花 / 岩石 + 萤火虫。 */
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ARENA_RADIUS } from "../game/constants";
import { makeRng } from "../game/rng";
import { TEX } from "./assets";
import { makeRuneTexture, makeSoftCircleTexture } from "./geometry";
import { LOW_QUALITY } from "./layout";

function configure(tex: THREE.Texture, repeatX: number, repeatY = repeatX): THREE.Texture {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

interface PropInstance {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  color?: THREE.Color;
}

function buildInstances(geo: THREE.BufferGeometry, mat: THREE.Material, items: PropInstance[], castShadow = false): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const dummy = new THREE.Object3D();
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.ry, 0);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (it.color) mesh.setColorAt(i, it.color);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.frustumCulled = false;
  return mesh;
}

function BorderProps() {
  const meshes = useMemo(() => {
    const rng = makeRng(20261230);
    const R = ARENA_RADIUS;

    // --- crystals: luminous clusters just outside the stone ring
    const crystalGeo = new THREE.ConeGeometry(0.42, 1.9, 5, 1);
    crystalGeo.translate(0, 0.95, 0);
    const crystalMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    const crystalPalette = [
      new THREE.Color(0.45, 1.55, 2.25),
      new THREE.Color(2.1, 0.7, 2.1),
      new THREE.Color(2.25, 1.45, 0.45),
      new THREE.Color(0.55, 2.0, 1.25),
    ];
    const crystals: PropInstance[] = [];
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      const r = R + 4.2 + rng() * 3.4;
      const big = i % 3 === 0;
      const base = crystalPalette[Math.floor(rng() * crystalPalette.length)];
      const h = big ? 1.5 + rng() * 0.8 : 0.7 + rng() * 0.7;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      crystals.push({ x: cx, y: 0, z: cz, sx: big ? 1 : 0.65, sy: h, sz: big ? 1 : 0.65, ry: rng() * 6.28, color: base.clone().multiplyScalar(0.9 + rng() * 0.3) });
      // small companion shard
      if (big) {
        const a2 = a + (rng() > 0.5 ? 0.12 : -0.12);
        crystals.push({ x: Math.cos(a2) * (r + 0.8), y: 0, z: Math.sin(a2) * (r + 0.8), sx: 0.55, sy: h * 0.55, sz: 0.55, ry: rng() * 6.28, color: base.clone().multiplyScalar(0.7) });
      }
    }
    const crystalMesh = buildInstances(crystalGeo, crystalMat, crystals);

    // --- lantern flowers: tall glowing bulbs on stems
    const stemGeo = new THREE.CylinderGeometry(0.07, 0.13, 1.5, 6);
    stemGeo.translate(0, 0.75, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: "#256b52", roughness: 0.8 });
    const bulbGeo = new THREE.SphereGeometry(0.36, 14, 10);
    const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    const stems: PropInstance[] = [];
    const bulbs: PropInstance[] = [];
    const bulbColors = [new THREE.Color(2.6, 1.95, 0.55), new THREE.Color(2.5, 1.1, 0.45), new THREE.Color(2.3, 2.0, 0.7), new THREE.Color(1.1, 2.1, 2.1)];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + 0.11 + (rng() - 0.5) * 0.1;
      const r = R + 2.3 + rng() * 1.5;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.85 + rng() * 0.5;
      stems.push({ x, y: 0, z, sx: 1, sy: h, sz: 1, ry: rng() * 6.28 });
      bulbs.push({ x, y: 1.45 * h, z, sx: 0.8 + rng() * 0.45, sy: 0.78 + rng() * 0.4, sz: 0.8 + rng() * 0.45, ry: 0, color: bulbColors[i % bulbColors.length].clone().multiplyScalar(0.85 + rng() * 0.25) });
    }
    const stemMesh = buildInstances(stemGeo, stemMat, stems);
    const bulbMesh = buildInstances(bulbGeo, bulbMat, bulbs);

    // --- mossy rocks
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: "#5b5688", roughness: 0.92, flatShading: true });
    const rocks: PropInstance[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + 0.27 + (rng() - 0.5) * 0.2;
      const r = R + 1.7 + rng() * 1.3;
      const s = 0.55 + rng() * 0.75;
      rocks.push({ x: Math.cos(a) * r, y: s * 0.35, z: Math.sin(a) * r, sx: s * 1.1, sy: s * 0.7, sz: s, ry: rng() * 6.28 });
    }
    const rockMesh = buildInstances(rockGeo, rockMat, rocks, false);

    // --- low stone pillars (8) mark the cardinal directions
    const pillarGeo = new THREE.CylinderGeometry(0.5, 0.68, 2.2, 6);
    pillarGeo.translate(0, 1.1, 0);
    const pillarMat = new THREE.MeshStandardMaterial({ color: "#7c74ae", roughness: 0.82, metalness: 0.08, flatShading: true });
    const pillars: PropInstance[] = [];
    const capGeo = new THREE.CylinderGeometry(0.74, 0.6, 0.24, 6);
    capGeo.translate(0, 2.3, 0);
    const capMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    const caps: PropInstance[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const r = R + 1.55;
      pillars.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, sx: 1, sy: 1, sz: 1, ry: a });
      caps.push({ x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, sx: 1, sy: 1, sz: 1, ry: a, color: i % 2 === 0 ? new THREE.Color(1.5, 2.2, 0.9) : new THREE.Color(0.8, 1.8, 2.4) });
    }
    const pillarMesh = buildInstances(pillarGeo, pillarMat, pillars);
    const capMesh = buildInstances(capGeo, capMat, caps);

    return [rockMesh, pillarMesh, capMesh, stemMesh, crystalMesh, bulbMesh];
  }, []);

  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

function Fireflies() {
  const count = LOW_QUALITY ? 70 : 150;
  const tex = useMemo(() => makeSoftCircleTexture(), []);
  const data = useMemo(() => {
    const rng = makeRng(8881);
    const arr: { r: number; a: number; y: number; sp: number; ph: number; amp: number }[] = [];
    for (let i = 0; i < count; i++) {
      arr.push({ r: 3 + rng() * (ARENA_RADIUS - 1), a: rng() * Math.PI * 2, y: 0.5 + rng() * 4.6, sp: 0.08 + rng() * 0.16, ph: rng() * 6.28, amp: 0.25 + rng() * 0.55 });
    }
    return arr;
  }, [count]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const d = data[i];
      const warm = i % 3 !== 0;
      pos[i * 3] = Math.cos(d.a) * d.r;
      pos[i * 3 + 1] = d.y;
      pos[i * 3 + 2] = Math.sin(d.a) * d.r;
      if (warm) {
        col[i * 3] = 2.6;
        col[i * 3 + 1] = 2.0;
        col[i * 3 + 2] = 0.65;
      } else {
        col[i * 3] = 0.8;
        col[i * 3 + 1] = 2.3;
        col[i * 3 + 2] = 1.7;
      }
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, [count, data]);
  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.36,
        map: tex,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false,
      }),
    [tex],
  );
  const ref = useRef<THREE.Points>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const attr = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      const d = data[i];
      const a = d.a + t * d.sp;
      const r = d.r + Math.sin(t * 0.5 + d.ph) * d.amp;
      attr.setXYZ(i, Math.cos(a) * r, d.y + Math.sin(t * 1.3 * d.sp * 6 + d.ph) * 0.45, Math.sin(a) * r);
    }
    attr.needsUpdate = true;
    if (ref.current) ref.current.visible = true;
  });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} />;
}

export function Arena() {
  const [groundSrc, stoneSrc] = useTexture([TEX.ground, TEX.stone]);
  const maps = useMemo(
    () => ({
      disc: configure(groundSrc, 6.4, 6.4),
      outer: configure(groundSrc, 22, 22),
      stone: configure(stoneSrc, 5, 5),
    }),
    [groundSrc, stoneSrc],
  );
  const runeTex = useMemo(() => makeRuneTexture(), []);

  return (
    <group>
      {/* far dark meadow outside the mowed field */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial map={maps.outer} color="#59458a" roughness={0.95} metalness={0} />
      </mesh>

      {/* arena floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[ARENA_RADIUS + 0.05, 96]} />
        <meshStandardMaterial map={maps.disc} color="#f2ecff" roughness={0.86} metalness={0.02} />
      </mesh>

      {/* glowing mowed-lawn rune markings */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.016, 0]}>
        <planeGeometry args={[42, 42]} />
        <meshBasicMaterial map={runeTex} transparent opacity={0.82} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} color="#9dffd6" />
      </mesh>

      {/* stone border ring */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.008, 0]} receiveShadow>
        <ringGeometry args={[ARENA_RADIUS + 0.02, ARENA_RADIUS + 3.5, 96, 1]} />
        <meshStandardMaterial map={maps.stone} color="#a99bd6" roughness={0.88} metalness={0.04} />
      </mesh>

      {/* luminous rim lines */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.024, 0]}>
        <ringGeometry args={[ARENA_RADIUS - 0.06, ARENA_RADIUS + 0.1, 96]} />
        <meshBasicMaterial color={new THREE.Color(1.1, 2.6, 1.9)} toneMapped={false} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.024, 0]}>
        <ringGeometry args={[ARENA_RADIUS + 3.38, ARENA_RADIUS + 3.52, 96]} />
        <meshBasicMaterial color={new THREE.Color(0.75, 1.3, 2.5)} toneMapped={false} transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      <BorderProps />
      <Fireflies />
    </group>
  );
}
