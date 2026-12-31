/** 单辆卡丁车的世界定位与动画：漂移滑移、特技旋转、转圈受击、滑翔翼、反重力悬浮、轮毂转动、火花与尾焰。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { RacerState } from "../game/physics";
import type { CharacterDef } from "../game/types";
import { getLiveEngine } from "../game/session";
import { makeFrame, sampleFrame, trackPoint, type TrackRuntime } from "../game/spline";
import { KART_BODY_MATERIAL, WHEEL_MATERIAL, getKartGeos } from "./kartGeometry";

const CYAN_GLOW = new THREE.MeshBasicMaterial({ color: "#35e6ff", transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
const STAR_GLOW = new THREE.MeshBasicMaterial({ color: "#ffe27a", transparent: true, opacity: 0.8, toneMapped: false, side: THREE.DoubleSide });
const FLAME_BOOST = new THREE.MeshBasicMaterial({ color: "#ffb02e", toneMapped: false });
const FLAME_STAR = new THREE.MeshBasicMaterial({ color: "#fff3a0", toneMapped: false });

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

const WHEEL_POS: [number, number, number][] = [
  [-0.78, 0.36, 0.74],
  [0.78, 0.36, 0.74],
  [-0.8, 0.38, -0.76],
  [0.8, 0.38, -0.76],
];

export function KartModel({ racer, tr, char }: { racer: RacerState; tr: TrackRuntime; char: CharacterDef }) {
  const geos = useMemo(() => getKartGeos(char), [char]);
  const outer = useRef<THREE.Group>(null);
  const visual = useRef<THREE.Group>(null);
  const wheelPivots = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const wheelMeshes = useRef<(THREE.Mesh | null)[]>([null, null, null, null]);
  const gliderRef = useRef<THREE.Mesh>(null);
  const antiGlowRef = useRef<THREE.Mesh>(null);
  const starGlowRef = useRef<THREE.Mesh>(null);
  const sparkL = useRef<THREE.Mesh>(null);
  const sparkR = useRef<THREE.Mesh>(null);
  const flameL = useRef<THREE.Mesh>(null);
  const flameR = useRef<THREE.Mesh>(null);

  const sparkMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#7dd3fc", toneMapped: false }),
    [],
  );
  const fs = useMemo(() => makeFrame(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const occ = useMemo(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3() }), []);
  const anim = useRef({ wheel: 0, slip: 0, pitch: 0, roll: 0, glider: 0, spin: 0, steer: 0 });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = outer.current;
    const v = visual.current;
    if (!g || !v) return;
    const r = racer;
    const time = state.clock.elapsedTime;
    const hover = r.antiBlend * 0.24 + (r.antiBlend > 0.02 ? Math.sin(time * 4.2 + r.idx * 1.3) * 0.035 : 0);
    sampleFrame(tr, r.dist, fs);
    trackPoint(tr, r.dist, r.x, r.yOff + hover, tmp);
    g.position.copy(tmp);
    g.rotation.order = "YXZ";
    g.rotation.y = Math.atan2(fs.tx, fs.tz);

    // 非玩家车辆若恰好挡在镜头与玩家之间则暂时隐藏，避免遮挡视野
    if (!r.isPlayer) {
      const e = getLiveEngine();
      const pl = e?.racers[0];
      let show = true;
      if (pl) {
        const cam = state.camera.position;
        trackPoint(tr, pl.dist, pl.x, 1.15 + pl.yOff + pl.antiBlend * 0.24, occ.p);
        occ.v.subVectors(occ.p, cam);
        const vv = occ.v.lengthSq();
        if (vv > 1) {
          occ.w.set(g.position.x - cam.x, g.position.y + 0.95 - cam.y, g.position.z - cam.z);
          const t = occ.w.dot(occ.v) / vv;
          if (t > 0.04 && t < 0.93) {
            const perp = occ.w.addScaledVector(occ.v, -t).length();
            if (perp < 2.3) show = false;
          }
        }
      }
      g.visible = show;
      if (!show) return;
    } else {
      g.visible = true;
    }

    // 俯仰与侧倾
    const targetPitch =
      -Math.atan(fs.slope) +
      (r.airborne ? -THREE.MathUtils.clamp(r.vy * 0.028, -0.22, 0.22) : 0) -
      (r.boostTime > 0 ? 0.025 : 0);
    const driftLean = r.drifting ? r.driftDir * 0.06 : 0;
    const targetRoll = -Math.atan(fs.bank) - r.steer * 0.055 + driftLean;
    anim.current.pitch = damp(anim.current.pitch, targetPitch, 9, dt);
    anim.current.roll = damp(anim.current.roll, targetRoll, 9, dt);
    anim.current.steer = damp(anim.current.steer, r.steer, 14, dt);
    g.rotation.x = anim.current.pitch;
    g.rotation.z = anim.current.roll;

    // 滑移 / 特技 / 受击旋转
    const targetSlip = r.drifting && !r.airborne ? -r.driftDir * 0.34 : -r.steer * 0.08;
    anim.current.slip = damp(anim.current.slip, targetSlip, 10, dt);
    const tp = r.trickT > 0 ? 1 - r.trickT / 0.55 : 0;
    const trickAngle = tp > 0 ? (1 - Math.pow(1 - tp, 2.2)) * Math.PI * 2 * r.trickDir : 0;
    if (r.spinTime > 0) anim.current.spin += dt * 12;
    else anim.current.spin = damp(anim.current.spin, 0, 14, dt);
    v.rotation.y = anim.current.slip + trickAngle + anim.current.spin;

    // 漂移蹦跳
    const hop = r.hopT > 0 ? Math.sin((1 - r.hopT / 0.22) * Math.PI) * 0.26 : 0;
    const landSquash = r.airborne ? 0 : 0;
    v.position.y = hop + landSquash;
    // 受击时轻微压扁
    const squash = r.spinTime > 0 ? 0.06 : 0;
    v.scale.set(1 + squash, 1 - squash, 1 + squash);
    if (r.shockTime > 0) v.scale.multiplyScalar(0.78);

    // 车轮
    anim.current.wheel += (r.speed / 0.36) * dt * (r.drifting ? 1.3 : 1);
    for (let i = 0; i < 4; i++) {
      const pivot = wheelPivots.current[i];
      const mesh = wheelMeshes.current[i];
      if (!pivot || !mesh) continue;
      const left = WHEEL_POS[i][0] < 0;
      const front = WHEEL_POS[i][2] > 0;
      const ab = r.antiBlend;
      pivot.position.set(
        WHEEL_POS[i][0] * (1 - ab * 0.16),
        WHEEL_POS[i][1] + ab * 0.42 + (r.airborne ? 0.05 : 0),
        WHEEL_POS[i][2],
      );
      pivot.rotation.y = front ? -anim.current.steer * 0.42 - (r.drifting ? r.driftDir * 0.18 : 0) : 0;
      pivot.rotation.z = (left ? 1 : -1) * ab * 1.22;
      mesh.rotation.x = anim.current.wheel;
    }

    // 滑翔翼
    const wantGlider = r.airborne && (r.glider || (r.gliderPending && r.airTime > 0.2));
    anim.current.glider = damp(anim.current.glider, wantGlider ? 1 : 0, wantGlider ? 14 : 9, dt);
    if (gliderRef.current) {
      const s = Math.max(0.001, anim.current.glider);
      gliderRef.current.visible = anim.current.glider > 0.02;
      gliderRef.current.scale.set(s, 0.7 + s * 0.3, s);
      gliderRef.current.position.y = (1 - s) * 0.5;
      gliderRef.current.rotation.z = -anim.current.steer * 0.16;
    }

    // 反重力 / 无敌光环
    if (antiGlowRef.current) {
      antiGlowRef.current.visible = r.antiBlend > 0.04;
      const s = 0.7 + r.antiBlend * 0.35 + Math.sin(time * 6 + r.idx) * 0.04;
      antiGlowRef.current.scale.set(s, s, 1);
    }
    if (starGlowRef.current) {
      starGlowRef.current.visible = r.starTime > 0;
      if (r.starTime > 0) {
        const s = 0.8 + Math.sin(time * 10 + r.idx) * 0.12;
        starGlowRef.current.scale.set(s, s, 1);
        (starGlowRef.current.material as THREE.MeshBasicMaterial).color.setHSL((time * 1.6 + r.idx * 0.2) % 1, 0.95, 0.68);
      }
    }

    // 漂移火花
    const showSpark = r.drifting && r.spinTime <= 0 && !r.airborne && r.driftCharge > 0.04;
    if (sparkL.current && sparkR.current) {
      sparkL.current.visible = showSpark;
      sparkR.current.visible = showSpark;
      if (showSpark) {
        const tier = r.driftTier;
        const col = tier >= 3 ? "#c084fc" : tier === 2 ? "#fb923c" : tier === 1 ? "#38bdf8" : "#e0f2fe";
        sparkMat.color.set(col);
        const base = 0.14 + tier * 0.055 + Math.min(0.08, r.driftCharge * 0.04);
        const fl = 0.8 + 0.35 * Math.sin(time * 42 + r.idx * 2.1);
        const fr = 0.8 + 0.35 * Math.sin(time * 47 + r.idx * 1.3 + 1.7);
        sparkL.current.scale.setScalar(base * fl);
        sparkR.current.scale.setScalar(base * fr);
        sparkL.current.position.set(-0.76, 0.16 + Math.sin(time * 37) * 0.05, -0.95 - Math.sin(time * 31) * 0.12);
        sparkR.current.position.set(0.76, 0.16 + Math.cos(time * 35) * 0.05, -0.95 - Math.cos(time * 29) * 0.12);
      }
    }

    // 尾焰
    const boosting = r.boostTime > 0 && r.spinTime <= 0;
    const flameScale = 0.75 + 0.45 * Math.sin(time * 46 + r.idx) + (r.starTime > 0 ? 0.35 : 0);
    const fm = r.starTime > 0 ? FLAME_STAR : FLAME_BOOST;
    for (const [ref, x] of [[flameL, -0.3], [flameR, 0.3]] as const) {
      const m = ref.current;
      if (!m) continue;
      m.visible = boosting;
      if (boosting) {
        m.material = fm;
        m.scale.set(0.85, 0.85 + flameScale * 1.3, 0.85);
      }
      m.position.x = x;
    }
  });

  return (
    <group ref={outer}>
      <group ref={visual}>
        {/* 合并后的车身 + 驾驶员 */}
        <mesh geometry={geos.chassis} material={KART_BODY_MATERIAL} castShadow receiveShadow />
        {/* 四轮 */}
        {WHEEL_POS.map((p, i) => (
          <group
            key={i}
            ref={(el) => {
              wheelPivots.current[i] = el;
            }}
            position={p}
          >
            <mesh
              ref={(el) => {
                wheelMeshes.current[i] = el;
              }}
              geometry={geos.wheel}
              material={WHEEL_MATERIAL}
              castShadow
            />
          </group>
        ))}
        {/* 滑翔翼 */}
        <mesh ref={gliderRef} geometry={geos.glider} material={KART_BODY_MATERIAL} visible={false} castShadow />
        {/* 反重力光环 */}
        <mesh ref={antiGlowRef} material={CYAN_GLOW} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]} visible={false}>
          <ringGeometry args={[0.9, 1.28, 36]} />
        </mesh>
        {/* 无敌星光环 */}
        <mesh ref={starGlowRef} material={STAR_GLOW} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]} visible={false}>
          <ringGeometry args={[0.95, 1.4, 36]} />
        </mesh>
        {/* 漂移火花 */}
        <mesh ref={sparkL} material={sparkMat} visible={false}>
          <octahedronGeometry args={[1, 0]} />
        </mesh>
        <mesh ref={sparkR} material={sparkMat} visible={false}>
          <octahedronGeometry args={[1, 0]} />
        </mesh>
        {/* 尾焰 */}
        <mesh ref={flameL} material={FLAME_BOOST} rotation={[-Math.PI / 2, 0, 0]} position={[-0.3, 0.58, -1.42]} visible={false}>
          <coneGeometry args={[0.14, 0.8, 10]} />
        </mesh>
        <mesh ref={flameR} material={FLAME_BOOST} rotation={[-Math.PI / 2, 0, 0]} position={[0.3, 0.58, -1.42]} visible={false}>
          <coneGeometry args={[0.14, 0.8, 10]} />
        </mesh>
      </group>
    </group>
  );
}

export default KartModel;
