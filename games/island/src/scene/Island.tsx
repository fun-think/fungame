/** 岛屿地形网格 + 散布岩石（实例化）。 */
import { useMemo } from "react";
import * as THREE from "three";
import { TAU, mulberry32 } from "../game/math";
import { padClearDistance, pathDistance, terrainHeight, terrainSlope } from "../game/terrain";
import { GRID_N, LOW_QUALITY, WORLD_HALF } from "./layout";
import { getHeightGrid } from "./terrainGrid";
import { makeDetailTexture, makeTerrainTexture } from "./textures";

function buildTerrainGeometry(grid: Float32Array): THREE.BufferGeometry {
  const n = GRID_N;
  const count = (n + 1) * (n + 1);
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = new Uint32Array(n * n * 6);
  const step = (WORLD_HALF * 2) / n;
  for (let iz = 0; iz <= n; iz++) {
    const z = -WORLD_HALF + iz * step;
    for (let ix = 0; ix <= n; ix++) {
      const x = -WORLD_HALF + ix * step;
      const i = iz * (n + 1) + ix;
      positions[i * 3] = x;
      positions[i * 3 + 1] = grid[i];
      positions[i * 3 + 2] = z;
      uvs[i * 2] = (x + WORLD_HALF) / (WORLD_HALF * 2);
      uvs[i * 2 + 1] = (z + WORLD_HALF) / (WORLD_HALF * 2);
    }
  }
  let k = 0;
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const a = iz * (n + 1) + ix;
      const b = a + 1;
      const c = a + (n + 1);
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildRocks(): THREE.InstancedMesh {
  const rng = mulberry32(4242);
  const items: { x: number; y: number; z: number; s: number; ry: number }[] = [];
  const target = LOW_QUALITY ? 46 : 84;
  let tries = 0;
  while (items.length < target && tries++ < 5000) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 150;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (h < 0.15 || h > 30) continue;
    if (padClearDistance(x, z) < 2.2 || pathDistance(x, z) < 3.2) continue;
    const slope = terrainSlope(x, z);
    if (!(slope > 0.35 || h > 20 || h < 1.7) && rng() > 0.22) continue;
    const s = 0.55 + rng() * rng() * 2.2 + (slope > 0.5 ? 0.5 : 0);
    items.push({ x, y: h - s * 0.3, z, s, ry: rng() * TAU });
  }
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, metalness: 0, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(rng() * 0.5, it.ry, rng() * 0.5);
    dummy.scale.set(it.s * (0.85 + rng() * 0.5), it.s * (0.55 + rng() * 0.5), it.s * (0.85 + rng() * 0.5));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.09, 0.09, 0.4 + rng() * 0.18);
    mesh.setColorAt(i, col);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

export function Island() {
  const grid = useMemo(() => getHeightGrid(), []);
  const terrainTex = useMemo(() => makeTerrainTexture(grid, GRID_N, WORLD_HALF, LOW_QUALITY ? 512 : 768), [grid]);
  const detailTex = useMemo(() => makeDetailTexture(), []);
  const geometry = useMemo(() => buildTerrainGeometry(grid), [grid]);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: terrainTex, roughness: 0.96, metalness: 0 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uDetail = { value: detailTex };
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uDetail;");
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n  diffuseColor.rgb *= 0.76 + 0.48 * texture2D(uDetail, vMapUv * 130.0).r;",
      );
    };
    m.customProgramCacheKey = () => "island-terrain-v1";
    return m;
  }, [terrainTex, detailTex]);
  const rocks = useMemo(() => buildRocks(), []);
  return (
    <>
      <mesh geometry={geometry} material={material} receiveShadow frustumCulled={false} />
      <primitive object={rocks} />
    </>
  );
}
