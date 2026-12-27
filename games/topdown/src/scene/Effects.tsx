import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";

const MAX_PARTICLES = 900;
const NOVA_POOL = 10;
const CHAIN_POOL = 8;
const CHAIN_POINTS = 48;

export function Effects() {
  const positions = useMemo(() => new Float32Array(MAX_PARTICLES * 3), []);
  const colors = useMemo(() => new Float32Array(MAX_PARTICLES * 3), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.setDrawRange(0, 0);
    return g;
  }, [positions, colors]);

  const novas = useMemo(
    () =>
      Array.from({ length: NOVA_POOL }, () => {
        const ring = new THREE.RingGeometry(0.9, 1.0, 72);
        ring.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: "#ffd257",
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(ring, mat);
        mesh.visible = false;
        mesh.frustumCulled = false;
        return mesh;
      }),
    [],
  );

  const chains = useMemo(
    () =>
      Array.from({ length: CHAIN_POOL }, () => {
        const g = new THREE.BufferGeometry();
        const arr = new Float32Array(CHAIN_POINTS * 3);
        g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
        g.setDrawRange(0, 0);
        const mat = new THREE.LineBasicMaterial({
          color: "#d6b4ff",
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const line = new THREE.Line(g, mat);
        line.visible = false;
        line.frustumCulled = false;
        return line;
      }),
    [],
  );

  const telegraph = useMemo(() => {
    const ring = new THREE.RingGeometry(0.94, 1.0, 72);
    ring.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: "#ff3a1f",
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(ring, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    return mesh;
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    // ---- particles -----------------------------------------------------
    const ps = world.particles;
    const count = Math.min(ps.length, MAX_PARTICLES);
    for (let i = 0; i < count; i++) {
      const p = ps[i];
      const k = p.life / p.maxLife;
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
      const alpha = Math.min(1, k * 1.6);
      colors[i * 3] = p.r * alpha;
      colors[i * 3 + 1] = p.g * alpha;
      colors[i * 3 + 2] = p.b * alpha;
    }
    geo.setDrawRange(0, count);
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    // ---- novas ---------------------------------------------------------
    for (let i = 0; i < NOVA_POOL; i++) {
      const mesh = novas[i];
      const n = world.novas[i];
      if (!n || n.radius <= 0.01) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const life = Math.max(0, n.life / n.maxLife);
      mesh.position.set(n.x, 0.08, n.z);
      mesh.scale.setScalar(Math.max(0.05, n.radius));
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = life * 0.95;
      mat.color.set(n.hurt ? "#ff3a1f" : "#ffd257");
    }
    for (let i = world.novas.length; i < NOVA_POOL; i++) novas[i].visible = false;

    // ---- chain lightning ----------------------------------------------
    for (let i = 0; i < CHAIN_POOL; i++) {
      const line = chains[i];
      const c = world.chains[i];
      if (!c || c.pts.length < 2) {
        line.visible = false;
        continue;
      }
      line.visible = true;
      const attr = line.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      let idx = 0;
      for (let s = 0; s < c.pts.length - 1 && idx < CHAIN_POINTS - 2; s++) {
        const a = c.pts[s];
        const b = c.pts[s + 1];
        for (let k = 0; k < 3 && idx < CHAIN_POINTS - 2; k++) {
          const u = k / 3;
          const jitter = k === 0 ? 0 : 0.4;
          arr[idx * 3] = a.x + (b.x - a.x) * u + (Math.random() - 0.5) * jitter;
          arr[idx * 3 + 1] = 0.9 + Math.sin(t * 30 + idx) * 0.12;
          arr[idx * 3 + 2] = a.z + (b.z - a.z) * u + (Math.random() - 0.5) * jitter;
          idx++;
        }
      }
      const last = c.pts[c.pts.length - 1];
      arr[idx * 3] = last.x;
      arr[idx * 3 + 1] = 0.9;
      arr[idx * 3 + 2] = last.z;
      idx++;
      attr.needsUpdate = true;
      line.geometry.setDrawRange(0, idx);
      (line.material as THREE.LineBasicMaterial).opacity = Math.min(1, c.life / c.maxLife + 0.2);
    }
    for (let i = world.chains.length; i < CHAIN_POOL; i++) chains[i].visible = false;

    // ---- boss telegraph ------------------------------------------------
    const boss = world.boss;
    if (boss && boss.telegraph > 0) {
      telegraph.visible = true;
      telegraph.position.set(boss.x, 0.08, boss.z);
      const k = 1 - boss.telegraph / (boss.enraged ? 0.9 : 1.05);
      telegraph.scale.setScalar(0.4 + k * 4.9);
      (telegraph.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.abs(Math.sin(t * 18)) * 0.55;
    } else {
      telegraph.visible = false;
    }
  });

  return (
    <group>
      <points geometry={geo} frustumCulled={false}>
        <pointsMaterial
          size={0.2}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
      {novas.map((mesh, i) => (
        <primitive key={`nova${i}`} object={mesh} />
      ))}
      {chains.map((line, i) => (
        <primitive key={`chain${i}`} object={line} />
      ))}
      <primitive object={telegraph} />
    </group>
  );
}
