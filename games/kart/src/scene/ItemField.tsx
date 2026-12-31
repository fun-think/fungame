/** 可交互道具场：道具箱、金币、果冻陷阱与飞行道具（追踪飞弹 / 弹力飞盘 / 陨石）的实例化渲染。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { RaceEngine } from "../game/engine";
import { makeFrame, sampleFrame, trackPoint, type TrackRuntime } from "../game/spline";
import { getCoinTexture, getItemBoxTexture } from "./canvasTextures";

const MAX_HAZARDS = 14;
const MAX_HOMING = 4;
const MAX_BOUNCER = 4;
const MAX_METEOR = 2;

export function ItemField({ tr, engine }: { tr: TrackRuntime; engine: RaceEngine }) {
  const boxMesh = useRef<THREE.InstancedMesh>(null);
  const coinMesh = useRef<THREE.InstancedMesh>(null);
  const hazardMesh = useRef<THREE.InstancedMesh>(null);
  const homingRefs = useRef<(THREE.Group | null)[]>([]);
  const bouncerRefs = useRef<(THREE.Group | null)[]>([]);
  const meteorRefs = useRef<(THREE.Group | null)[]>([]);

  const boxTex = useMemo(() => getItemBoxTexture(), []);
  const coinTex = useMemo(() => getCoinTexture(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const fs = useMemo(() => makeFrame(), []);
  const v = useMemo(() => new THREE.Vector3(), []);

  const boxGeo = useMemo(() => new THREE.BoxGeometry(1.25, 1.25, 1.25), []);
  const coinGeo = useMemo(() => new THREE.PlaneGeometry(1.05, 1.05), []);
  const hazardGeo = useMemo(() => new THREE.SphereGeometry(1, 14, 10), []);
  useEffect(
    () => () => {
      boxGeo.dispose();
      coinGeo.dispose();
      hazardGeo.dispose();
    },
    [boxGeo, coinGeo, hazardGeo],
  );
  const hazardColors = useMemo(() => {
    const cols = ["#ff6fb5", "#b388ff", "#ff8a3d", "#35d6ff"];
    return cols;
  }, []);

  // 初始化陷阱实例颜色
  const hazardInit = useRef(false);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const L = tr.length;

    /* 道具箱 */
    const bm = boxMesh.current;
    if (bm) {
      for (let i = 0; i < tr.boxes.length; i++) {
        const b = tr.boxes[i];
        const active = engine.boxT[i] <= 0;
        if (active) {
          const bob = 1.45 + Math.sin(t * 2.6 + i * 0.9) * 0.18;
          trackPoint(tr, b.s, b.x, bob, v);
          dummy.position.copy(v);
          dummy.rotation.set(0.25 * Math.sin(t + i), t * 1.5 + i * 0.6, 0.2);
          const pop = 1 + Math.sin(t * 5 + i) * 0.04;
          dummy.scale.setScalar(1.0 * pop);
        } else {
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.0001);
          dummy.rotation.set(0, 0, 0);
        }
        dummy.updateMatrix();
        bm.setMatrixAt(i, dummy.matrix);
      }
      bm.instanceMatrix.needsUpdate = true;
    }

    /* 金币 */
    const cm = coinMesh.current;
    if (cm) {
      for (let i = 0; i < tr.coins.length; i++) {
        const c = tr.coins[i];
        if (engine.coinOn[i]) {
          trackPoint(tr, c.s, c.x, 1.15 + Math.sin(t * 3 + i * 0.7) * 0.14, v);
          dummy.position.copy(v);
          dummy.rotation.set(0, t * 3.2 + i * 0.5, 0);
          dummy.scale.setScalar(1.0);
        } else {
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.0001);
          dummy.rotation.set(0, 0, 0);
        }
        dummy.updateMatrix();
        cm.setMatrixAt(i, dummy.matrix);
      }
      cm.instanceMatrix.needsUpdate = true;
    }

    /* 果冻陷阱 */
    const hm = hazardMesh.current;
    if (hm) {
      if (!hazardInit.current) {
        hazardInit.current = true;
        const col = new THREE.Color();
        for (let i = 0; i < MAX_HAZARDS; i++) {
          col.set(hazardColors[i % hazardColors.length]);
          hm.setColorAt(i, col);
        }
        if (hm.instanceColor) hm.instanceColor.needsUpdate = true;
      }
      for (let i = 0; i < MAX_HAZARDS; i++) {
        const hz = engine.hazards[i];
        if (hz) {
          trackPoint(tr, hz.dist, hz.x, 0.16, v);
          dummy.position.copy(v);
          dummy.rotation.set(0, t * 1.5 + i, 0);
          const pulse = 1.05 + Math.sin(t * 7 + i * 1.3) * 0.08;
          dummy.scale.set(1.05 * pulse, 0.34, 1.05 * pulse);
        } else {
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.0001);
          dummy.rotation.set(0, 0, 0);
        }
        dummy.updateMatrix();
        hm.setMatrixAt(i, dummy.matrix);
      }
      hm.instanceMatrix.needsUpdate = true;
    }

    /* 飞行道具 */
    let hi = 0, bi = 0, mi = 0;
    for (let i = 0; i < homingRefs.current.length; i++) homingRefs.current[i]?.position.set(0, -999, 0);
    for (let i = 0; i < bouncerRefs.current.length; i++) bouncerRefs.current[i]?.position.set(0, -999, 0);
    for (let i = 0; i < meteorRefs.current.length; i++) meteorRefs.current[i]?.position.set(0, -999, 0);
    for (const p of engine.projectiles) {
      sampleFrame(tr, p.dist, fs);
      const yaw = Math.atan2(fs.tx, fs.tz);
      if (p.kind === "homing" && hi < MAX_HOMING) {
        const g = homingRefs.current[hi++];
        if (g) {
          trackPoint(tr, p.dist, p.x, 1.0 + Math.sin(p.age * 12) * 0.08, v);
          g.position.copy(v);
          g.rotation.set(0, yaw + Math.sin(p.age * 9) * 0.12, 0);
          g.visible = true;
        }
      } else if (p.kind === "bouncer" && bi < MAX_BOUNCER) {
        const g = bouncerRefs.current[bi++];
        if (g) {
          trackPoint(tr, p.dist, p.x, 0.95, v);
          g.position.copy(v);
          g.rotation.set(0, yaw, 0);
          g.rotateZ(p.age * 16);
          g.visible = true;
        }
      } else if (p.kind === "meteor" && mi < MAX_METEOR) {
        const g = meteorRefs.current[mi++];
        if (g) {
          trackPoint(tr, p.dist, p.x, 3.6 + Math.sin(p.age * 5) * 0.25, v);
          g.position.copy(v);
          g.rotation.set(p.age * 3, p.age * 4, p.age * 2);
          const s = 1 + Math.sin(p.age * 22) * 0.06;
          g.scale.setScalar(s);
          g.visible = true;
        }
      }
      void L;
    }
  });

  return (
    <group>
      <instancedMesh ref={boxMesh} args={[boxGeo, undefined, tr.boxes.length]} castShadow={false} frustumCulled={false}>
        <meshStandardMaterial
          map={boxTex}
          emissiveMap={boxTex}
          emissive="#ffffff"
          emissiveIntensity={0.55}
          roughness={0.25}
          metalness={0.15}
          transparent
          opacity={0.94}
        />
      </instancedMesh>
      <instancedMesh ref={coinMesh} args={[coinGeo, undefined, tr.coins.length]} frustumCulled={false}>
        <meshBasicMaterial map={coinTex} transparent alphaTest={0.35} side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={hazardMesh} args={[hazardGeo, undefined, MAX_HAZARDS]} frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" roughness={0.18} metalness={0.05} emissive="#ffffff" emissiveIntensity={0.18} transparent opacity={0.86} />
      </instancedMesh>

      {/* 追踪飞弹 */}
      {Array.from({ length: MAX_HOMING }).map((_, i) => (
        <group key={`h${i}`} ref={(el) => { homingRefs.current[i] = el; }} position={[0, -999, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.22, 0.26, 0.9, 12]} />
            <meshStandardMaterial color="#ff4757" roughness={0.35} metalness={0.3} emissive="#ff4757" emissiveIntensity={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.62]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.22, 0.42, 12]} />
            <meshStandardMaterial color="#fff5f0" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, -0.62]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.17, 0.55, 10]} />
            <meshBasicMaterial color="#ffd23f" toneMapped={false} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.28, 0, -0.34]} rotation={[0, 0, s * 0.5]}>
              <boxGeometry args={[0.36, 0.06, 0.34]} />
              <meshStandardMaterial color="#ffe27a" roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}

      {/* 弹力飞盘 */}
      {Array.from({ length: MAX_BOUNCER }).map((_, i) => (
        <group key={`b${i}`} ref={(el) => { bouncerRefs.current[i] = el; }} position={[0, -999, 0]}>
          <mesh>
            <torusGeometry args={[0.52, 0.14, 10, 22]} />
            <meshStandardMaterial color="#35d6ff" roughness={0.2} metalness={0.4} emissive="#35d6ff" emissiveIntensity={0.7} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.34, 0.34, 0.1, 18]} />
            <meshStandardMaterial color="#ffffff" roughness={0.2} emissive="#bfeaff" emissiveIntensity={0.6} />
          </mesh>
        </group>
      ))}

      {/* 陨石 */}
      {Array.from({ length: MAX_METEOR }).map((_, i) => (
        <group key={`m${i}`} ref={(el) => { meteorRefs.current[i] = el; }} position={[0, -999, 0]}>
          <mesh>
            <icosahedronGeometry args={[1.25, 1]} />
            <meshStandardMaterial color="#3a2a2a" roughness={0.85} emissive="#ff5a1f" emissiveIntensity={0.45} />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[1.65, 1]} />
            <meshBasicMaterial color="#ff7a2f" transparent opacity={0.38} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.5, 10, 8]} />
            <meshBasicMaterial color="#fff0b0" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default ItemField;
