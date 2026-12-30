/** 音符渲染池：点击宝石 / 长按光束与尾帽 / 滑动菱形链 / 星拍金星，全部 InstancedMesh 逐帧直读引擎。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { HIGHWAY_Y, HIGHWAY_Z0, LANE_COLORS, RECEPTOR_Z, SPEED } from "../game/constants";
import { getEngine, getSongTime } from "../game/session";
import { useGameStore } from "../game/store";
import { makeStarGeometry } from "./canvasTextures";
import { LANE_X, NOTE_Y } from "./layout";

const GEM_Y = HIGHWAY_Y + NOTE_Y;
const CAP = { gem: 128, diamond: 72, beam: 128, star: 8 } as const;

export function Notes() {
  const gemRef = useRef<THREE.InstancedMesh>(null);
  const diaRef = useRef<THREE.InstancedMesh>(null);
  const beamRef = useRef<THREE.InstancedMesh>(null);
  const starRef = useRef<THREE.InstancedMesh>(null);

  const geo = useMemo(
    () => ({
      gem: new RoundedBoxGeometry(0.84, 0.24, 0.5, 2, 0.09),
      diamond: new THREE.OctahedronGeometry(0.3, 0),
      beam: new THREE.BoxGeometry(1, 1, 1),
      star: makeStarGeometry(0.5, 0.23, 0.1),
      cap: new RoundedBoxGeometry(0.66, 0.18, 0.4, 2, 0.07),
    }),
    [],
  );
  const mats = useMemo(
    () => ({
      gem: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      diamond: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      beam: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      star: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    }),
    [],
  );
  const base = useMemo(() => LANE_COLORS.map((c) => new THREE.Color(c)), []);
  const gold = useMemo(() => new THREE.Color("#ffd24a"), []);
  const tmp = useMemo(() => new THREE.Color(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const cur = useRef({ gem: 0, cap: 0, dia: 0, beam: 0, star: 0 });

  useFrame((state) => {
    const gem = gemRef.current;
    const dia = diaRef.current;
    const beam = beamRef.current;
    const star = starRef.current;
    if (!gem || !dia || !beam || !star) return;
    const c = cur.current;
    c.gem = c.dia = c.beam = c.star = 0;

    const e = getEngine();
    const phase = useGameStore.getState().phase;
    const visible = !!e && phase !== "menu" && phase !== "countdown" && phase !== "over";
    if (!visible || !e) {
      gem.count = 0;
      dia.count = 0;
      beam.count = 0;
      star.count = 0;
      return;
    }
    const t = getSongTime();
    const speed = SPEED[e.chart.difficulty];
    const approach = (RECEPTOR_Z - HIGHWAY_Z0) / speed;
    const clock = state.clock.elapsedTime;
    const zAt = (time: number) => RECEPTOR_Z - (time - t) * speed;

    const setBeam = (x: number, y: number, z0: number, z1: number, color: THREE.Color, width = 0.4, thick = 0.07) => {
      if (c.beam >= CAP.beam) return;
      dummy.position.set(x, y, (z0 + z1) / 2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(width, thick, Math.abs(z1 - z0));
      dummy.updateMatrix();
      beam.setMatrixAt(c.beam, dummy.matrix);
      beam.setColorAt(c.beam, color);
      c.beam++;
    };
    const setBox = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: THREE.Color) => {
      if (c.gem >= CAP.gem) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      gem.setMatrixAt(c.gem, dummy.matrix);
      gem.setColorAt(c.gem, color);
      c.gem++;
    };

    for (const n of e.notes) {
      if (n.status === "done") continue;
      if (n.t - t > approach + 0.08) break;
      if (n.end + 0.4 < t) continue;
      const x = LANE_X[n.lane];
      const col = base[n.lane];

      if (n.type === "tap") {
        const z = zAt(n.t);
        if (z < HIGHWAY_Z0 - 0.4 || z > RECEPTOR_Z + 1.6) continue;
        const pulse = 1 + 0.05 * Math.sin(clock * 9 + n.id * 1.7);
        tmp.copy(col).multiplyScalar(2.2);
        setBox(x, GEM_Y + 0.02 * Math.sin(clock * 5 + n.id), z, pulse, 1, 1, tmp);
      } else if (n.type === "hold") {
        const zh = zAt(n.t);
        const zt = zAt(n.end);
        const active = n.status === "active";
        if (zt > RECEPTOR_Z + 0.9) continue;
        const bodyEnd = Math.min(RECEPTOR_Z, zt);
        const bodyStart = active ? RECEPTOR_Z : zh;
        if (bodyEnd < RECEPTOR_Z - 0.02 && bodyStart > bodyEnd + 0.02 && bodyStart < RECEPTOR_Z + 1.6) {
          const w = 0.38 + 0.05 * Math.sin(clock * 12 + n.id);
          tmp.copy(col).multiplyScalar(active ? 2.4 : 1.25);
          setBeam(x, HIGHWAY_Y + 0.15, bodyEnd, bodyStart, tmp, w, 0.06);
        }
        // 尾帽
        if (zt < RECEPTOR_Z + 0.5 && zt > HIGHWAY_Z0 - 0.4) {
          const s = active ? 1.12 + 0.08 * Math.sin(clock * 14) : 0.86;
          tmp.copy(col).lerp(new THREE.Color("#ffffff"), 0.35).multiplyScalar(2.1);
          if (c.gem < CAP.gem) {
            dummy.position.set(x, GEM_Y, Math.min(zt, RECEPTOR_Z + 0.4));
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(s, s, s);
            dummy.updateMatrix();
            gem.setMatrixAt(c.gem, dummy.matrix);
            gem.setColorAt(c.gem, tmp);
            c.gem++;
          }
        }
        // 未判定的头
        if (!active && zh < RECEPTOR_Z + 1.0 && zh > HIGHWAY_Z0 - 0.4) {
          const pulse = 1 + 0.05 * Math.sin(clock * 9 + n.id);
          tmp.copy(col).multiplyScalar(2.3);
          setBox(x, GEM_Y, zh, pulse, 1, 1, tmp);
        }
      } else if (n.type === "slide") {
        const first = n.status === "active" ? Math.max(0, n.nextAnchor - 1) : 0;
        type Pt = { x: number; y: number; z: number };
        let prev: Pt | null = null;
        for (let i = first; i < n.anchors.length; i++) {
          const a = n.anchors[i];
          const z = zAt(a.abs);
          const pt: Pt = { x: LANE_X[a.lane], y: GEM_Y + 0.08, z };
          if (prev && z < RECEPTOR_Z + 1.6) {
            const dx = pt.x - prev.x;
            const dz = Math.min(pt.z, RECEPTOR_Z) - Math.min(prev.z, RECEPTOR_Z);
            const len = Math.hypot(dx, dz);
            if (len > 0.05 && c.beam < CAP.beam) {
              const yaw = Math.atan2(dx, dz);
              dummy.position.set((pt.x + prev.x) / 2, HIGHWAY_Y + 0.15, (Math.min(pt.z, RECEPTOR_Z) + Math.min(prev.z, RECEPTOR_Z)) / 2);
              dummy.rotation.set(0, yaw, 0);
              dummy.scale.set(0.16 + 0.03 * Math.sin(clock * 11 + n.id + i), 0.05, len);
              dummy.updateMatrix();
              beam.setMatrixAt(c.beam, dummy.matrix);
              tmp.copy(base[a.lane]).multiplyScalar(1.7);
              beam.setColorAt(c.beam, tmp);
              c.beam++;
            }
          }
          if (a.judged) {
            prev = pt;
            continue;
          }
          if (z < HIGHWAY_Z0 - 0.4 || z > RECEPTOR_Z + 1.4) {
            prev = pt;
            continue;
          }
          if (c.dia < CAP.diamond) {
            const isNext = n.status === "active" && i === n.nextAnchor;
            const s = (i === 0 ? 0.98 : 0.82) * (1 + 0.06 * Math.sin(clock * 10 + n.id + i) + (isNext ? 0.14 : 0));
            dummy.position.set(pt.x, pt.y, pt.z);
            dummy.rotation.set(0, clock * 0.9 + i * 0.6, Math.PI / 4);
            dummy.scale.set(s, s, s * 0.85);
            dummy.updateMatrix();
            dia.setMatrixAt(c.dia, dummy.matrix);
            tmp.copy(base[a.lane]).multiplyScalar(isNext ? 2.9 : 2.25);
            dia.setColorAt(c.dia, tmp);
            c.dia++;
          }
          prev = pt;
        }
      } else if (n.type === "star") {
        const z = zAt(n.t);
        if (z < HIGHWAY_Z0 - 0.6 || z > RECEPTOR_Z + 1.6) continue;
        if (c.star < CAP.star) {
          const s = 0.95 + 0.08 * Math.sin(clock * 6.5 + n.id);
          dummy.position.set(0, HIGHWAY_Y + 0.72 + 0.08 * Math.sin(clock * 4 + n.id), z);
          dummy.rotation.set(0, clock * 2.4, Math.sin(clock * 3) * 0.18);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          star.setMatrixAt(c.star, dummy.matrix);
          tmp.copy(gold).multiplyScalar(2.5);
          star.setColorAt(c.star, tmp);
          c.star++;
        }
      }
    }

    gem.count = c.gem;
    dia.count = c.dia;
    beam.count = c.beam;
    star.count = c.star;
    gem.instanceMatrix.needsUpdate = true;
    dia.instanceMatrix.needsUpdate = true;
    beam.instanceMatrix.needsUpdate = true;
    star.instanceMatrix.needsUpdate = true;
    if (gem.instanceColor) gem.instanceColor.needsUpdate = true;
    if (dia.instanceColor) dia.instanceColor.needsUpdate = true;
    if (beam.instanceColor) beam.instanceColor.needsUpdate = true;
    if (star.instanceColor) star.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={gemRef} args={[geo.gem, mats.gem, CAP.gem]} frustumCulled={false} renderOrder={4} />
      <instancedMesh ref={diaRef} args={[geo.diamond, mats.diamond, CAP.diamond]} frustumCulled={false} renderOrder={4} />
      <instancedMesh ref={beamRef} args={[geo.beam, mats.beam, CAP.beam]} frustumCulled={false} renderOrder={3} />
      <instancedMesh ref={starRef} args={[geo.star, mats.star, CAP.star]} frustumCulled={false} renderOrder={5} />
    </group>
  );
}
