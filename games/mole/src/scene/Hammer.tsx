/** 大木槌：跟随瞄准的地洞漂浮，挥击时沿弧线砸向洞口；命中 / 星锤狂热 / 炸弹硬直都有对应的姿态与发光。 */
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { SWING_IMPACT, SWING_TOTAL, holeX, holeZ } from "../game/constants";
import { hover } from "../game/hover";
import { autoSwings, getEngine } from "../game/session";
import { MODELS } from "./assets";
import { BED_Y } from "./layout";

const REST_ANGLE = 0.46;
const STRIKE_ANGLE = 2.24;
const REST_YAW = -0.3;
const STRIKE_YAW = -0.08;
const GRIP = new THREE.Vector3(0.95, 0.74, 0.46);
const STAND_BY = { x: 2.05, y: BED_Y + 0.78, z: 3.55 };
const HIT_Y = BED_Y + 0.36;

const easeOutCubic = (k: number): number => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export function Hammer() {
  const { scene } = useGLTF(MODELS.hammer);
  const root = useRef<THREE.Group>(null);
  const pivot = useRef<THREE.Group>(null);
  const arc = useRef<THREE.Mesh>(null);
  const arcMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ffe9a6", transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
    [],
  );
  const auto = useRef({ slot: -1, t: 99, total: 0.26 });
  const smooth = useRef({ x: STAND_BY.x, y: STAND_BY.y, z: STAND_BY.z, init: false });

  const model = useMemo(() => {
    const c = scene.clone(true);
    const mats: THREE.MeshStandardMaterial[] = [];
    c.traverse((n) => {
      if (!(n instanceof THREE.Mesh)) return;
      n.castShadow = true;
      n.receiveShadow = true;
      const src = n.material as THREE.MeshStandardMaterial;
      const m = src.clone();
      m.metalness = Math.min(m.metalness ?? 0.2, 0.32);
      m.roughness = Math.max(m.roughness ?? 0.5, 0.4);
      if (m.map) {
        m.emissiveMap = m.map;
        m.emissive = new THREE.Color("#fff1d2");
        m.emissiveIntensity = 0.14;
      }
      n.material = m;
      mats.push(m);
    });
    return { root: c, mats };
  }, [scene]);

  useFrame((state, rawDt) => {
    const g = root.current;
    const p = pivot.current;
    if (!g || !p) return;
    const dt = Math.min(rawDt, 0.05);
    const e = getEngine();
    const t = state.clock.elapsedTime;
    const s = smooth.current;

    // 星锤狂热里的自动敲击（来自会话层的事件队列）
    while (autoSwings.length) {
      const ev = autoSwings.shift()!;
      auto.current = { slot: ev.slot, t: 0, total: 0.26 };
    }
    if (auto.current.t < auto.current.total) auto.current.t += dt;

    const frenzy = !!e && e.frenzyT > 0;
    const playing = !!e && e.status === "playing";

    // 目标点：挥击中锁在目标洞，否则跟随瞄准 / 待机位
    let tx: number;
    let ty: number;
    let tz: number;
    let swingP = 0;
    let swinging = false;
    let jamK = 0;

    const sw = e?.swing ?? null;
    if (sw) {
      swinging = true;
      tx = holeX(sw.slot);
      ty = HIT_Y;
      tz = holeZ(sw.slot);
      swingP = sw.t <= SWING_IMPACT ? easeOutCubic(Math.min(1, sw.t / SWING_IMPACT)) : 1 - easeInOut(Math.min(1, (sw.t - SWING_IMPACT) / (SWING_TOTAL - SWING_IMPACT)));
    } else if (auto.current.t < auto.current.total) {
      swinging = true;
      tx = holeX(auto.current.slot);
      ty = HIT_Y;
      tz = holeZ(auto.current.slot);
      const k = auto.current.t / auto.current.total;
      swingP = k < 0.4 ? easeOutCubic(k / 0.4) : 1 - easeInOut((k - 0.4) / 0.6);
    } else if (playing && hover.slot >= 0) {
      tx = holeX(hover.slot);
      ty = HIT_Y;
      tz = holeZ(hover.slot);
    } else {
      tx = STAND_BY.x + Math.sin(t * 1.3) * 0.05;
      ty = STAND_BY.y + Math.sin(t * 2.1) * 0.05;
      tz = STAND_BY.z;
    }
    if (e && e.jam > 0) jamK = Math.min(1, e.jam / 0.35);

    // 位置平滑（挥击时更快贴合目标）
    const rate = swinging ? 30 : 15;
    if (!s.init) {
      s.x = tx;
      s.y = ty;
      s.z = tz;
      s.init = true;
    } else {
      const k = 1 - Math.exp(-rate * dt);
      s.x += (tx - s.x) * k;
      s.y += (ty - s.y) * k;
      s.z += (tz - s.z) * k;
    }
    const bob = swinging ? 0 : Math.sin(t * 2.3) * 0.035;
    g.position.set(s.x, s.y + bob - jamK * 0.14, s.z);

    // 握柄在目标点右上方，锤头在枢轴 +Y 方向
    p.position.copy(GRIP);
    const angle = REST_ANGLE + (STRIKE_ANGLE - REST_ANGLE) * swingP;
    const yaw = REST_YAW + (STRIKE_YAW - REST_YAW) * swingP;
    const jamWobble = jamK > 0 ? Math.sin(t * 42) * 0.16 * jamK : 0;
    const cheer = frenzy ? Math.sin(t * 16) * 0.06 : 0;
    p.rotation.set(-0.1 - 0.16 * swingP, yaw, angle + jamWobble + cheer + (swinging ? 0 : Math.sin(t * 1.7) * 0.02));
    p.scale.setScalar(frenzy ? 1.06 : 1.0);

    // 锤身材质：普通暖白提亮；狂热金光脉动；硬直时发灰
    for (const m of model.mats) {
      if (frenzy) {
        m.emissive.set("#ffc93d");
        m.emissiveIntensity = 0.62 + 0.28 * Math.sin(t * 18);
      } else if (jamK > 0) {
        m.emissive.set("#8a8a8a");
        m.emissiveIntensity = 0.1;
      } else {
        m.emissive.set("#fff1d2");
        m.emissiveIntensity = 0.14;
      }
    }

    // 挥击弧光
    const arcM = arc.current;
    if (arcM) {
      const show = swinging && swingP > 0.05;
      arcM.visible = show;
      if (show) {
        arcM.position.set(tx, BED_Y + 0.26, tz);
        arcM.rotation.set(-Math.PI / 2, 0, -0.6 + swingP * 1.4);
        const sc = 0.8 + 0.35 * swingP;
        arcM.scale.set(sc, sc, sc);
        (arcM.material as THREE.MeshBasicMaterial).color.set(frenzy ? "#ffd257" : "#fff1c2");
        (arcM.material as THREE.MeshBasicMaterial).opacity = 0.55 * Math.sin(Math.min(1, swingP) * Math.PI);
      }
    }
  });

  return (
    <>
      <group ref={root} position={[STAND_BY.x, STAND_BY.y, STAND_BY.z]}>
        <group ref={pivot}>
          <primitive object={model.root} position={[0, -0.26, 0]} />
        </group>
      </group>
      <mesh ref={arc} rotation-x={-Math.PI / 2} visible={false} material={arcMat} renderOrder={6}>
        <ringGeometry args={[0.62, 1.02, 26, 1, 0, 1.55]} />
      </mesh>
    </>
  );
}
