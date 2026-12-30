/** 九宫格地洞：土堆 + 洞口 + 瞄准光环 + 地鼠（普通 / 金冠 / 炸弹 / 戴盔）+ 被敲飞的头盔。全部逐帧直接读引擎，不触发 React 重渲染。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { HIT_TIME, HOLES, RETREAT_TIME, RISE_TIME, holeX, holeZ } from "../game/constants";
import { hover } from "../game/hover";
import { getEngine, helmetFlies } from "../game/session";
import { useGameStore } from "../game/store";
import { MODELS, TintedModel } from "./assets";
import { BED_Y, DORMANT_Y, UP_Y } from "./layout";
import { tiled, useGameTextures } from "./materials";

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeOutBack = (k: number): number => {
  const c1 = 1.85;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};

interface SlotRefs {
  group: THREE.Group | null;
  mole: THREE.Group | null;
  golden: THREE.Group | null;
  bomb: THREE.Group | null;
  helmet: THREE.Group | null;
  ring: THREE.Mesh | null;
}

interface Flight {
  active: boolean;
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  wx: number;
  wz: number;
}

export function MoleViews() {
  const tex = useGameTextures();
  const refs = useRef<SlotRefs[]>(Array.from({ length: HOLES }, () => ({ group: null, mole: null, golden: null, bomb: null, helmet: null, ring: null })));
  const flightRefs = useRef<(THREE.Group | null)[]>(Array.from({ length: HOLES }, () => null));
  const flights = useRef<Flight[]>(
    Array.from({ length: HOLES }, () => ({ active: false, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0 })),
  );

  const geo = useMemo(() => {
    // 土堆剖面：外缘贴地 → 向上收拢到洞口边沿 → 略微内翻的土唇（从外到内，法线朝外）
    const profile = [
      new THREE.Vector2(0.66, 0.0),
      new THREE.Vector2(0.63, 0.05),
      new THREE.Vector2(0.57, 0.115),
      new THREE.Vector2(0.5, 0.165),
      new THREE.Vector2(0.44, 0.18),
      new THREE.Vector2(0.41, 0.152),
    ];
    const mound = new THREE.LatheGeometry(profile, 30);
    mound.computeVertexNormals();
    return {
      mound,
      holeDisc: new THREE.CircleGeometry(0.41, 28),
      holeWall: new THREE.CylinderGeometry(0.405, 0.37, 0.36, 24, 1, true),
      ring: new THREE.TorusGeometry(0.7, 0.036, 8, 44),
    };
  }, []);

  const mats = useMemo(
    () => ({
      mound: new THREE.MeshStandardMaterial({ map: tiled(tex.soil, 2, 1), color: "#f0d2b0", roughness: 0.95, side: THREE.DoubleSide }),
      hole: new THREE.MeshBasicMaterial({ color: "#170e08" }),
      wall: new THREE.MeshBasicMaterial({ color: "#2a1a0f", side: THREE.BackSide }),
      ring: new THREE.MeshBasicMaterial({ color: "#ffd257", transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }),
    }),
    [tex],
  );

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const e = getEngine();
    const t = state.clock.elapsedTime;
    const playing = useGameStore.getState().phase === "playing";

    while (helmetFlies.length) {
      const ev = helmetFlies.shift()!;
      const f = flights.current[ev.slot];
      if (!f) continue;
      f.active = true;
      f.t = 0;
      f.x = holeX(ev.slot);
      f.y = BED_Y + UP_Y + 0.6;
      f.z = holeZ(ev.slot) + 0.05;
      f.vx = ev.dir * 1.9;
      f.vy = 4.7;
      f.vz = -1.0;
      f.rx = -0.18;
      f.rz = 0;
      f.wx = 7.5;
      f.wz = ev.dir * 12;
    }

    for (let i = 0; i < HOLES; i++) {
      const r = refs.current[i];

      // 瞄准光环
      if (r.ring) {
        const on = !!e && playing && hover.slot === i;
        r.ring.visible = on;
        if (on) {
          const k = 1 + Math.sin(t * 7 + i) * 0.05;
          r.ring.scale.set(k, k, 1);
          (r.ring.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.28 * Math.sin(t * 7);
        }
      }

      // 飞出去的头盔
      const f = flights.current[i];
      const fg = flightRefs.current[i];
      if (fg) {
        if (f.active) {
          f.t += dt;
          f.vy -= 15 * dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.z += f.vz * dt;
          f.rx += f.wx * dt;
          f.rz += f.wz * dt;
          if (f.y < 0.2 && f.vy < 0) {
            f.y = 0.2;
            f.vy = -f.vy * 0.42;
            f.vx *= 0.6;
            f.vz *= 0.6;
            f.wx *= 0.5;
            f.wz *= 0.5;
            if (Math.abs(f.vy) < 1.4) f.active = false;
          }
          if (f.t > 1.5) f.active = false;
          fg.visible = true;
          fg.position.set(f.x, f.y, f.z);
          fg.rotation.set(f.rx, 0, f.rz);
        } else {
          fg.visible = false;
        }
      }

      // 地鼠
      const g = r.group;
      if (!g) continue;
      const m = e && e.status !== "over" ? e.bySlot[i] : null;
      if (!m || !e) {
        g.visible = false;
        continue;
      }
      g.visible = true;
      if (r.mole) r.mole.visible = m.kind === "mole" || m.kind === "helmet";
      if (r.golden) r.golden.visible = m.kind === "golden";
      if (r.bomb) r.bomb.visible = m.kind === "bomb";
      if (r.helmet) r.helmet.visible = m.kind === "helmet" && m.helmet;

      let dy = UP_Y;
      let sx = 1;
      let sy = 1;
      let sz = 1;
      let rz = 0;
      let rx = 0;
      let dx = 0;

      if (m.state === "rising") {
        const k = clamp01(m.t / RISE_TIME);
        dy = DORMANT_Y + (UP_Y - DORMANT_Y) * easeOutBack(k);
      } else if (m.state === "up") {
        dy = UP_Y + Math.sin(m.bob * 5.4) * 0.016;
        rz = Math.sin(m.bob * 4.1 + i * 1.3) * 0.05;
        if (m.kind === "golden") dy += Math.abs(Math.sin(m.bob * 6.2)) * 0.05;
        if (m.kind === "bomb") {
          rz = Math.sin(m.bob * 17) * 0.055;
          const p = 1 + Math.sin(m.bob * 17) * 0.03;
          sx = p;
          sz = p;
        }
        if (m.kind === "helmet" && !m.helmet && m.t < 0.42) {
          const w = 1 - m.t / 0.42;
          rz += Math.sin(m.t * 46) * 0.3 * w;
          sy = 1 - 0.12 * w;
        }
      } else if (m.state === "retreat") {
        const k = clamp01(m.t / RETREAT_TIME);
        dy = UP_Y + (DORMANT_Y - UP_Y) * k * k;
      } else if (m.state === "hit") {
        const k = clamp01(m.t / HIT_TIME);
        dy = UP_Y + (DORMANT_Y - UP_Y) * Math.pow(Math.min(1, k / 0.72), 1.6);
        const sq = Math.max(0, 1 - m.t / 0.15);
        sx = 1 + 0.3 * sq;
        sy = 1 - 0.32 * sq;
        sz = 1 + 0.3 * sq;
        rz = m.hitDir * 0.55 * k;
        dx = m.hitDir * 0.22 * k;
        rx = 0.25 * k;
      }
      g.position.set(dx, dy, 0);
      g.rotation.set(rx, 0, rz);
      g.scale.set(sx, sy, sz);
    }
  });

  return (
    <group>
      {Array.from({ length: HOLES }, (_, i) => {
        const r = refs.current[i];
        return (
          <group key={i} position={[holeX(i), BED_Y, holeZ(i)]}>
            {/* 土堆 */}
            <mesh geometry={geo.mound} material={mats.mound} castShadow receiveShadow />
            {/* 洞口 + 内壁 */}
            <mesh geometry={geo.holeDisc} material={mats.hole} rotation-x={-Math.PI / 2} position={[0, 0.142, 0]} />
            <mesh geometry={geo.holeWall} material={mats.wall} position={[0, -0.038, 0]} />
            {/* 瞄准光环 */}
            <mesh
              ref={(el) => {
                r.ring = el;
              }}
              geometry={geo.ring}
              material={mats.ring}
              rotation-x={Math.PI / 2}
              position={[0, 0.2, 0]}
              visible={false}
              renderOrder={5}
            />
            {/* 地鼠本体（被洞口裁切面切成“只露出洞口以上”） */}
            <group
              ref={(el) => {
                r.group = el;
              }}
              visible={false}
            >
              <group
                ref={(el) => {
                  r.mole = el;
                }}
                visible={false}
              >
                <TintedModel path={MODELS.mole} clip emissive={0.14} emissiveColor="#fff0d8" />
              </group>
              <group
                ref={(el) => {
                  r.golden = el;
                }}
                visible={false}
              >
                <TintedModel path={MODELS.golden} clip emissive={0.3} emissiveColor="#ffe08a" metalness={0.35} roughness={0.42} />
              </group>
              <group
                ref={(el) => {
                  r.bomb = el;
                }}
                visible={false}
              >
                <TintedModel path={MODELS.bomb} clip emissive={0.16} emissiveColor="#ffd7c2" metalness={0.25} roughness={0.32} />
                <pointLight position={[0, 0.55, 0.35]} intensity={2.2} distance={2.6} decay={2} color="#ff7a2a" />
              </group>
              <group
                ref={(el) => {
                  r.helmet = el;
                }}
                position={[0, 0.66, 0.03]}
                rotation={[-0.3, 0, 0]}
                visible={false}
              >
                <TintedModel path={MODELS.helmet} clip emissive={0.16} emissiveColor="#dfe8ff" metalness={0.6} roughness={0.42} />
              </group>
            </group>
          </group>
        );
      })}

      {/* 被敲飞的铁盔（每洞一个） */}
      {Array.from({ length: HOLES }, (_, i) => (
        <group
          key={`f${i}`}
          ref={(el) => {
            flightRefs.current[i] = el;
          }}
          visible={false}
        >
          <group position={[0, -0.2, 0]}>
            <TintedModel path={MODELS.helmet} emissive={0.16} emissiveColor="#dfe8ff" metalness={0.6} roughness={0.42} />
          </group>
        </group>
      ))}
    </group>
  );
}
