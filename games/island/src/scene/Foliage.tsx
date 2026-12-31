/** 植被：实例化棕榈树、灌木、短草与可躲藏 / 可燃的高草丛（风摆 shader）。 */
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TAU, mulberry32 } from "../game/math";
import { ALL_TALL_GRASS, isGrass, padClearDistance, pathDistance, terrainHeight, terrainSlope } from "../game/terrain";
import { ENV } from "./env";
import { LOW_QUALITY } from "./layout";

function buildPalmGeometries(): { trunk: THREE.BufferGeometry; fronds: THREE.BufferGeometry } {
  const trunk = new THREE.CylinderGeometry(0.13, 0.27, 4.8, 6, 6, true);
  trunk.translate(0, 2.4, 0);
  const pos = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 4.8;
    pos.setX(i, pos.getX(i) + t * t * 1.05);
    pos.setZ(i, pos.getZ(i) + t * t * 0.32);
  }
  trunk.computeVertexNormals();
  const top = new THREE.Vector3(1.05, 4.78, 0.32);
  const parts: THREE.BufferGeometry[] = [];
  const FRONDS = 9;
  for (let f = 0; f < FRONDS; f++) {
    const a = (f / FRONDS) * TAU + 0.35;
    const droop = 0.85 + (f % 3) * 0.22;
    const len = 2.5 + (f % 2) * 0.45;
    const segs = 5;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const sx = -dz;
    const sz = dx;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const r = t * len;
      const lift = Math.sin(t * Math.PI * 0.72) * 0.62 - t * t * droop;
      const w = 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), 0.7) * (1 - t * 0.22);
      const cx = top.x + dx * r;
      const cy = top.y + lift;
      const cz = top.z + dz * r;
      positions.push(cx + sx * w, cy - 0.14 * w, cz + sz * w);
      positions.push(cx - sx * w, cy - 0.14 * w, cz - sz * w);
      const shade = 0.68 + t * 0.34;
      colors.push(0.17 * shade, 0.52 * shade, 0.16 * shade, 0.2 * shade, 0.58 * shade, 0.18 * shade);
    }
    for (let s = 0; s < segs; s++) {
      const i0 = s * 2;
      indices.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeGeometries(parts);
  const fronds = merged ?? parts[0];
  return { trunk, fronds };
}

function buildBushGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const offsets: [number, number, number, number][] = [
    [0, 0.42, 0, 0.62],
    [0.45, 0.32, 0.15, 0.46],
    [-0.38, 0.3, -0.22, 0.42],
    [0.05, 0.35, -0.42, 0.38],
  ];
  for (const [x, y, z, r] of offsets) {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.translate(x, y, z);
    g.deleteAttribute("uv");
    parts.push(g);
  }
  const merged = mergeGeometries(parts);
  return merged ?? parts[0];
}

