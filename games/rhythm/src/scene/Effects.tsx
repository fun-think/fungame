/** 3D 实时特效：命中火花 / 冲击环 / 光柱 / 星拍金色爆发 / FEVER 彩纸，事件来自 session.fxQueue。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { HIGHWAY_Y, LANE_COLORS, RECEPTOR_Z } from "../game/constants";
import { fxQueue } from "../game/session";
import { makeBeamTexture, makeRingTexture, makeSparkTexture } from "./canvasTextures";
import { LANE_X } from "./layout";

const MAX_SPARKS = 420;
const RINGS = 12;
const PILLARS = 10;

interface Spark {
  life: number;
  max: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  grav: number;
  spin: number;
  rot: number;
  r: number;
  g: number;
  b: number;
  kind: 0 | 1; // 0 spark, 1 confetti
}

interface RingState {
  life: number;
  max: number;
  x: number;
  z: number;
  s0: number;
  s1: number;
  r: number;
  g: number;
  b: number;
}

interface PillarState {
  life: number;
  max: number;
  x: number;
  z: number;
  w: number;
  h: number;
  r: number;
  g: number;
  b: number;
}

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

const SPARK_GEO = new THREE.PlaneGeometry(1, 1);
const RING_GEO = new THREE.PlaneGeometry(1, 1);
const PILLAR_GEO = new THREE.PlaneGeometry(1, 1);

export function Effects() {
  const sparkRef = useRef<THREE.InstancedMesh>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const pillarRefs = useRef<(THREE.Mesh | null)[]>([]);

  const textures = useMemo(
    () => ({ spark: makeSparkTexture(), ring: makeRingTexture(), beam: makeBeamTexture() }),
    [],
  );
  useEffect(
    () => () => {
      textures.spark.dispose();
      textures.ring.dispose();
      textures.beam.dispose();
    },
    [textures],
  );

  const sparks = useRef<Spark[]>(Array.from({ length: MAX_SPARKS }, () => ({ life: 0, max: 1, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1, grav: 0, spin: 0, rot: 0, r: 1, g: 1, b: 1, kind: 0 as const })));
  const sparkCur = useRef(0);
  const rings = useRef<RingState[]>(Array.from({ length: RINGS }, () => ({ life: 0, max: 1, x: 0, z: 0, s0: 0.4, s1: 1.2, r: 1, g: 1, b: 1 })));
  const ringCur = useRef(0);
  const pillars = useRef<PillarState[]>(Array.from({ length: PILLARS }, () => ({ life: 0, max: 1, x: 0, z: 0, w: 1, h: 2, r: 1, g: 1, b: 1 })));
  const pillarCur = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);
  const laneCols = useMemo(() => LANE_COLORS.map((c) => new THREE.Color(c)), []);

  const api = useMemo(() => {
    const spawnSpark = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, col: THREE.Color, grav = 6, kind: 0 | 1 = 0) => {
      const p = sparks.current[sparkCur.current++ % MAX_SPARKS];
      p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = life; p.max = life; p.size = size; p.grav = grav; p.r = col.r; p.g = col.g; p.b = col.b;
      p.spin = rnd(-8, 8); p.rot = rnd(0, 6.28); p.kind = kind;
    };
    const spawnRing = (x: number, z: number, s0: number, s1: number, life: number, col: THREE.Color) => {
      const r = rings.current[ringCur.current++ % RINGS];
      r.life = life; r.max = life; r.x = x; r.z = z; r.s0 = s0; r.s1 = s1; r.r = col.r; r.g = col.g; r.b = col.b;
    };
    const spawnPillar = (x: number, z: number, w: number, h: number, life: number, col: THREE.Color) => {
      const p = pillars.current[pillarCur.current++ % PILLARS];
      p.life = life; p.max = life; p.x = x; p.z = z; p.w = w; p.h = h; p.r = col.r; p.g = col.g; p.b = col.b;
    };
    return { spawnSpark, spawnRing, spawnPillar };
  }, []);

  // 消费引擎事件（在 useFrame 里消费，确保与渲染同步）
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sparkMesh = sparkRef.current;
    if (!sparkMesh) return;

    while (fxQueue.length) {
      const ev = fxQueue.shift()!;
      const laneCol = laneCols[Math.max(0, Math.min(3, ev.lane ?? 0))];
      if (ev.kind === "judge" && ev.judgment) {
        const lane = Math.max(0, Math.min(3, ev.lane ?? 0));
        const x = LANE_X[lane];
        const y = HIGHWAY_Y + 0.32;
        const z = RECEPTOR_Z - 0.05;
        if (ev.judgment === "miss") {
          tmpCol.setRGB(1.0, 0.25, 0.3);
          for (let i = 0; i < 5; i++) api.spawnSpark(x, y, z, rnd(-0.8, 0.8), rnd(0.4, 1.4), rnd(-0.4, 0.6), rnd(0.22, 0.36), rnd(0.1, 0.16), tmpCol, 4);
        } else if (ev.point === "star") {
          tmpCol.copy(laneCols[0]).lerp(new THREE.Color("#ffd24a"), 0.7).multiplyScalar(1.6);
          const gold = new THREE.Color("#ffd24a");
          const cx = 0;
          const cz = RECEPTOR_Z - 0.05;
          const cy = HIGHWAY_Y + 0.75;
          for (let i = 0; i < 34; i++) {
            const a = (i / 34) * Math.PI * 2 + rnd(-0.1, 0.1);
            const sp = rnd(1.6, 4.6);
            api.spawnSpark(cx, cy, cz, Math.cos(a) * sp, rnd(1.5, 4.8), Math.sin(a) * sp * 0.5, rnd(0.45, 0.9), rnd(0.16, 0.34), i % 3 === 0 ? laneCol : gold, 5.5);
          }
          tmpCol.set("#ffd24a").multiplyScalar(1.5);
          api.spawnRing(cx, cz, 0.5, 4.2, 0.55, tmpCol);
          api.spawnRing(cx, cz, 0.3, 2.8, 0.4, new THREE.Color(1.6, 1.1, 0.4));
          api.spawnPillar(cx, cz, 1.6, 4.6, 0.42, tmpCol);
        } else {
          const n = ev.judgment === "perfect" ? 12 : ev.judgment === "great" ? 8 : 5;
          const mul = ev.judgment === "perfect" ? 1.55 : 1.25;
          tmpCol.copy(laneCol).multiplyScalar(mul);
          const big = ev.point === "holdTail" || ev.point === "holdHead" || ev.point === "slideHead";
          for (let i = 0; i < n; i++) {
            const a = rnd(0, Math.PI * 2);
            const sp = rnd(0.8, big ? 3.4 : 2.7);
            api.spawnSpark(x + rnd(-0.2, 0.2), y, z + rnd(-0.1, 0.1), Math.cos(a) * sp, rnd(1.2, 3.6), Math.sin(a) * sp * 0.45, rnd(0.24, 0.5), rnd(0.1, big ? 0.24 : 0.19), tmpCol, 7);
          }
          api.spawnRing(x, z, 0.32, big ? 1.65 : 1.3, 0.3, tmpCol);
          api.spawnPillar(x, z, big ? 0.95 : 0.78, big ? 2.6 : 1.9, 0.26, tmpCol);
        }
      } else if (ev.kind === "feverStart") {
        const colors = ["#35e0ff", "#3dffb0", "#ffc93d", "#ff5fd2", "#ffffff"];
        for (let i = 0; i < 64; i++) {
          const c = new THREE.Color(colors[i % colors.length]);
          tmpCol.copy(c).multiplyScalar(1.5);
          const x = rnd(-5.2, 5.2);
          const z = rnd(-6.5, 2.2);
          api.spawnSpark(x, rnd(1.2, 5.2), z, rnd(-0.6, 0.6), rnd(0.2, 1.8), rnd(-0.4, 0.4), rnd(0.9, 1.8), rnd(0.14, 0.26), tmpCol, 2.2, 1);
        }
        tmpCol.set("#ffd24a").multiplyScalar(1.4);
        api.spawnRing(0, RECEPTOR_Z, 0.6, 5.2, 0.7, tmpCol);
        api.spawnRing(0, -4.6, 1.0, 7.5, 0.8, new THREE.Color(1.5, 1.1, 0.5));
      }
    }

    // --- 更新粒子
    let n = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = sparks.current[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.spin * dt;
      if (p.y < 0.06) {
        p.y = 0.06;
        p.vy *= -0.35;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      const k = p.life / p.max;
      const size = p.size * (p.kind === 1 ? 1 : 0.4 + 0.6 * k);
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.setFromEuler(new THREE.Euler(0, 0, p.rot));
      if (p.kind === 1) dummy.quaternion.setFromEuler(new THREE.Euler(p.rot, p.rot * 0.7, p.rot * 0.4));
      dummy.scale.set(size * (p.kind === 1 ? 1.5 : 1), size, 1);
      dummy.updateMatrix();
      sparkMesh.setMatrixAt(n, dummy.matrix);
      tmpCol.setRGB(p.r * (0.3 + 0.7 * k), p.g * (0.3 + 0.7 * k), p.b * (0.3 + 0.7 * k));
      sparkMesh.setColorAt(n, tmpCol);
      n++;
    }
    sparkMesh.count = n;
    sparkMesh.instanceMatrix.needsUpdate = true;
    if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;

    // --- 更新冲击环
    for (let i = 0; i < RINGS; i++) {
      const r = rings.current[i];
      const mesh = ringRefs.current[i];
      if (!mesh) continue;
      if (r.life <= 0) {
        mesh.visible = false;
        continue;
      }
      r.life -= dt;
      if (r.life <= 0) {
        mesh.visible = false;
        continue;
      }
      const k = 1 - r.life / r.max;
      const s = r.s0 + (r.s1 - r.s0) * (1 - Math.pow(1 - k, 2.2));
      mesh.visible = true;
      mesh.position.set(r.x, HIGHWAY_Y + 0.06 + i * 0.002, r.z);
      mesh.scale.set(s, s, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.setRGB(r.r, r.g, r.b);
      mat.opacity = (1 - k) * 0.9;
    }
    // --- 更新光柱
    for (let i = 0; i < PILLARS; i++) {
      const p = pillars.current[i];
      const mesh = pillarRefs.current[i];
      if (!mesh) continue;
      if (p.life <= 0) {
        mesh.visible = false;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        mesh.visible = false;
        continue;
      }
      const k = 1 - p.life / p.max;
      mesh.visible = true;
      const h = p.h * (0.6 + 0.4 * Math.min(1, k * 3));
      mesh.position.set(p.x, HIGHWAY_Y + 0.08 + h / 2, p.z);
      mesh.scale.set(p.w * (1 - k * 0.35), h, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.setRGB(p.r, p.g, p.b);
      mat.opacity = (1 - k) * 0.85;
    }
  });

  return (
    <group>
      <instancedMesh ref={sparkRef} args={[SPARK_GEO, undefined, MAX_SPARKS]} frustumCulled={false} renderOrder={8}>
        <meshBasicMaterial map={textures.spark} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      {Array.from({ length: RINGS }, (_, i) => (
        <mesh key={i} ref={(m) => { ringRefs.current[i] = m; }} geometry={RING_GEO} rotation-x={-Math.PI / 2} visible={false} renderOrder={7}>
          <meshBasicMaterial map={textures.ring} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      ))}
      {Array.from({ length: PILLARS }, (_, i) => (
        <mesh key={i} ref={(m) => { pillarRefs.current[i] = m; }} geometry={PILLAR_GEO} visible={false} renderOrder={7}>
          <meshBasicMaterial map={textures.beam} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
