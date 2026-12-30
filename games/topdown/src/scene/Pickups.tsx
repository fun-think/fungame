/** 星屑（经验宝石）与三种掉落物：生命之心 / 磁力线圈 / 星爆晶体。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { GEM_CAP } from "../game/constants";
import { getEngine } from "../game/session";
import { makeHeartGeometry, makeStarPickupGeometry } from "./geometry";

function useDispose(items: { dispose: () => void }[]): void {
  useEffect(() => () => items.forEach((i) => i.dispose()), [items]);
}

export function Pickups() {
  const gemGeo = useMemo(() => {
    const g = new THREE.OctahedronGeometry(0.18, 0);
    g.scale(1, 1.55, 1);
    return g;
  }, []);
  const gemMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), []);
  const gemMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(gemGeo, gemMat, GEM_CAP);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < GEM_CAP; i++) m.setColorAt(i, white);
    if (m.instanceColor) m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    return m;
  }, [gemGeo, gemMat]);

  const heartGeo = useMemo(() => makeHeartGeometry(), []);
  const magnetGeo = useMemo(() => new THREE.TorusGeometry(0.32, 0.12, 10, 22), []);
  const starGeo = useMemo(() => makeStarPickupGeometry(), []);
  const heartMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffc3d3", emissive: new THREE.Color(0.85, 0.16, 0.3), emissiveIntensity: 0.62, roughness: 0.32, metalness: 0.05 }), []);
  const magnetMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c8f4ff", emissive: new THREE.Color(0.2, 0.95, 1.5), emissiveIntensity: 0.72, roughness: 0.3, metalness: 0.2 }), []);
  const starMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#fff0bd", emissive: new THREE.Color(1.5, 0.95, 0.2), emissiveIntensity: 0.75, roughness: 0.3, metalness: 0.15 }), []);

  const heartMesh = useMemo(() => new THREE.InstancedMesh(heartGeo, heartMat, 10), [heartGeo, heartMat]);
  const magnetMesh = useMemo(() => new THREE.InstancedMesh(magnetGeo, magnetMat, 8), [magnetGeo, magnetMat]);
  const starMesh = useMemo(() => new THREE.InstancedMesh(starGeo, starMat, 8), [starGeo, starMat]);

  useDispose(useMemo(() => [gemGeo, gemMat, gemMesh, heartGeo, magnetGeo, starGeo, heartMat, magnetMat, starMat, heartMesh, magnetMesh, starMesh], [gemGeo, gemMat, gemMesh, heartGeo, magnetGeo, starGeo, heartMat, magnetMat, starMat, heartMesh, magnetMesh, starMesh]));

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const zero = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, -90, 0);
    o.scale.setScalar(0.0001);
    o.updateMatrix();
    return o.matrix.clone();
  }, []);

  useEffect(() => {
    for (const m of [heartMesh, magnetMesh, starMesh]) {
      for (let i = 0; i < m.count; i++) m.setMatrixAt(i, zero);
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
    }
  }, [heartMesh, magnetMesh, starMesh, zero]);

  useFrame((state) => {
    const e = getEngine();
    const t = state.clock.elapsedTime;

    // ---- XP shards ----
    let n = 0;
    if (e) {
      for (const g of e.gems) {
        if (n >= GEM_CAP) break;
        if (g.dead) continue;
        const big = g.value >= 5;
        const mid = g.value >= 2;
        const grow = Math.min(1, g.age / 0.22);
        const sc = (big ? 1.55 : mid ? 1.18 : 0.92) * (0.4 + 0.6 * grow) * (1 + Math.sin(t * 5 + g.phase) * 0.09);
        dummy.position.set(g.x, 0.36 + Math.sin(t * 4.2 + g.phase) * 0.1, g.z);
        dummy.rotation.set(0.18, t * 2.7 + g.phase, 0.12);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        gemMesh.setMatrixAt(n, dummy.matrix);
        if (big) color.setRGB(1.65, 1.15, 0.3);
        else if (mid) color.setRGB(0.72, 1.6, 0.48);
        else color.setRGB(0.36, 1.22, 1.08);
        if (g.magnet) color.multiplyScalar(1.15);
        gemMesh.setColorAt(n, color);
        n++;
      }
    }
    for (let i = n; i < GEM_CAP; i++) gemMesh.setMatrixAt(i, zero);
    gemMesh.count = Math.max(1, n);
    gemMesh.instanceMatrix.needsUpdate = true;
    if (gemMesh.instanceColor) gemMesh.instanceColor.needsUpdate = true;

    // ---- pickups ----
    let hn = 0;
    let mn = 0;
    let stn = 0;
    if (e) {
      for (const k of e.pickups) {
        if (k.dead) continue;
        const bob = 0.95 + Math.sin(k.age * 4 + 1.2) * 0.18;
        const grow = Math.min(1, k.age / 0.25);
        if (k.kind === "heal" && hn < 10) {
          dummy.position.set(k.x, bob, k.z);
          dummy.rotation.set(0, Math.sin(k.age * 2.2) * 0.5, 0);
          dummy.scale.set(0.86 * grow * (1 + Math.sin(t * 6) * 0.05), 0.86 * grow, 0.86);
          dummy.updateMatrix();
          heartMesh.setMatrixAt(hn++, dummy.matrix);
        } else if (k.kind === "magnet" && mn < 8) {
          dummy.position.set(k.x, bob, k.z);
          dummy.rotation.set(Math.PI / 2, k.age * 2.4, 0);
          dummy.scale.setScalar(0.95 * grow);
          dummy.updateMatrix();
          magnetMesh.setMatrixAt(mn++, dummy.matrix);
        } else if (k.kind === "star" && stn < 8) {
          dummy.position.set(k.x, bob, k.z);
          dummy.rotation.set(0, k.age * 2.8, 0);
          dummy.scale.setScalar(0.96 * grow * (1 + Math.sin(t * 8) * 0.07));
          dummy.updateMatrix();
          starMesh.setMatrixAt(stn++, dummy.matrix);
        }
      }
    }
    for (let i = hn; i < 10; i++) heartMesh.setMatrixAt(i, zero);
    for (let i = mn; i < 8; i++) magnetMesh.setMatrixAt(i, zero);
    for (let i = stn; i < 8; i++) starMesh.setMatrixAt(i, zero);
    heartMesh.count = Math.max(1, hn);
    magnetMesh.count = Math.max(1, mn);
    starMesh.count = Math.max(1, stn);
    heartMesh.instanceMatrix.needsUpdate = true;
    magnetMesh.instanceMatrix.needsUpdate = true;
    starMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <primitive object={gemMesh} />
      <primitive object={heartMesh} />
      <primitive object={magnetMesh} />
      <primitive object={starMesh} />
    </>
  );
}
