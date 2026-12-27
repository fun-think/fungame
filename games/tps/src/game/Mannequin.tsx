import { asset } from "../asset";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

export type AvatarState =
  | "idle"
  | "walk"
  | "run"
  | "sprint"
  | "strafeL"
  | "strafeR"
  | "backward"
  | "crouch"
  | "crouchWalk"
  | "shoot"
  | "reload"
  | "jump"
  | "block"
  | "dead";

export interface AvatarClips {
  idle?: string;
  walk?: string;
  run?: string;
  dead?: string;
}

export interface AvatarController {
  state: AvatarState;
  oneShot: string | null;
  oneShotId: number;
  timeScale: number;
  flash: number;
  pistol: boolean;
  /** 是否在移动等非瞄准动画上叠加“双手持枪”上半身层（玩家专用） */
  aim: boolean;
  /** 是否正在开火（驱动叠层的射击姿势） */
  firing: boolean;
  /** 视角俯仰（弧度）：叠加层让上半身随准星俯仰 */
  aimPitch: number;
  clips: AvatarClips;
}

export interface AvatarHands {
  left: THREE.Object3D;
  right: THREE.Object3D;
}

export function createAvatarController(): AvatarController {
  return {
    state: "idle",
    oneShot: null,
    oneShotId: 0,
    timeScale: 1,
    flash: 0,
    pistol: false,
    aim: false,
    firing: false,
    aimPitch: 0,
    clips: {},
  };
}

/** 上半身叠层会覆盖的骨骼（与 glTF 载入后去掉点号的骨骼名一致） */
const UPPER_BONES = new Set([
  "spine",
  "chest",
  "upperarml",
  "upperarmr",
  "lowerarml",
  "lowerarmr",
  "wristl",
  "wristr",
  "handl",
  "handr",
]);

/** 基础动画是移动 / 下蹲 / 跳跃等非持枪姿势时，才需要叠持枪上半身 */
const OVERLAY_STATES = new Set<AvatarState>([
  "walk",
  "run",
  "sprint",
  "strafeL",
  "strafeR",
  "backward",
  "crouch",
  "crouchWalk",
  "jump",
]);

interface PoseTrack {
  bone: THREE.Object3D;
  quat?: { evaluate(t: number): ArrayLike<number> };
  pos?: { evaluate(t: number): ArrayLike<number> };
}

interface UpperPose {
  duration: number;
  tracks: PoseTrack[];
}

/** 从整段动画里抽出上半身骨骼轨道，运行时按时间手动采样并叠加到当前姿势上 */
function makeUpperPose(root: THREE.Object3D, clip: THREE.AnimationClip | undefined): UpperPose | null {
  if (!clip) return null;
  const tracks: PoseTrack[] = [];
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf(".");
    if (dot <= 0) continue;
    const boneName = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    if (!UPPER_BONES.has(boneName)) continue;
    if (prop !== "quaternion" && prop !== "position") continue;
    const bone = root.getObjectByName(boneName);
    if (!bone) continue;
    let item = tracks.find((entry) => entry.bone === bone);
    if (!item) {
      item = { bone };
      tracks.push(item);
    }
    const interpolant = (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant();
    if (prop === "quaternion") item.quat = interpolant;
    else item.pos = interpolant;
  }
  if (tracks.length === 0) return null;
  return { duration: Math.max(clip.duration, 0.001), tracks };
}

const MEDIUM_STATES: Record<AvatarState, string> = {
  idle: "Ranged_2H_Aiming",
  walk: "Walking_A",
  run: "Running_A",
  sprint: "Running_HoldingRifle",
  strafeL: "Running_Strafe_Left",
  strafeR: "Running_Strafe_Right",
  backward: "Walking_Backwards",
  crouch: "Crouching",
  crouchWalk: "Sneaking",
  shoot: "Ranged_2H_Shooting",
  reload: "Ranged_2H_Reload",
  jump: "Jump_Idle",
  block: "Melee_Blocking",
  dead: "Death_A",
};

