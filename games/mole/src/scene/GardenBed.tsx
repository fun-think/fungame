/** 花圃木框：大草坪 + 抬高的木板花圃 + 泥土 + 前景石板 / 野花点缀。 */
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BED_HALF, BED_Y } from "./layout";
import { tiled, useGameTextures } from "./materials";

/** 确定性伪随机（装饰摆放用，保证每次一致） */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tuft {
  x: number;
  z: number;
  s: number;
  yaw: number;
  hue: "leaf" | "gold" | "cream" | "pink";
}

function GardenFlowers() {
  const tufts = useMemo<Tuft[]>(() => {
    const r = prng(20261229);
    const hueList: Tuft["hue"][] = ["leaf", "leaf", "gold", "cream", "pink"];
    const out: Tuft[] = [];
    for (let i = 0; i < 90; i++) {
      const x = (r() * 2 - 1) * 9.5;
      const z = (r() * 2 - 1) * 8.5 - 1.0;
      // 花圃内和正前方通道不长花
      if (Math.abs(x) < BED_HALF + 0.7 && Math.abs(z) < BED_HALF + 0.7) continue;
      if (Math.abs(x) < 1.6 && z > BED_HALF) continue;
      out.push({ x, z, s: 0.7 + r() * 0.9, yaw: r() * Math.PI * 2, hue: hueList[Math.floor(r() * hueList.length)] });
    }
    return out;
  }, []);

  const colorFor: Record<Tuft["hue"], string> = { leaf: "#4d9a3a", gold: "#ffd24a", cream: "#fff3d6", pink: "#ff8fb0" };
  const stems = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!stems.current || !heads.current) return;
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    tufts.forEach((t, i) => {
      d.rotation.set(0, t.yaw, 0);
      d.scale.set(t.s, t.s, t.s);
      d.position.set(t.x, 0.11 * t.s, t.z);
      d.updateMatrix();
      stems.current!.setMatrixAt(i, d.matrix);
      d.position.set(t.x, 0.25 * t.s, t.z);
      d.updateMatrix();
      heads.current!.setMatrixAt(i, d.matrix);
      heads.current!.setColorAt(i, c.set(colorFor[t.hue]));
    });
    stems.current.instanceMatrix.needsUpdate = true;
    heads.current.instanceMatrix.needsUpdate = true;
    if (heads.current.instanceColor) heads.current.instanceColor.needsUpdate = true;
  }, [tufts]);

  return (
    <group>
      <instancedMesh ref={stems} args={[undefined, undefined, tufts.length]} castShadow frustumCulled={false}>
        <coneGeometry args={[0.1, 0.24, 5]} />
        <meshStandardMaterial color="#3f8a34" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, tufts.length]} frustumCulled={false}>
        <sphereGeometry args={[0.075, 8, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.55} />
      </instancedMesh>
    </group>
  );
}

function SteppingStones() {
  const stones = useMemo(
    () => [
      { x: -1.15, z: 4.4, s: 0.55, r: 0.3 },
      { x: 0.55, z: 4.95, s: 0.62, r: 1.1 },
      { x: 2.1, z: 4.5, s: 0.5, r: 2.2 },
      { x: -2.55, z: 4.85, s: 0.48, r: 0.7 },
    ],
    [],
  );
  return (
    <group>
      {stones.map((s, i) => (
        <mesh key={i} position={[s.x, 0.035, s.z]} rotation={[0, s.r, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[s.s, s.s * 1.06, 0.07, 14]} />
          <meshStandardMaterial color="#a8a294" roughness={0.92} />
        </mesh>
      ))}
    </group>
  );
}

export function GardenBed() {
  const tex = useGameTextures();

  const mats = useMemo(() => {
    const lawn = new THREE.MeshStandardMaterial({ map: tiled(tex.turf, 26), roughness: 0.96, metalness: 0 });
    const soil = new THREE.MeshStandardMaterial({ map: tiled(tex.soil, 3), roughness: 0.98, metalness: 0 });
    const soilSide = new THREE.MeshStandardMaterial({ color: "#4b3220", roughness: 1 });
    const plankLong = new THREE.MeshStandardMaterial({ map: tiled(tex.planks, 4, 1), roughness: 0.72, metalness: 0.02 });
    const plankShort = new THREE.MeshStandardMaterial({ map: tiled(tex.planks, 4, 1), roughness: 0.72, metalness: 0.02 });
    const post = new THREE.MeshStandardMaterial({ map: tiled(tex.planks, 1, 1), roughness: 0.7, metalness: 0.02 });
    return { lawn, soil, soilSide, plankLong, plankShort, post };
  }, [tex]);

  const frame = BED_HALF + 0.14; // 木框中心线
  const frameW = 0.3;
  const frameH = 0.5;

  return (
    <group>
      {/* 大草坪 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow material={mats.lawn}>
        <planeGeometry args={[90, 90]} />
      </mesh>

      {/* 花圃土体 + 木板框 */}
      <mesh position={[0, BED_Y / 2, 0]} receiveShadow material={mats.soilSide} castShadow>
        <boxGeometry args={[BED_HALF * 2, BED_Y, BED_HALF * 2]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, BED_Y + 0.004, 0]} receiveShadow material={mats.soil}>
        <planeGeometry args={[BED_HALF * 2, BED_HALF * 2]} />
      </mesh>

      {/* 四边木框 */}
      <mesh position={[-(BED_HALF + frameW / 2), frameH / 2, 0]} castShadow receiveShadow material={mats.plankLong}>
        <boxGeometry args={[frameW, frameH, BED_HALF * 2 + frameW * 2]} />
      </mesh>
      <mesh position={[BED_HALF + frameW / 2, frameH / 2, 0]} castShadow receiveShadow material={mats.plankLong}>
        <boxGeometry args={[frameW, frameH, BED_HALF * 2 + frameW * 2]} />
      </mesh>
      <mesh position={[0, frameH / 2, -(BED_HALF + frameW / 2)]} castShadow receiveShadow material={mats.plankShort}>
        <boxGeometry args={[BED_HALF * 2 + frameW * 2, frameH, frameW]} />
      </mesh>
      <mesh position={[0, frameH / 2, BED_HALF + frameW / 2]} castShadow receiveShadow material={mats.plankShort}>
        <boxGeometry args={[BED_HALF * 2 + frameW * 2, frameH, frameW]} />
      </mesh>
      {/* 四角立柱 */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (frame + 0.02), 0.33, sz * (frame + 0.02)]} castShadow receiveShadow material={mats.post}>
          <boxGeometry args={[0.42, 0.66, 0.42]} />
        </mesh>
      ))}
      {/* 木框上的金属角钉装饰 */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={`n${i}`} position={[sx * (frame + 0.02), 0.665, sz * (frame + 0.02)]} castShadow>
          <sphereGeometry args={[0.07, 10, 8]} />
          <meshStandardMaterial color="#d9a648" metalness={0.7} roughness={0.3} emissive="#6a4a10" emissiveIntensity={0.2} />
        </mesh>
      ))}

      <SteppingStones />
      <GardenFlowers />
    </group>
  );
}