function buildGrassGeometry(blades: number, height: number, spread: number, width: number, seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = rng() * TAU;
    const r = rng() * spread;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const h = height * (0.7 + rng() * 0.5);
    const lean = (rng() - 0.5) * 0.55;
    const la = rng() * TAU;
    const lx = Math.cos(la) * lean;
    const lz = Math.sin(la) * lean;
    const w = width * (0.7 + rng() * 0.5);
    const base = positions.length / 3;
    positions.push(bx - w, 0, bz, bx + w, 0, bz, bx + lx * 0.35 - w * 0.55, h * 0.55, bz + lz * 0.35, bx + lx * 0.35 + w * 0.55, h * 0.55, bz + lz * 0.35, bx + lx, h, bz + lz);
    colors.push(0.16, 0.26, 0.06, 0.16, 0.26, 0.06, 0.34, 0.48, 0.12, 0.34, 0.48, 0.12, 0.58, 0.66, 0.2);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function applyWind(material: THREE.MeshStandardMaterial, strength: number, key: string): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ENV.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 islIp = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 islIp = vec2(0.0);
        #endif
        float islSway = sin(uTime * 1.7 + islIp.x * 0.33 + islIp.y * 0.27) * 0.65 + sin(uTime * 3.1 + islIp.x * 0.9 + islIp.y * 0.7) * 0.2;
        float islH = max(transformed.y, 0.0);
        transformed.x += islSway * islH * islH * ${strength.toFixed(3)};
        transformed.z += cos(uTime * 1.35 + islIp.x * 0.21 + islIp.y * 0.3) * islH * islH * ${(strength * 0.6).toFixed(3)};`,
      );
  };
  material.customProgramCacheKey = () => key;
}

function scatterInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  count: number,
  seed: number,
  place: (rng: () => number) => { x: number; y: number; z: number; s: number; ry: number; tint: number } | null,
  castShadow = false,
): THREE.InstancedMesh {
  const rng = mulberry32(seed);
  const items: { x: number; y: number; z: number; s: number; ry: number; tint: number }[] = [];
  let tries = 0;
  while (items.length < count && tries++ < count * 14) {
    const it = place(rng);
    if (it) items.push(it);
  }
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.ry, 0);
    dummy.scale.setScalar(it.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.26 + it.tint * 0.06, 0.45, 0.34 + it.tint * 0.16);
    mesh.setColorAt(i, col);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

export function Foliage() {
  const meshes = useMemo(() => {
    const { trunk, fronds } = buildPalmGeometries();
    const palmCount = LOW_QUALITY ? 100 : 168;
    const palmPlace = (rng: () => number) => {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * 148;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h < 1.6 || h > 22) return null;
      if (padClearDistance(x, z) < 1.8 || pathDistance(x, z) < 3.4) return null;
      if (terrainSlope(x, z) > 0.55) return null;
      return { x, y: h - 0.1, z, s: 0.82 + rng() * 0.62, ry: rng() * TAU, tint: rng() };
    };
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#8a6a45", roughness: 0.92, metalness: 0 });
    const frondMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, emissive: new THREE.Color("#164010"), emissiveIntensity: 0.55 });
    applyWind(frondMat, 0.035, "island-palm-wind");
    const trunkMesh = scatterInstanced(trunk, trunkMat, palmCount, 1001, palmPlace, true);
    trunkMesh.instanceColor = null;
    const frondMesh = scatterInstanced(fronds, frondMat, palmCount, 1001, palmPlace, true);
    // 让树干不使用实例色（保持树皮色）
    trunkMesh.instanceColor = null;
    trunkMesh.material = trunkMat;

    const bushGeo = buildBushGeometry();
    const bushMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, flatShading: true });
    const bushCount = LOW_QUALITY ? 120 : 220;
    const bushPlace = (rng: () => number) => {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * 146;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = terrainHeight(x, z);
      if (h < 2.2 || h > 24) return null;
      if (padClearDistance(x, z) < 1.2 || pathDistance(x, z) < 3.0) return null;
      if (terrainSlope(x, z) > 0.68) return null;
      return { x, y: h, z, s: 0.6 + rng() * 0.85, ry: rng() * TAU, tint: rng() };
    };
    const bushMesh = scatterInstanced(bushGeo, bushMat, bushCount, 2002, bushPlace, true);
    const bushCol = new THREE.Color();
    const bRng = mulberry32(2002);
    for (let i = 0; i < bushMesh.count; i++) {
      bushCol.setHSL(0.27 + bRng() * 0.06, 0.42 + bRng() * 0.12, 0.34 + bRng() * 0.14);
      bushMesh.setColorAt(i, bushCol);
    }
    if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;

    // 短草
    const shortGeo = buildGrassGeometry(5, 0.42, 0.24, 0.05, 31);
    const shortMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    applyWind(shortMat, 0.32, "island-grass-wind");
    const shortCount = LOW_QUALITY ? 900 : 2100;
    const shortPlace = (rng: () => number) => {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * 140;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!isGrass(x, z)) return null;
      return { x, y: terrainHeight(x, z), z, s: 0.75 + rng() * 0.85, ry: rng() * TAU, tint: rng() };
    };
    const shortMesh = scatterInstanced(shortGeo, shortMat, shortCount, 3003, shortPlace, false);
    shortMesh.instanceColor = null;

    // 高草丛（可隐蔽 / 可燃）
    const tallGeo = buildGrassGeometry(7, 1.12, 0.4, 0.068, 57);
    const tallMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    applyWind(tallMat, 0.17, "island-tallgrass-wind");
    const spacing = LOW_QUALITY ? 1.15 : 0.82;
    const tallPositions: { x: number; z: number }[] = [];
    const trng = mulberry32(4004);
    for (const zone of ALL_TALL_GRASS) {
      const count = Math.floor((Math.PI * zone.r * zone.r) / (spacing * spacing));
      for (let i = 0; i < count; i++) {
        const a = trng() * TAU;
        const r = Math.sqrt(trng()) * zone.r;
        const x = zone.x + Math.cos(a) * r;
        const z = zone.z + Math.sin(a) * r;
        const h = terrainHeight(x, z);
        if (h < 2) continue;
        if (pathDistance(x, z) < 2.2) continue;
        tallPositions.push({ x, z });
      }
    }
    const tallMesh = new THREE.InstancedMesh(tallGeo, tallMat, tallPositions.length);
    const dummy = new THREE.Object3D();
    const tc = new THREE.Color();
    tallPositions.forEach((p, i) => {
      const s = 0.8 + trng() * 0.6;
      dummy.position.set(p.x, terrainHeight(p.x, p.z), p.z);
      dummy.rotation.set(0, trng() * TAU, 0);
      dummy.scale.set(s, s * (0.9 + trng() * 0.35), s);
      dummy.updateMatrix();
      tallMesh.setMatrixAt(i, dummy.matrix);
      tc.setHSL(0.17 + trng() * 0.06, 0.5, 0.44 + trng() * 0.14);
      tallMesh.setColorAt(i, tc);
    });
    tallMesh.instanceMatrix.needsUpdate = true;
    if (tallMesh.instanceColor) tallMesh.instanceColor.needsUpdate = true;
    tallMesh.frustumCulled = false;

    return { trunkMesh, frondMesh, bushMesh, shortMesh, tallMesh };
  }, []);

  return (
    <>
      <primitive object={meshes.trunkMesh} />
      <primitive object={meshes.frondMesh} />
      <primitive object={meshes.bushMesh} />
      <primitive object={meshes.shortMesh} />
      <primitive object={meshes.tallMesh} />
    </>
  );
}
