/** 主角：乘冲浪板的企鹅（ComfyUI Trellis2 GLB）+ 弹簧挤压拉伸 / 侧倾 / 起跳俯仰 / 受击闪烁 / 撞击翻滚。 */
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MAX_SPEED, MIN_SPEED } from "../game/constants";
import { engine } from "../game/engine";
import { MODELS } from "./assets";
import { createFrame, frameAt, framePoint, frameQuaternion } from "./trackFrame";

const BASE_SCALE = 1.24;

function useHeroScene(): THREE.Group {
  const { scene } = useGLTF(MODELS.hero);
  return useMemo(() => {
    const clone = scene.clone(true);
    const seen = new Set<THREE.Material>();
    clone.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of mats) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          std.roughness = Math.max(std.roughness ?? 0.5, 0.44);
          std.metalness = Math.min(std.metalness ?? 0, 0.06);
          if (std.map) {
            std.emissiveMap = std.map;
            std.emissive = new THREE.Color("#ffffff");
            std.emissiveIntensity = 0.14;
          }
          std.needsUpdate = true;
        }
      }
    });
    return clone;
  }, [scene]);
}

export function Player() {
  const hero = useHeroScene();
  const rootRef = useRef<THREE.Group>(null);
  const floorRef = useRef<THREE.Group>(null);
  const tiltRef = useRef<THREE.Group>(null);
  const modelRef = useRef<THREE.Group>(null);
  const squashRef = useRef<THREE.Group>(null);
  const blobRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const spring = useRef({ s: 0, v: 0 });
  const crashSpin = useRef(0);
  const lastStatus = useRef(engine.status);
  const scratch = useMemo(
    () => ({ f: createFrame(), pos: new THREE.Vector3(), quat: new THREE.Quaternion() }),
    [],
  );

  useEffect(
    () =>
      engine.subscribe((ev) => {
        if (ev.type === "jump") spring.current.v += 2.6;
        else if (ev.type === "land") spring.current.v -= 1.4 + Math.min(ev.impact, 10) * 0.16;
        else if (ev.type === "hit") spring.current.v -= 1.2;
        else if (ev.type === "lane") spring.current.v += ev.dir * 0.35;
      }),
    [],
  );

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const root = rootRef.current;
    const floor = floorRef.current;
    const tilt = tiltRef.current;
    const model = modelRef.current;
    const squash = squashRef.current;
    const blob = blobRef.current;
    const ring = ringRef.current;
    if (!root || !tilt || !model || !squash) return;

    const p = engine.player;
    const st = engine.status;
    const playing = st === "playing";
    const speedT = THREE.MathUtils.clamp((engine.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0, 1);

    // 弯道滑道帧：玩家根节点与贴地阴影 / 光环锚点跟随滑道
    const { f, pos, quat } = scratch;
    frameAt(engine.travel, f);
    framePoint(f, p.x, p.y + 0.015, pos);
    frameQuaternion(f, quat);
    root.position.copy(pos);
    root.quaternion.copy(quat);
    if (floor) {
      framePoint(f, 0, 0, pos);
      floor.position.copy(pos);
      floor.quaternion.copy(quat);
    }

    // 弹簧挤压拉伸（体积守恒）
    const sp = spring.current;
    const k = 190;
    const c = 15;
    sp.v += (-k * sp.s - c * sp.v) * delta;
    sp.s += sp.v * delta;
    sp.s = THREE.MathUtils.clamp(sp.s, -0.32, 0.34);
    const sy = 1 + sp.s;
    const sxz = 1 / Math.sqrt(Math.max(0.5, sy));
    squash.scale.set(BASE_SCALE * sxz, BASE_SCALE * sy, BASE_SCALE * sxz);

    // 侧倾 + 俯仰（局部坐标）
    const menu = engine.status === "menu";
    const idleBob = menu ? Math.sin(engine.time * 1.9 + 0.6) * 0.045 : (playing ? Math.sin(engine.time * 7.5 + p.x * 1.4) * 0.018 : 0);
    tilt.position.y = idleBob;
    tilt.rotation.z = -p.lean * 1.15 + (playing ? Math.sin(engine.time * 2.3) * 0.025 : 0);
    tilt.rotation.y = p.lean * 0.42;
    const vy = p.grounded ? 0 : p.vy;
    const targetPitch = THREE.MathUtils.clamp(vy * 0.038, -0.34, 0.4) + (playing && p.grounded ? 0.04 + speedT * 0.05 : 0);
    tilt.rotation.x += (targetPitch - tilt.rotation.x) * (1 - Math.exp(-14 * delta));

    // 撞击演出：向侧面翻倒并打转
    if (st === "over") {
      if (lastStatus.current !== "over") crashSpin.current = 0;
      crashSpin.current = Math.min(1, engine.deathTime / 0.65);
      const e = 1 - Math.pow(1 - crashSpin.current, 3);
      tilt.rotation.z = -e * 1.45;
      tilt.rotation.x = e * 0.9;
      tilt.rotation.y = e * 1.1;
      tilt.position.y = Math.sin(e * Math.PI) * 0.55 - e * 0.12;
    }
    lastStatus.current = st;

    // 受击无敌闪烁
    const invulnBlink = playing && p.invuln > 0;
    model.visible = !invulnBlink || Math.floor(engine.time * 18) % 2 === 0;

    // 贴地阴影 + 水蓝光环（挂在滑道地面锚点的局部坐标里）
    if (blob) {
      const air = Math.max(0, p.y);
      const s = Math.max(0.45, 1 - air * 0.22);
      blob.position.set(p.x, 0.034, 0.08);
      blob.scale.setScalar(s * 1.12);
      const mat = blob.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0.1, 0.42 - air * 0.12);
    }
    if (ring) {
      ring.position.set(p.x, 0.04, 0.08);
      ring.rotation.z = engine.time * 1.4;
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.opacity = menu ? 0.35 : Math.max(0.12, 0.6 - p.y * 0.25) * (invulnBlink ? 0.6 : 1);
      ring.scale.setScalar(1 + Math.sin(engine.time * 5) * 0.05 + speedT * 0.15);
    }
  });

  return (
    <group>
      <group ref={rootRef} position={[0, 0.015, 0]}>
        <group ref={tiltRef}>
          <group ref={squashRef} scale={BASE_SCALE}>
            <group ref={modelRef}>
              {/* GLB 正面 +Z；滑道帧的 −Z 是前进方向，整体转 180° 让企鹅面朝前方 */}
              <group rotation={[0, Math.PI, 0]}>
                <primitive object={hero} />
              </group>
            </group>
          </group>
        </group>
      </group>
      {/* 滑道地面锚点：贴地椭圆阴影 + 板底水蓝光环（随弯道倾斜 / 俯仰） */}
      <group ref={floorRef}>
        <mesh ref={blobRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.034, 0.08]}>
          <circleGeometry args={[0.72, 24]} />
          <meshBasicMaterial color="#04334d" transparent opacity={0.38} depthWrite={false} />
        </mesh>
        <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0.08]} renderOrder={3}>
          <ringGeometry args={[0.78, 0.96, 40]} />
          <meshBasicMaterial color={[0.3, 1.25, 1.45]} transparent opacity={0.55} toneMapped={false} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
