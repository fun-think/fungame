/** 3D 斗士：加载 ComfyUI 生成的 GLB 模型，逐帧用 IK 姿态库驱动骨骼并附着拳套光效 */
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { FIGHTERS } from "../game/constants";
import { getEngine } from "../game/session";
import { useGameStore } from "../game/store";
import type { FighterId } from "../game/types";
import { MODELS } from "./assets";
import { computeHipExtra, computePose } from "./poses";
import { FighterRig } from "./rig";
import { texGlow, texShadow, texSpark } from "./textures";

interface Built {
  id: FighterId;
  model: THREE.Object3D;
  rig: FighterRig;
  materials: THREE.MeshStandardMaterial[];
  mixer: THREE.AnimationMixer | null;
  victoryAction: THREE.AnimationAction | null;
}

const _c = new THREE.Color();
const _black = new THREE.Color(0, 0, 0);

export function Character({ side }: { side: 0 | 1 }) {
  const id = useGameStore((s) => (side === 0 ? s.playerId : s.opponentId));
  const gltf = useGLTF(MODELS[id]);
  const H = FIGHTERS[id].height;
  const def = FIGHTERS[id];
  const maxAniso = useThree((s) => Math.min(8, s.gl.capabilities.getMaxAnisotropy()));

  const built = useMemo<Built>(() => {
    const model = cloneSkeleton(gltf.scene);
    const materials: THREE.MeshStandardMaterial[] = [];
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial;
        if (!sm.isMeshStandardMaterial) continue;
        if (!materials.includes(sm)) {
          // 保留 GLB 中 2K PBR 贴图（baseColor / ORM / normal）的原始粗糙度与金属度，只做轻微提亮
          sm.envMapIntensity = 0.9;
          sm.color.multiplyScalar(1.06);
          sm.side = THREE.FrontSide;
          for (const tex of [sm.map, sm.normalMap, sm.roughnessMap, sm.metalnessMap, sm.aoMap]) {
            if (tex) tex.anisotropy = maxAniso;
          }
          sm.needsUpdate = true;
          materials.push(sm);
        }
      }
    });
    const rig = new FighterRig(model, H);
    // ComfyUI-HyMotion 烘焙的胜利动作（离线重定向到本角色骨架）
    const mixer = gltf.animations.length > 0 ? new THREE.AnimationMixer(model) : null;
    const victoryClip = THREE.AnimationClip.findByName(gltf.animations, "Victory");
    const victoryAction = victoryClip && mixer ? mixer.clipAction(victoryClip) : null;
    if (victoryAction) {
      victoryAction.setLoop(THREE.LoopOnce, 1);
      victoryAction.clampWhenFinished = true;
    }
    return { id, model, rig, materials, mixer, victoryAction };
  }, [gltf, H, id, maxAniso]);

  useEffect(
    () => () => {
      for (const m of built.materials) m.emissive.copy(_black);
    },
    [built],
  );

  const group = useRef<THREE.Group>(null);
  const modelRoot = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null);
  const glowL = useRef<THREE.Sprite>(null);
  const glowR = useRef<THREE.Sprite>(null);
  const glowR2 = useRef<THREE.Sprite>(null);
  const glowLMat = useRef<THREE.SpriteMaterial>(null);
  const glowRMat = useRef<THREE.SpriteMaterial>(null);
  const glowR2Mat = useRef<THREE.SpriteMaterial>(null);
  const walkPhase = useRef(0);
  const prevState = useRef("");

  useFrame((state, delta) => {
    const e = getEngine();
    const g = group.current;
    const mr = modelRoot.current;
    if (!g || !mr) return;
    if (!e) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const f = e.fighters[side];
    const opp = e.fighters[1 - side];
    const t = state.clock.elapsedTime;
    const dt = Math.min(0.05, delta);

    g.position.set(f.x, f.y, 0);
    // HyMotion 的 Victory 片段以角色本地 -Z 为正面，播放时转 180° 让胜者面向镜头
    g.rotation.y = (f.facing > 0 ? Math.PI / 2 : -Math.PI / 2) + (f.state === "win" && built.victoryAction ? Math.PI : 0);

    if (f.state === "walk") {
      walkPhase.current += dt * (f.vx * f.facing >= 0 ? 11.5 : -9.5);
    } else if (prevState.current === "walk") {
      walkPhase.current = 0;
    }
    const wasState = prevState.current;
    prevState.current = f.state;

    // 胜利姿势：优先播放 HyMotion 动作捕捉片段（Victory）；无片段时回退到 IK 姿态
    if (f.state === "win" && built.victoryAction && built.mixer) {
      if (wasState !== "win") {
        built.mixer.stopAllAction();
        built.victoryAction.reset().play();
        built.mixer.setTime(0);
      }
      built.mixer.update(dt);
      mr.position.set(0, 0, 0);
      for (const m of built.materials) { m.emissive.copy(_black); m.emissiveIntensity = 0; }
      if (glowL.current) glowL.current.visible = false;
      if (glowR.current) glowR.current.visible = false;
      if (glowR2.current) glowR2.current.visible = false;
      if (shadow.current && shadowMat.current) {
        shadow.current.position.y = 0.012;
        shadow.current.scale.set(1, 1, 1);
        shadowMat.current.opacity = 0.72;
      }
      return;
    }
    if (wasState === "win" && built.mixer) {
      built.mixer.stopAllAction();
      built.victoryAction?.stop();
    }

    const pose = computePose({ f, opp, t, walkPhase: walkPhase.current, hitK: f.hitFlash / 10 });
    const extra = computeHipExtra(f, t);
    built.rig.applyPose(pose, extra);

    mr.position.set((pose.hip[0] + extra[0]) * H, (pose.hip[1] + extra[1]) * H, (pose.hip[2] + extra[2]) * H);
    // 受击震动（纯视觉，不影响碰撞）
    if (f.hitFlash > 0) {
      const k = Math.min(1, f.hitFlash / 10);
      mr.position.x += Math.sin(t * 105) * 0.03 * k;
      mr.position.y += Math.cos(t * 87) * 0.014 * k;
    }

    // 材质受击 / 必杀发光
    const hitK = Math.min(1, f.hitFlash / 10);
    let emissiveK = 0;
    if (hitK > 0) {
      _c.set(def.accent);
      emissiveK = 0.17 * hitK;
    } else if (f.state === "super") {
      _c.set(def.accent);
      emissiveK = f.superStep === "freeze" ? 0.42 + Math.sin(t * 28) * 0.14 : f.superStep === "flurry" || f.superStep === "rush" ? 0.26 : 0.14;
    } else if (f.state === "attack" && f.move && (f.move.id === "uppercut" || f.move.id === "fireball") && f.moveFrame >= f.move.startup) {
      _c.set(def.accent);
      emissiveK = 0.3;
    } else if (f.state === "guard" || f.state === "blockstun") {
      _c.set(def.accent);
      emissiveK = 0.06;
    }
    for (const m of built.materials) {
      if (emissiveK > 0) {
        m.emissive.copy(_c);
        m.emissiveIntensity = emissiveK;
      } else {
        m.emissive.copy(_black);
        m.emissiveIntensity = 0;
      }
    }

    // 地面投影贴片
    if (shadow.current && shadowMat.current) {
      shadow.current.position.y = -f.y + 0.012;
      const sc = THREE.MathUtils.clamp(1 - f.y * 0.2, 0.55, 1);
      shadow.current.scale.set(sc, sc, sc);
      shadowMat.current.opacity = 0.72 * sc;
    }

    // 拳头光效
    let gl = 0, gr = 0;
    const move = f.move;
    if (f.state === "attack" && move) {
      const mf = f.moveFrame;
      if (move.id === "fireball") {
        const gather = Math.min(1, mf / Math.max(1, move.startup));
        const release = mf >= move.startup ? Math.max(0, 1 - (mf - move.startup) / 14) : 0;
        gl = gr = Math.max(gather > 0.35 ? (gather - 0.35) * 1.4 : 0, release * 1.2);
      } else if (move.id === "uppercut") {
        const k = mf >= move.startup - 1 && mf < move.startup + move.active + 8 ? 1 : 0;
        gr = k;
      } else if (move.id === "heavy" || move.id === "launcher") {
        gr = mf >= move.startup - 2 && mf < move.startup + move.active + 3 ? 0.55 : 0;
      } else if (move.id === "jab" || move.id === "lowJab") {
        gl = mf >= move.startup - 1 && mf < move.startup + move.active + 1 ? 0.45 : 0;
      } else if (move.id === "kick" || move.id === "sweep" || move.id === "airKick") {
        gr = 0.25;
      }
    } else if (f.state === "super") {
      const k = f.superStep === "freeze" ? 0.8 + Math.sin(t * 30) * 0.2 : f.superStep === "flurry" || f.superStep === "rush" ? 1 : 0.35;
      gl = gr = k;
    } else if (f.state === "guard" || f.state === "blockstun") {
      gl = gr = 0.16;
    }
    const jl = built.rig.joints["Fist.L"];
    const jr = built.rig.joints["Fist.R"];
    const setGlow = (spr: THREE.Sprite | null, mat: THREE.SpriteMaterial | null, joint: THREE.Vector3 | undefined, k: number, base: number) => {
      if (!spr || !mat || !joint) return;
      if (k <= 0.01) { spr.visible = false; return; }
      spr.visible = true;
      spr.position.copy(joint).add(mr.position);
      const s = base * (0.55 + k * 0.75);
      spr.scale.set(s, s, 1);
      mat.opacity = Math.min(1, k);
      mat.rotation = t * 1.3;
    };
    setGlow(glowL.current, glowLMat.current, jl, gl, 0.52);
    setGlow(glowR.current, glowRMat.current, jr, gr, 0.56);
    // 双手发波 / 超必杀时在双掌之间再叠一团大光
    if (glowR2.current && glowR2Mat.current && jl && jr) {
      const big = Math.max(gl, gr) >= 0.75 ? Math.max(gl, gr) : 0;
      if (big > 0.05) {
        glowR2.current.visible = true;
        glowR2.current.position.copy(jl).add(jr).multiplyScalar(0.5).add(mr.position);
        const s = 0.9 * (0.6 + big * 0.9);
        glowR2.current.scale.set(s, s, 1);
        glowR2Mat.current.opacity = Math.min(0.95, big * 0.8);
        glowR2Mat.current.rotation = -t * 0.9;
      } else {
        glowR2.current.visible = false;
      }
    }
  });

  const glowColor = def.glow;
  const glowColor2 = def.accent2;

  return (
    <group ref={group} visible={false}>
      <group ref={modelRoot}>
        <primitive object={built.model} />
      </group>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position={[0, 0.012, 0.06]} renderOrder={1}>
        <planeGeometry args={[1.65, 1.1]} />
        <meshBasicMaterial ref={shadowMat} map={texShadow()} transparent depthWrite={false} opacity={0.72} color="#000000" />
      </mesh>
      <sprite ref={glowL} renderOrder={6}>
        <spriteMaterial ref={glowLMat} map={texSpark()} color={glowColor} blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={0} toneMapped={false} />
      </sprite>
      <sprite ref={glowR} renderOrder={6}>
        <spriteMaterial ref={glowRMat} map={texSpark()} color={glowColor} blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={0} toneMapped={false} />
      </sprite>
      <sprite ref={glowR2} renderOrder={5}>
        <spriteMaterial ref={glowR2Mat} map={texGlow()} color={glowColor2} blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={0} toneMapped={false} />
      </sprite>
    </group>
  );
}