const MEDIUM_PISTOL_STATES: Record<AvatarState, string> = {
  ...MEDIUM_STATES,
  idle: "Ranged_1H_Aiming",
  shoot: "Ranged_1H_Shooting",
  reload: "Ranged_1H_Reload",
};

const LARGE_STATES: Record<AvatarState, string> = {
  idle: "Idle_A",
  walk: "Walking_A",
  run: "Running_A",
  sprint: "Running_A",
  strafeL: "Walking_A",
  strafeR: "Walking_A",
  backward: "Walking_A",
  crouch: "Idle_A",
  crouchWalk: "Walking_A",
  shoot: "Idle_A",
  reload: "Idle_A",
  jump: "Idle_A",
  block: "Melee_Blocking",
  dead: "Death_A",
};

export type AvatarVariant = "player" | "gunner" | "archer" | "mage" | "brute";

// 写实人类角色模型（ComfyUI Trellis2 生成 + 绑定到同一副标准人体骨架），体型差异用整体缩放微调
export const VARIANT_SCALE: Record<AvatarVariant, number> = {
  player: 1,
  gunner: 0.99,
  archer: 0.93,
  mage: 0.97,
  brute: 1,
};

interface AvatarProps {
  variant: AvatarVariant;
  rig: "medium" | "large";
  controller: { current: AvatarController };
  tint?: string;
  scale: number;
  footOffset?: number;
  handsRef?: { current: AvatarHands | null };
}

interface RigProps extends AvatarProps {
  model: THREE.Object3D;
  clips: THREE.AnimationClip[];
  states: Record<AvatarState, string>;
  pistolStates?: Record<AvatarState, string>;
}

export function Mannequin(props: AvatarProps) {
  return props.rig === "medium" ? <MediumRig {...props} /> : <LargeRig {...props} />;
}

function MediumRig(props: AvatarProps) {
  const character = useGLTF(asset(`/models/humans/${props.variant}.glb`));
  const move = useGLTF(asset("/models/anim_medium_move.glb"));
  const general = useGLTF(asset("/models/anim_medium_general.glb"));
  const ranged = useGLTF(asset("/models/anim_medium_ranged.glb"));
  const melee = useGLTF(asset("/models/anim_medium_melee.glb"));
  const advanced = useGLTF(asset("/models/anim_medium_advanced.glb"));
  const simulation = useGLTF(asset("/models/anim_medium_simulation.glb"));
  const special = useGLTF(asset("/models/anim_medium_special.glb"));
  const clips = useMemo(
    () => [
      ...move.animations,
      ...general.animations,
      ...ranged.animations,
      ...melee.animations,
      ...advanced.animations,
      ...simulation.animations,
      ...special.animations,
    ],
    [move, general, ranged, melee, advanced, simulation, special],
  );
  return (
    <AvatarRig
      {...props}
      model={character.scene}
      clips={clips}
      states={MEDIUM_STATES}
      pistolStates={MEDIUM_PISTOL_STATES}
    />
  );
}

function LargeRig(props: AvatarProps) {
  const character = useGLTF(asset("/models/humans/brute.glb"));
  const move = useGLTF(asset("/models/anim_large_move.glb"));
  const general = useGLTF(asset("/models/anim_large_general.glb"));
  const melee = useGLTF(asset("/models/anim_large_melee.glb"));
  const advanced = useGLTF(asset("/models/anim_large_advanced.glb"));
  const clips = useMemo(
    () => [...move.animations, ...general.animations, ...melee.animations, ...advanced.animations],
    [move, general, melee, advanced],
  );
  return <AvatarRig {...props} model={character.scene} clips={clips} states={LARGE_STATES} />;
}

