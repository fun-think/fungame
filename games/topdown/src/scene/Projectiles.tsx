/** 弹道与预警：星能飞弹、敌方弹幕、首领 / 流星落点预警圈、坠落光束。全部走 InstancedMesh 池。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { getEngine } from "../game/session";

const BOLT_CAP = 64;
const ORB_CAP = 112;
const STRIKE_CAP = 64;
const STREAK_CAP = 40;

export function Projectiles() {
  const boltGeo = useMemo(() => {
    const g = new THREE.OctahedronGeometry(0.2, 0);
    g.scale(0.7, 0.7, 2.4);
    return g;
  }, []);
  const boltMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.85, 1.32, 0.36), toneMapped: false }), []);
  const boltMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(boltGeo, boltMat, BOLT_CAP);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
  }, [boltGeo, boltMat]);

  const orbGeo = useMemo(() => new THREE.IcosahedronGeometry(0.27, 1), []);
  const orbMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 0.3, 0.95), toneMapped: false }), []);
  const orbMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(orbGeo, orbMat, ORB_CAP);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return m;
  }, [orbGeo, orbMat]);

  // strike telegraphs
  const ringGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.935, 1.0, 56);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const discGeo = useMemo(() => {
    const g = new THREE.CircleGeometry(1.0, 44);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const streakGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.3, 0.06, 1, 6, 1, true);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  const warnMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }), []);
  const discMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.11, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }), []);
  const streakMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.58, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }), []);
  const streakMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(streakGeo, streakMat, STREAK_CAP);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < STREAK_CAP; i++) m.setColorAt(i, new THREE.Color(0, 0, 0));
    m.renderOrder = 3;
    return m;
  }, [streakGeo, streakMat]);
  const warnMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(ringGeo, warnMat, STRIKE_CAP);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < STRIKE_CAP; i++) m.setColorAt(i, new THREE.Color(0, 0, 0));
    m.renderOrder = 4;
    return m;
  }, [ringGeo, warnMat]);
  const discMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(discGeo, discMat, STRIKE_CAP);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < STRIKE_CAP; i++) m.setColorAt(i, new THREE.Color(0, 0, 0));
    m.renderOrder = 2;
    return m;
  }, [discGeo, discMat]);

  useEffect(
    () => () => {
      boltGeo.dispose();
      boltMat.dispose();
      boltMesh.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      orbMesh.dispose();
      ringGeo.dispose();
      discGeo.dispose();
      streakGeo.dispose();
      warnMat.dispose();
      discMat.dispose();
      streakMat.dispose();
      streakMesh.dispose();
      warnMesh.dispose();
      discMesh.dispose();
    },
    [boltGeo, boltMat, boltMesh, orbGeo, orbMat, orbMesh, ringGeo, discGeo, streakGeo, warnMat, discMat, streakMat, streakMesh, warnMesh, discMesh],
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const zero = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, -90, 0);
    o.scale.setScalar(0.0001);
    o.updateMatrix();
    return o.matrix.clone();
  }, []);
  const black = useMemo(() => new THREE.Color(0, 0, 0), []);

  useFrame((state) => {
    const e = getEngine();
    const t = state.clock.elapsedTime;

    // ---- player star bolts ----
    let n = 0;
    if (e) {
      for (const b of e.bolts) {
        if (n >= BOLT_CAP) break;
        if (b.dead) continue;
        dummy.position.set(b.x, 0.92, b.z);
        dummy.rotation.set(0, Math.atan2(b.vx, b.vz), 0);
        dummy.rotateZ(t * 15 + n);
        const s = 1 + Math.sin(t * 24 + n) * 0.12;
        dummy.scale.set(s, s, 1.05 + Math.sin(t * 18 + n) * 0.1);
        dummy.updateMatrix();
        boltMesh.setMatrixAt(n++, dummy.matrix);
      }
    }
    for (let i = n; i < BOLT_CAP; i++) boltMesh.setMatrixAt(i, zero);
    boltMesh.count = Math.max(1, n);
    boltMesh.instanceMatrix.needsUpdate = true;

    // ---- enemy orbs ----
    n = 0;
    if (e) {
      for (const o of e.orbs) {
        if (n >= ORB_CAP) break;
        if (o.dead) continue;
        const pulse = 1 + Math.sin(t * 14 + n * 1.7) * 0.16;
        dummy.position.set(o.x, 0.78 + Math.sin(t * 5 + n) * 0.08, o.z);
        dummy.rotation.set(t * 2.2 + n, t * 1.6, 0);
        dummy.scale.set(pulse, pulse, pulse);
        dummy.updateMatrix();
        orbMesh.setMatrixAt(n++, dummy.matrix);
      }
    }
    for (let i = n; i < ORB_CAP; i++) orbMesh.setMatrixAt(i, zero);
    orbMesh.count = Math.max(1, n);
    orbMesh.instanceMatrix.needsUpdate = true;

    // ---- strike telegraphs & falling meteors ----
    let sn = 0;
    let kn = 0;
    if (e) {
      for (const s of e.strikes) {
        const p = Math.min(1, s.t / s.delay);
        let r = 1.65;
        let g = 0.74;
        let b = 0.26;
        if (s.kind === "boss") {
          r = 2.1;
          g = 0.28;
          b = 0.58;
        } else if (s.kind === "pulse") {
          r = 0.3;
          g = 1.35;
          b = 1.55;
        }
        if (sn < STRIKE_CAP) {
          // inner filling disc
          dummy.position.set(s.x, 0.05, s.z);
          dummy.rotation.set(0, t * 0.4 + sn, 0);
          dummy.scale.set(s.radius * (0.25 + 0.75 * p), 1, s.radius * (0.25 + 0.75 * p));
          dummy.updateMatrix();
          discMesh.setMatrixAt(sn, dummy.matrix);
          color.setRGB(r * (0.35 + 0.4 * p), g * (0.35 + 0.4 * p), b * (0.35 + 0.4 * p));
          discMesh.setColorAt(sn, color);
          // warning ring contracting toward impact
          const ringScale = s.radius * (1.18 - 0.18 * p);
          dummy.position.set(s.x, 0.07, s.z);
          dummy.rotation.set(0, -t * 0.6 - sn, 0);
          dummy.scale.set(ringScale, 1, ringScale);
          dummy.updateMatrix();
          warnMesh.setMatrixAt(sn, dummy.matrix);
          const w = 0.62 + 0.42 * p + Math.sin(t * 22 + sn) * 0.1;
          color.setRGB(r * w, g * w, b * w);
          warnMesh.setColorAt(sn, color);
          sn++;
        }
        // falling streak in the last 42% of the telegraph (meteors / boss strikes)
        if (s.kind !== "pulse" && p > 0.56 && kn < STREAK_CAP) {
          const fallP = (p - 0.56) / 0.44;
          const height = Math.max(0.4, (1 - fallP) * (1 - fallP) * 14 + 0.4);
          const rr = s.kind === "boss" ? 1.35 : 1.0;
          dummy.position.set(s.x, height, s.z);
          dummy.rotation.set(0, t * 3 + kn, 0);
          dummy.scale.set(rr * (0.7 + 0.5 * fallP), 3.6 + fallP * 2.2, rr * (0.7 + 0.5 * fallP));
          dummy.updateMatrix();
          streakMesh.setMatrixAt(kn, dummy.matrix);
          color.setRGB(r * 1.1, g * 1.1, b * 1.1);
          streakMesh.setColorAt(kn, color);
          kn++;
        }
      }
    }
    for (let i = sn; i < STRIKE_CAP; i++) {
      discMesh.setMatrixAt(i, zero);
      discMesh.setColorAt(i, black);
      warnMesh.setMatrixAt(i, zero);
      warnMesh.setColorAt(i, black);
    }
    for (let i = kn; i < STREAK_CAP; i++) {
      streakMesh.setMatrixAt(i, zero);
      streakMesh.setColorAt(i, black);
    }
    discMesh.count = Math.max(1, sn);
    warnMesh.count = Math.max(1, sn);
    streakMesh.count = Math.max(1, kn);
    discMesh.instanceMatrix.needsUpdate = true;
    if (discMesh.instanceColor) discMesh.instanceColor.needsUpdate = true;
    warnMesh.instanceMatrix.needsUpdate = true;
    if (warnMesh.instanceColor) warnMesh.instanceColor.needsUpdate = true;
    streakMesh.instanceMatrix.needsUpdate = true;
    if (streakMesh.instanceColor) streakMesh.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <primitive object={boltMesh} />
      <primitive object={orbMesh} />
      <primitive object={discMesh} />
      <primitive object={warnMesh} />
      <primitive object={streakMesh} />
    </>
  );
}