function AvatarRig({
  model,
  clips,
  states,
  pistolStates,
  controller,
  tint,
  scale,
  footOffset = 0,
  handsRef,
}: RigProps) {
  const built = useMemo(() => {
    const root = clone(model);
    addSlot(root, "handslotr", "handr", -5.14e-10, -0.0575, 0.7071068);
    addSlot(root, "handslotl", "handl", 5.14e-10, -0.0575, -0.7071068);

    const materials: THREE.Material[] = [];
    root.traverse((object) => {
      if (object.name.includes("Head")) object.userData.head = true;
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const copies = source.map((material) => {
        const copy = material.clone();
        const standard = copy as THREE.MeshStandardMaterial;
        if (tint) {
          // 写实贴图不染色：主题色只作为受击闪光时的自发光颜色（平时强度为 0）
          standard.emissive.set(tint);
          standard.emissiveIntensity = 0;
        }
        materials.push(copy);
        return copy;
      });
      mesh.material = Array.isArray(mesh.material) ? copies : copies[0];
    });

    const left = root.getObjectByName("handl");
    const right = root.getObjectByName("handr");
    const hands = left && right ? { left, right } : null;
    return { root, materials, hands };
  }, [model, tint]);

  useEffect(() => {
    return () => {
      for (const material of built.materials) material.dispose();
    };
  }, [built]);

  useEffect(() => {
    if (!handsRef) return;
    handsRef.current = built.hands;
    return () => {
      handsRef.current = null;
    };
  }, [built, handsRef]);

  const mixer = useMemo(() => new THREE.AnimationMixer(built.root), [built]);
  const actions = useMemo(() => {
    const map: Record<string, THREE.AnimationAction> = {};
    for (const clip of clips) {
      if (clip.name === "T-Pose" || map[clip.name]) continue;
      map[clip.name] = mixer.clipAction(clip);
    }
    return map;
  }, [mixer, clips]);

  const baseName = useRef<string | null>(null);
  const baseAction = useRef<THREE.AnimationAction | null>(null);
  const shotAction = useRef<THREE.AnimationAction | null>(null);
  const shotId = useRef(-1);
  const lastFlash = useRef(-1);
  const aimBlend = useRef(0);
  const aimTime = useRef(0);
  const shootTime = useRef(0);

  // 持枪上半身叠层：Ranged_2H/1H 的 Aiming（待机）与 Shooting（开火）各抽一份上半身轨道
  const upperPoses = useMemo(() => {
    const find = (n: string) => clips.find((clip) => clip.name === n);
    return {
      twoAim: makeUpperPose(built.root, find("Ranged_2H_Aiming")),
      twoShoot: makeUpperPose(built.root, find("Ranged_2H_Shooting")),
      oneAim: makeUpperPose(built.root, find("Ranged_1H_Aiming")),
      oneShoot: makeUpperPose(built.root, find("Ranged_1H_Shooting")),
      spine: built.root.getObjectByName("spine"),
      chest: built.root.getObjectByName("chest"),
    };
  }, [built, clips]);

  const sampleQuat = useRef(new THREE.Quaternion());
  const sampleVec = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const ctl = controller.current;
    mixer.update(dt * ctl.timeScale);

    if (ctl.flash !== lastFlash.current) {
      lastFlash.current = ctl.flash;
      const intensity = ctl.flash * 2.6;
      for (const material of built.materials) {
        (material as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
      }
    }

    if (ctl.oneShot && ctl.oneShotId !== shotId.current) {
      shotId.current = ctl.oneShotId;
      const action = actions[ctl.oneShot];
      if (action) {
        baseAction.current?.fadeOut(0.1);
        shotAction.current?.fadeOut(0.1);
        action.reset();
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.fadeIn(0.08).play();
        shotAction.current = action;
      }
    }

    let oneShotActive = false;
    if (shotAction.current) {
      if (shotAction.current.isRunning()) {
        oneShotActive = true;
      } else {
        shotAction.current.fadeOut(0.15);
        shotAction.current = null;
        baseAction.current = null;
        baseName.current = null;
      }
    }

    if (!oneShotActive) {
      const activeStates = ctl.pistol && pistolStates ? pistolStates : states;
      let name = activeStates[ctl.state];
      if (ctl.state === "idle" && ctl.clips.idle) name = ctl.clips.idle;
      else if (ctl.state === "walk" && ctl.clips.walk) name = ctl.clips.walk;
      else if (ctl.state === "run" && ctl.clips.run) name = ctl.clips.run;
      else if (ctl.state === "dead" && ctl.clips.dead) name = ctl.clips.dead;

      const action = actions[name];
      if (action && name !== baseName.current) {
        const previous = baseAction.current;
        action.reset();
        if (ctl.state === "dead") {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.clampWhenFinished = false;
        }
        previous?.fadeOut(0.2);
        action.fadeIn(0.2).play();
        baseName.current = name;
        baseAction.current = action;
      }
    }

    // 边走边打：基础动画是走 / 跑 / 蹲 / 跳时，把上半身叠成双手持枪瞄准（开火时切射击姿势）
    const overlayOn = ctl.aim && !oneShotActive && OVERLAY_STATES.has(ctl.state);
    const blendTarget = overlayOn ? 1 : 0;
    if (aimBlend.current !== blendTarget) {
      const step = dt * 10;
      aimBlend.current = blendTarget > aimBlend.current
        ? Math.min(1, aimBlend.current + step)
        : Math.max(0, aimBlend.current - step);
    }
    if (aimBlend.current > 0.001) {
      aimTime.current += dt;
      shootTime.current += dt;
      const pose = ctl.pistol
        ? ctl.firing ? upperPoses.oneShoot ?? upperPoses.oneAim : upperPoses.oneAim
        : ctl.firing ? upperPoses.twoShoot ?? upperPoses.twoAim : upperPoses.twoAim;
      if (pose) {
        const blend = aimBlend.current;
        const t = ((ctl.firing ? shootTime.current : aimTime.current) % pose.duration + pose.duration) % pose.duration;
        for (const track of pose.tracks) {
          if (track.quat) {
            const v = track.quat.evaluate(t);
            sampleQuat.current.set(v[0], v[1], v[2], v[3]);
            track.bone.quaternion.slerp(sampleQuat.current, blend);
          }
          if (track.pos) {
            const v = track.pos.evaluate(t);
            sampleVec.current.set(v[0], v[1], v[2]);
            track.bone.position.lerp(sampleVec.current, blend);
          }
        }
        // 双手瞄准动画本身是侧身站姿：把躯干回正到正对镜头前方（单手枪保持原姿势不动）
        if (!ctl.pistol) {
          if (upperPoses.spine) upperPoses.spine.rotateY(-0.64 * 0.45 * blend);
          if (upperPoses.chest) upperPoses.chest.rotateY(-0.64 * 0.55 * blend);
        }
        // 上半身跟着视角俯仰（子弹仍飞向准星）
        const pitch = ctl.aimPitch;
        if (upperPoses.spine) upperPoses.spine.rotateX(-pitch * 0.38 * blend);
        if (upperPoses.chest) upperPoses.chest.rotateX(-pitch * 0.46 * blend);
      }
    }
  });

  return (
    <group position={[0, footOffset, 0]} rotation-y={Math.PI} scale={scale}>
      <primitive object={built.root} />
    </group>
  );
}

function addSlot(root: THREE.Object3D, slot: string, hand: string, x: number, z: number, roll: number) {
  if (root.getObjectByName(slot)) return;
  const parent = root.getObjectByName(hand);
  if (!parent) return;
  const node = new THREE.Object3D();
  node.name = slot;
  node.position.set(x, 0.096125, z);
  node.quaternion.set(0, 0, roll, 0.7071068);
  parent.add(node);
}
